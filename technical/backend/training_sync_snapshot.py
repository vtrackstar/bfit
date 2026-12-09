"""Synthetic transactional snapshot rehearsal. Trusted injected review, never client permission."""
import json,hashlib,copy,re
from psycopg.types.json import Jsonb
from .store import connect
from .contracts import Hold
from .private_http import ident,exact
from .app_progress import verified_owner

def digest(rows):
    return hashlib.sha256(json.dumps(rows,ensure_ascii=False,separators=(",",":")).encode()).hexdigest()

def validate(rows):
    if not isinstance(rows,list) or not rows or len(rows)>10000:raise Hold("invalid rows")
    seen=set();size=0
    for p in rows:
        if not isinstance(p,list) or len(p)!=2 or not all(isinstance(v,str) for v in p):raise Hold("invalid row")
        k,v=p
        if k in seen or not (k in ("bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-pistol-squat-v1","bfit-first-5k-dev-v1") or re.fullmatch(r"bfit-safety-v1:[a-zA-Z0-9:_-]{1,200}",k)):raise Hold("invalid key")
        seen.add(k);size+=len(k.encode())+len(v.encode())
        if size>8000000:raise Hold("record limit")
        try:parsed=json.loads(v)
        except ValueError:raise Hold("invalid JSON")
        if not isinstance(parsed,dict):raise Hold("invalid shape")
    return sorted(rows,key=lambda p:p[0])

def blob_digest(raw):
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()

def materialize(db,tenant,owner,row,*,validator=validate):
    if row is None:return None
    if "payload" in row:return row
    items=db.execute("""SELECT r.key,b.raw,b.digest FROM bfit_synthetic.app_training_sync_manifest_row r
        JOIN bfit_synthetic.app_training_sync_blob b ON (b.tenant,b.owner_id,b.digest)=(r.tenant,r.owner_id,r.blob_digest)
        WHERE r.tenant=%s AND r.owner_id=%s AND r.revision=%s ORDER BY r.key""",(tenant,owner,row["revision"])).fetchall()
    if any(blob_digest(x["raw"])!=x["digest"] for x in items):raise Hold("blob digest conflict")
    payload=validator([[x["key"],x["raw"]] for x in items])
    if digest(payload)!=row["digest"]:raise Hold("manifest digest conflict")
    return dict(row,payload=payload)

def find_snapshot(db,tenant,owner,intent=None):
    # Legacy immutable snapshots remain readable. New writes use manifests only.
    if intent is not None:
        if intent.startswith("fixture-nine-link-"):raise Hold("separate initial link snapshot scope")
        legacy=db.execute("SELECT owner_id,revision,digest,payload FROM bfit_synthetic.app_training_sync_snapshot WHERE tenant=%s AND intent=%s",(tenant,intent)).fetchone()
        manifest=db.execute("SELECT owner_id,revision,digest FROM bfit_synthetic.app_training_sync_manifest WHERE tenant=%s AND intent=%s",(tenant,intent)).fetchone()
        if legacy and manifest:raise Hold("duplicate storage authority")
        result=legacy or manifest
        if result and result["owner_id"]!=owner:raise Hold("foreign snapshot")
        return materialize(db,tenant,owner,result)
    if db.execute("SELECT 1 FROM bfit_synthetic.app_training_sync_manifest WHERE tenant=%s AND owner_id=%s AND intent LIKE %s LIMIT 1",(tenant,owner,"fixture-nine-link-%")).fetchone():raise Hold("separate initial link snapshot scope")
    legacy=db.execute("SELECT revision,digest,payload FROM bfit_synthetic.app_training_sync_snapshot WHERE tenant=%s AND owner_id=%s ORDER BY revision DESC LIMIT 1",(tenant,owner)).fetchone()
    manifest=db.execute("SELECT revision,digest FROM bfit_synthetic.app_training_sync_manifest WHERE tenant=%s AND owner_id=%s ORDER BY revision DESC LIMIT 1",(tenant,owner)).fetchone()
    if legacy and manifest and legacy["revision"]==manifest["revision"]:raise Hold("duplicate storage authority")
    result=manifest if manifest and (not legacy or manifest["revision"]>legacy["revision"]) else legacy
    return materialize(db,tenant,owner,result)

def write_manifest(db,tenant,owner,revision,intent,d,payload):
    db.execute("INSERT INTO bfit_synthetic.app_training_sync_manifest VALUES (%s,%s,%s,%s,%s)",(tenant,owner,revision,intent,d))
    for key,raw in payload:
        h=blob_digest(raw)
        db.execute("INSERT INTO bfit_synthetic.app_training_sync_blob VALUES (%s,%s,%s,%s) ON CONFLICT DO NOTHING",(tenant,owner,h,raw))
        existing=db.execute("SELECT raw FROM bfit_synthetic.app_training_sync_blob WHERE tenant=%s AND owner_id=%s AND digest=%s",(tenant,owner,h)).fetchone()
        if not existing or existing["raw"]!=raw:raise Hold("blob collision")
        db.execute("INSERT INTO bfit_synthetic.app_training_sync_manifest_row VALUES (%s,%s,%s,%s,%s)",(tenant,owner,revision,key,h))

