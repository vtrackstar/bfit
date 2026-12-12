"""Opt-in synthetic personal summary snapshots; no implicit log sync, coaching disclosure, or training clearance."""
import hashlib,json
from psycopg.types.json import Jsonb
from .private_http import ident,exact
from .store import connect
from .contracts import Hold

METRICS={"session-count","planned-session-count","training-minutes"}
def verified_owner(identity,tenant,owner):
    return (isinstance(identity,dict) and identity.get("actor")==owner and identity.get("tenant")==tenant
        and identity.get("role")=="client" and all(identity.get(k) is True for k in ("verified","fresh","online")))
def fields_valid(fields,*,full=False):
    return (isinstance(fields,dict) and bool(fields) and set(fields)<=METRICS
        and (not full or set(fields)==METRICS)
        and all(v is None or type(v) is int and 0<=v<=100000 for v in fields.values()))
def proposal(request,identity,source):
    if not exact(request,["tenant","owner","expected","intent","sourceRevision","selected","confirmation"]) or not all(ident(request[k]) for k in ("tenant","owner","intent","sourceRevision")) or type(request["expected"]) is not int or not 0<=request["expected"]<10000:raise Hold("invalid_summary_request")
    if not verified_owner(identity,request["tenant"],request["owner"]):raise Hold("summary_owner_required")
    if (not exact(source,["tenant","owner","revision","verified","fresh","fields"]) or source["tenant"]!=request["tenant"] or source["owner"]!=request["owner"]
        or source["revision"]!=request["sourceRevision"] or source["verified"] is not True or source["fresh"] is not True or not fields_valid(source["fields"],full=True)):raise Hold("summary_source_review")
    selected=request["selected"]
    if not isinstance(selected,list) or not 1<=len(selected)<=len(METRICS) or any(not isinstance(k,str) or k not in METRICS for k in selected) or len(set(selected))!=len(selected):raise Hold("invalid_summary_selection")
    payload={k:source["fields"][k] for k in selected}
    expected=dict(tenant=request["tenant"],owner=request["owner"],sourceRevision=request["sourceRevision"],expected=request["expected"],fields=payload,consent=True,recipient="self-only")
    c=request["confirmation"]
    if not exact(c,expected) or c!=expected or c["consent"] is not True or type(c["expected"]) is not int or not fields_valid(c["fields"]) or any(type(c["fields"][k]) is not type(v) for k,v in payload.items()):raise Hold("exact_summary_consent_required")
    # Digest binds the selected projection and base revision, not the omitted source fields.
    digest=hashlib.sha256(json.dumps(expected,sort_keys=True,separators=(",",":")).encode()).hexdigest()
    return dict(tenant=request["tenant"],owner_id=request["owner"],revision=request["expected"]+1,intent=request["intent"],source_revision=request["sourceRevision"],payload=payload,evidence_digest=digest)
def record_summary(request,identity,source,*,fictional=False,require_reservation=False,session_guard=None):
    if fictional is not True:raise Hold("fictional_only")
    row=proposal(request,identity,source)
    with connect() as db,db.transaction():
        db.execute("SELECT pg_advisory_xact_lock(58241005)")
        if session_guard is not None:session_guard(db)
        if require_reservation:
            reservation=db.execute("SELECT owner_id,state FROM bfit_synthetic.app_progress_recovery WHERE tenant=%s AND intent=%s",(row["tenant"],row["intent"])).fetchone()
            if not reservation or reservation["owner_id"]!=row["owner_id"] or reservation["state"]!="open":raise Hold("summary_recovery_not_open")
        old=db.execute("SELECT * FROM bfit_synthetic.app_progress_summary WHERE tenant=%s AND intent=%s",(row["tenant"],row["intent"])).fetchone()
        if old:
            if dict(old)!=row:raise Hold("summary_intent_conflict")
            return {"status":"replay_noop","revision":row["revision"],"trainingAuthorized":False,"sharedWithCoach":False}
        last=db.execute("SELECT max(revision) AS n FROM bfit_synthetic.app_progress_summary WHERE tenant=%s AND owner_id=%s",(row["tenant"],row["owner_id"])).fetchone()["n"] or 0
        if row["revision"]!=last+1:raise Hold("summary_revision_conflict")
        db.execute("INSERT INTO bfit_synthetic.app_progress_summary VALUES (%s,%s,%s,%s,%s,%s,%s)",(row["tenant"],row["owner_id"],row["revision"],row["intent"],row["source_revision"],Jsonb(row["payload"]),row["evidence_digest"]))
        saved=db.execute("SELECT * FROM bfit_synthetic.app_progress_summary WHERE tenant=%s AND intent=%s",(row["tenant"],row["intent"])).fetchone()
        if dict(saved)!=row:raise Hold("summary_readback_conflict")
        if session_guard is not None:session_guard(db)
        return {"status":"fictional_summary_recorded","revision":row["revision"],"trainingAuthorized":False,"sharedWithCoach":False}
