"""Durable first-link rehearsal using the existing synthetic manifest/blob/receipt store.
No API endpoint, hosted connection, local-device write or actual provider authorization.
Nine-family scope is isolated from the existing four-family transport. Trusted adapters
must be server-owned; no request JSON, client consent claim or digest grants authority.
"""
import copy,hashlib,json
from .store import connect
from .contracts import Hold
from .private_http import ident
from .training_sync_control import require_sync
from .training_sync_snapshot import digest,write_manifest,materialize
from .nine_family_server_preflight import rows,KEYS,snapshot_digest,integer,hex_digest,exact

PREFIX="fixture-nine-link-"
FIELDS=("subject","tenant","epoch","intent","destinationRevision","destinationDigest","scope","sourceRevision","sourceDigest","localDigest","recordCount","retainedLocal")
def require(condition,message):
    if not condition:raise Hold(message)
def validate_nine(payload):
    try:p=rows(payload)
    except (ValueError,TypeError,UnicodeError,RecursionError) as e:raise Hold("invalid nine-family records") from e
    require(1<=len(p)<=len(KEYS),"nonempty native records required")
    return p
def canonical(value):
    return json.dumps(value,sort_keys=True,ensure_ascii=False,separators=(",",":"),allow_nan=False)
def hash_value(value):
    return hashlib.sha256(canonical(value).encode("utf-8")).hexdigest()
def receipt_intent(b):
    # Reserved namespace, 192-bit collision-resistant ID. Exact full binding is
    # separately hashed in receipt; collision never authorizes another request.
    return PREFIX+hash_value([b["tenant"],b["subject"],b["intent"]])[:48]
def initial_commit(binding,payload,*,trusted_review,session_guard,control_revision,issued_at,expires_at,clock,fictional=False):
    require(fictional is True and all(callable(x) for x in (trusted_review,session_guard,clock)),"local fictional adapters required")
    b=copy.deepcopy(binding)
    require(exact(b,FIELDS) and all(ident(b[k]) for k in ("subject","tenant","intent")) and b["scope"]=="initial-self-training-records" and b["destinationRevision"]==0 and type(b["destinationRevision"]) is int and integer(b["epoch"]) and integer(b["sourceRevision"]) and type(b["recordCount"]) is int and 1<=b["recordCount"]<=len(KEYS),"invalid initial link binding")
    require(not b["intent"].startswith(PREFIX),"reserved intent")
    require(all(hex_digest(b[k]) for k in ("destinationDigest","sourceDigest","localDigest")) and exact(b["retainedLocal"],("baseline","receipts")) and type(b["retainedLocal"]["baseline"]) is int and b["retainedLocal"]["baseline"]==1 and integer(b["retainedLocal"]["receipts"]) and b["retainedLocal"]["receipts"]<=b["sourceRevision"],"invalid source evidence")
    require(all(integer(x) for x in (control_revision,issued_at,expires_at)) and 0<expires_at-issued_at<=120000,"invalid server review lifetime")
    tenant,owner=b["tenant"],b["subject"]
    p=validate_nine(copy.deepcopy(payload));d=digest(p)
    require(len(p)==b["recordCount"],"record inventory mismatch")
    empty=dict(subject=owner,revision=0,quarantined=False,rows=[])
    local=dict(subject=owner,revision=b["sourceRevision"],quarantined=False,rows=p)
    require(snapshot_digest(empty,owner)==b["destinationDigest"] and snapshot_digest(local,owner)==b["localDigest"],"digest mismatch")
    intent=receipt_intent(b)
    envelope=dict(scope="bfit-initial-nine-v1",binding=b,controlRevision=control_revision,issuedAt=issued_at,expiresAt=expires_at)
    evidence_hash=hash_value(envelope)
    values=(evidence_hash,b["localDigest"],b["destinationDigest"])
    expected_identity=dict(subject=owner,tenant=tenant,epoch=b["epoch"],verified=True,fresh=True,sessionActive=True)
    def guard(db):
        t=clock()
        require(integer(t) and issued_at<=t<=expires_at,"review expired")
        a=session_guard(db)
        require(a==expected_identity and all(a[k] is True for k in ("verified","fresh","sessionActive")) and type(a["epoch"]) is int,"session changed")
        require_sync(db,tenant,owner)
        c=db.execute("SELECT revision FROM bfit_synthetic.app_training_sync_control WHERE tenant=%s AND owner_id=%s",(tenant,owner)).fetchone()
        require((c["revision"] if c else 0)==control_revision,"control changed")
    def lock(db):
        db.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s,58241009))",(tenant,))
        guard(db)
    def inspect(db):
        r=db.execute("SELECT * FROM bfit_synthetic.app_training_sync_receipt WHERE tenant=%s AND intent=%s",(tenant,intent)).fetchone()
        if r:
            require(r["owner_id"]==owner and tuple(r[k] for k in ("base_digest","local_digest","remote_digest"))==values and r["state"]=="committed","receipt conflict")
            m=db.execute("SELECT revision,digest FROM bfit_synthetic.app_training_sync_manifest WHERE tenant=%s AND owner_id=%s AND intent=%s",(tenant,owner,intent)).fetchone()
            require(m is not None and m["revision"]==1 and m["digest"]==d,"manifest conflict")
            require(materialize(db,tenant,owner,m,validator=validate_nine)["payload"]==p,"exact readback mismatch")
            return True
        # No prior legacy OR manifest history and no other unresolved intent.
        for table in ("app_training_sync_snapshot","app_training_sync_manifest"):
            require(not db.execute("SELECT 1 FROM bfit_synthetic."+table+" WHERE tenant=%s AND owner_id=%s LIMIT 1",(tenant,owner)).fetchone(),"destination not empty")
        require(not db.execute("SELECT 1 FROM bfit_synthetic.app_training_sync_receipt WHERE tenant=%s AND owner_id=%s AND state='open'",(tenant,owner)).fetchone(),"pending receipt requires review")
        return False
    def result(status):return dict(status=status,revision=1,uploadAuthorized=False,restoreAuthorized=False,applyAuthorized=False,trainingAuthorized=False,releaseAdmission=False)
    with connect() as db,db.transaction():
        lock(db)
        if inspect(db):return result("fictional-initial-replay-noop")
    # Expensive trusted native proof outside DB lock. Full source digest is
    # checked by native source review; receipt does not contain local metadata.
    proof=trusted_review(copy.deepcopy(envelope),copy.deepcopy(p))
    require(proof==dict(envelope=envelope,nativeValid=True,observedHistoryPreserved=True,sourceReviewed=True,safetyClear=True,attemptAbsent=True) and all(proof[k] is True for k in ("nativeValid","observedHistoryPreserved","sourceReviewed","safetyClear","attemptAbsent")),"independent native proof required")
    with connect() as db,db.transaction():
        lock(db)
        if inspect(db):return result("fictional-initial-replay-noop")
        db.execute("INSERT INTO bfit_synthetic.app_training_sync_receipt VALUES (%s,%s,%s,%s,%s,%s,'open')",(tenant,owner,intent,*values))
        write_manifest(db,tenant,owner,1,intent,d,p)
        updated=db.execute("UPDATE bfit_synthetic.app_training_sync_receipt SET state='committed' WHERE tenant=%s AND owner_id=%s AND intent=%s AND state='open'",(tenant,owner,intent))
        require(updated.rowcount==1,"receipt update failed")
        guard(db)
        require(inspect(db),"readback failed")
        return result("fictional-initial-nine-committed")