def commit_reviewed(tenant,owner,identity,*,intent,expected,rows,review,fictional=False,session_guard=None):
    if fictional is not True or not ident(tenant) or not ident(owner) or not verified_owner(identity,tenant,owner) or not ident(intent) or type(expected) is not int or not 0<=expected<1000000 or not callable(review):raise Hold("sync authority required")
    if intent.startswith("fixture-nine-link-"):raise Hold("separate initial link receipt scope")
    payload=validate(copy.deepcopy(rows));d=digest(payload)
    def inspect(db):
        from .training_sync_control import require_sync
        require_sync(db,tenant,owner)
        receipt=db.execute("SELECT * FROM bfit_synthetic.app_training_sync_receipt WHERE tenant=%s AND intent=%s",(tenant,intent)).fetchone()
        if not receipt or receipt["owner_id"]!=owner or receipt["state"]=="abandoned":raise Hold("receipt unavailable")
        prior=find_snapshot(db,tenant,owner,intent)
        if prior:
            if receipt["state"]!="committed" or prior["owner_id"]!=owner or prior["revision"]!=expected+1 or prior["digest"]!=d or prior["payload"]!=payload:raise Hold("receipt mismatch")
            return dict(status="replay_noop",revision=prior["revision"],trainingAuthorized=False),None,None
        if receipt["state"]!="open":raise Hold("receipt inconsistent")
        last=find_snapshot(db,tenant,owner)
        if expected!=(last["revision"] if last else 0):raise Hold("stale revision")
        control=db.execute("SELECT revision FROM bfit_synthetic.app_training_sync_control WHERE tenant=%s AND owner_id=%s",(tenant,owner)).fetchone()
        binding=dict(tenant=tenant,owner=owner,intent=intent,expected=expected,candidateDigest=d,priorDigest=last["digest"] if last else None,baseDigest=receipt["base_digest"],localDigest=receipt["local_digest"],remoteDigest=receipt["remote_digest"])
        return None,binding,(last["payload"] if last else [],control["revision"] if control else 0)
    def lock(db):
        db.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s,58241009))",(tenant,))
        if session_guard is not None:session_guard(db)
    # Read exact evidence under a short transaction, release connection and locks
    # before expensive native replay. Recheck under the same lock before writing.
    with connect() as db,db.transaction():
        lock(db)
        replay,binding,prior_state=inspect(db)
        if replay:return replay
        previous,consent_revision=prior_state
    if previous and digest(previous)!=binding["priorDigest"]:raise Hold("prior digest conflict")
    if not {p[0] for p in previous}<={p[0] for p in payload}:raise Hold("record missing")
    evidence=review(copy.deepcopy(binding),copy.deepcopy(previous),copy.deepcopy(payload))
    if not exact(evidence,["binding","verified","observedHistoryPreserved"]) or evidence["binding"]!=binding or evidence["verified"] is not True or evidence["observedHistoryPreserved"] is not True:raise Hold("native review required")
    with connect() as db,db.transaction():
        lock(db)
        replay,current,current_previous=inspect(db)
        if replay:return replay
        if current!=binding or current_previous!=(previous,consent_revision):raise Hold("review evidence changed")
        write_manifest(db,tenant,owner,expected+1,intent,d,payload)
        db.execute("UPDATE bfit_synthetic.app_training_sync_receipt SET state='committed' WHERE tenant=%s AND intent=%s AND state='open'",(tenant,intent))
        if session_guard is not None:session_guard(db)
        return dict(status="fictional_snapshot_committed",revision=expected+1,trainingAuthorized=False)

def read_snapshot(tenant,owner,identity,*,fictional=False):
    if fictional is not True or not ident(tenant) or not ident(owner) or not verified_owner(identity,tenant,owner):raise Hold("sync authority required")
    from .training_sync_control import require_not_fenced
    with connect() as db,db.transaction():
        db.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s,58241009))",(tenant,))
        require_not_fenced(db,tenant,owner)
        row=find_snapshot(db,tenant,owner)
        if not row:return dict(status="no_snapshot",trainingAuthorized=False)
        if digest(validate(row["payload"]))!=row["digest"]:raise Hold("snapshot digest conflict")
        return dict(status="fictional_snapshot",**row,trainingAuthorized=False)