def read_summary(tenant,owner,identity,*,fictional=False):
    if fictional is not True or not ident(tenant) or not ident(owner) or not verified_owner(identity,tenant,owner):raise Hold("summary_owner_required")
    with connect() as db,db.transaction():
        row=db.execute("SELECT revision,source_revision,payload FROM bfit_synthetic.app_progress_summary WHERE tenant=%s AND owner_id=%s ORDER BY revision DESC LIMIT 1",(tenant,owner)).fetchone()
        if not row:return {"status":"no_summary","trainingAuthorized":False,"sharedWithCoach":False}
        if not fields_valid(row["payload"]):raise Hold("summary_record_review")
        return {"status":"fictional_summary","revision":row["revision"],"sourceRevision":row["source_revision"],"fields":row["payload"],"trainingAuthorized":False,"sharedWithCoach":False}

def read_summary_receipt(tenant,owner,intent,identity,*,fictional=False):
    """Exact owner-scoped receipt; absence is not proof that an interrupted request aborted."""
    if fictional is not True or not all(ident(v) for v in (tenant,owner,intent)) or not verified_owner(identity,tenant,owner):raise Hold("summary_owner_required")
    with connect() as db,db.transaction():
        row=db.execute("SELECT revision FROM bfit_synthetic.app_progress_summary WHERE tenant=%s AND owner_id=%s AND intent=%s",(tenant,owner,intent)).fetchone()
        if not row:return {"status":"receipt-unavailable","committed":None}
        return {"status":"fictional-receipt-recorded","committed":True,"revision":row["revision"]}

# All reservation transitions and reserved saves share the existing summary transaction lock.
# A cancellation racing a save either observes its receipt or prevents that late save.
def recovery_operation(tenant,owner,identity,operation,intent=None,*,fictional=False,session_guard=None):
    if fictional is not True or not ident(tenant) or not ident(owner) or not verified_owner(identity,tenant,owner):raise Hold("summary_owner_required")
    if operation not in ("read","reserve","verify","abandon") or (operation=="read" and intent is not None) or (operation!="read" and not ident(intent)):raise Hold("summary_recovery_request")
    with connect() as db,db.transaction():
        db.execute("SELECT pg_advisory_xact_lock(58241005)")
        if session_guard is not None:session_guard(db)
        active=db.execute("SELECT intent FROM bfit_synthetic.app_progress_recovery WHERE tenant=%s AND owner_id=%s AND state='open'",(tenant,owner)).fetchone()
        if operation=="read":
            return {"status":"recovery-open","intent":active["intent"]} if active else {"status":"recovery-none"}
        prior=db.execute("SELECT owner_id,state FROM bfit_synthetic.app_progress_recovery WHERE tenant=%s AND intent=%s",(tenant,intent)).fetchone()
        if operation=="reserve":
            if prior:
                if prior["owner_id"]!=owner or prior["state"]!="open":raise Hold("summary_recovery_conflict")
                return {"status":"recovery-open","intent":intent}
            if active:raise Hold("summary_recovery_conflict")
            # Reject collision with any summary, including older unreserved paths.
            if db.execute("SELECT 1 FROM bfit_synthetic.app_progress_summary WHERE tenant=%s AND intent=%s",(tenant,intent)).fetchone():raise Hold("summary_recovery_conflict")
            db.execute("INSERT INTO bfit_synthetic.app_progress_recovery VALUES (%s,%s,%s,'open')",(tenant,owner,intent))
            if session_guard is not None:session_guard(db)
            return {"status":"recovery-open","intent":intent}
        if not prior or prior["owner_id"]!=owner:raise Hold("summary_recovery_conflict")
        receipt=db.execute("SELECT revision FROM bfit_synthetic.app_progress_summary WHERE tenant=%s AND owner_id=%s AND intent=%s",(tenant,owner,intent)).fetchone()
        if prior["state"]=="verified" and receipt:return {"status":"recovery-verified","revision":receipt["revision"]}
        if prior["state"]=="abandoned" and not receipt:return {"status":"recovery-abandoned"}
        if prior["state"]!="open":raise Hold("summary_recovery_conflict")
        if receipt:
            state="verified";result={"status":"recovery-verified","revision":receipt["revision"]}
        elif operation=="abandon":
            state="abandoned";result={"status":"recovery-abandoned"}
        else:
            return {"status":"recovery-unconfirmed"}
        db.execute("UPDATE bfit_synthetic.app_progress_recovery SET state=%s WHERE tenant=%s AND owner_id=%s AND intent=%s AND state='open'",(state,tenant,owner,intent))
        if session_guard is not None:session_guard(db)
        return result
