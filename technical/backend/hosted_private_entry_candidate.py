"""Server-side private entry transport contract, not enabled or deployed.
The eventual connection factory must be independently qualified. No route,
credential provisioning, native-review bypass or caller-controlled SQL.
"""
import json,re,os
from psycopg.types.json import Jsonb
from psycopg.pq import TransactionStatus
from .contracts import require
from .hosted_increment_admission_contract import SCOPES

ROLE="bfit_qa_private_entry"
APPEND="SELECT bfit_private_entry.append_reviewed(%s,%s,%s,%s,%s) AS result"
RECEIPT="SELECT bfit_private_entry.read_receipt(%s,%s,%s,%s,%s) AS result"
HOLD={"status":"review-required","releaseAdmission":False}
UUID=re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\Z")
HEX=re.compile(r"[0-9a-f]{64}\Z")
INTENT=re.compile(r"[A-Za-z0-9_-]{1,128}\Z")
KID=re.compile(r"[a-z0-9-]{1,64}\Z")
FIELDS={"subject","session","account","intent","expectedRevision","baseDigest","candidateDigest","scope","identityRevision","consentRevision","epoch","validatorSeal","issuedAt","expiresAt"}

def match(regex,value):
    return type(value) is str and regex.fullmatch(value) is not None

def integer(value,lo,hi):
    return type(value) is int and lo<=value<=hi

def binding(ticket,account,intent,revision,digest):
    require(type(ticket) is dict and set(ticket)=={"kid","ticket"} and match(KID,ticket["kid"]),"private ticket shape")
    t=ticket["ticket"]
    require(type(t) is dict and set(t)=={"envelope","tag"} and match(HEX,t["tag"]),"private ticket shape")
    e=t["envelope"]
    require(type(e) is dict and set(e)==FIELDS,"private envelope shape")
    require(all(match(UUID,e[k]) for k in ("subject","session","account")) and match(UUID,account) and match(INTENT,intent) and integer(revision,1,15),"private request shape")
    require(e["account"]==account and e["intent"]==intent and type(e["expectedRevision"]) is int and e["expectedRevision"]==revision and e["candidateDigest"]==digest,"private request binding")
    require(all(match(HEX,e[k]) for k in ("baseDigest","candidateDigest","validatorSeal")) and match(HEX,digest),"private digest shape")
    require(all(integer(e[k],0,9007199254740991) for k in ("identityRevision","consentRevision","epoch","issuedAt","expiresAt")) and e["identityRevision"]>=1 and e["epoch"]>=1 and 1<=e["expiresAt"]-e["issuedAt"]<=30000,"private time/revision shape")
    require(type(e["scope"]) is str and e["scope"] in SCOPES and len(json.dumps(ticket,separators=(",",":"),ensure_ascii=True).encode("ascii"))<=16384,"private ticket budget")
    # This is only transport validation. The private database function must
    # verify HMAC/domain, native review seal, live session and locked state.

def result_checked(row,expected_status,revision,digest):
    require(type(row) is dict and set(row)=={"result"},"private result shape")
    v=row["result"]
    # Even an exact refusal must abort the surrounding transaction.
    # Never commit an unexpected side effect alongside a refusal.
    require(type(v) is dict and set(v)=={"status","revision","digest","releaseAdmission"} and v["status"]==expected_status and type(v["revision"]) is int and v["revision"]==revision and v["digest"]==digest and v["releaseAdmission"] is False,"private result mismatch")
    return dict(v)

def _execute(db,statement,args,status,revision,digest):
    require(os.environ.get('CI')=='true' and db.info.dbname=='bfit_synthetic' and db.info.host in ('127.0.0.1','::1'),'isolated transport only')
    require((statement,status) in ((APPEND,'fixture-committed'),(RECEIPT,'fixture-replay-noop')),'fixed operation only')
    require(db.prepare_threshold is None,"prepared statements disabled")
    require(db.autocommit is True and db.info.transaction_status==TransactionStatus.IDLE,"fresh dedicated transaction required")
    # Receipt needs locked reads, so force rollback rather than READ ONLY
    # (which would prohibit SELECT FOR SHARE in PostgreSQL).
    with db.transaction(force_rollback=statement==RECEIPT):
        db.execute("SET LOCAL statement_timeout='5s'")
        db.execute("SET LOCAL lock_timeout='2s'")
        db.execute("SET LOCAL idle_in_transaction_session_timeout='5s'")
        db.execute("SET LOCAL search_path=pg_catalog")
        role=db.execute("""SELECT current_user::text AS role,session_user::text AS login,
          rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls OR rolinherit AS elevated,
          EXISTS(SELECT 1 FROM pg_auth_members m WHERE m.member=r.oid) AS member
          FROM pg_roles r WHERE rolname=current_user""").fetchone()
        require(role=={"role":ROLE,"login":ROLE,"elevated":False,"member":False},"dedicated entry login required")
        from .hosted_restricted_connection_candidate import SETTINGS
        settings={x["name"]:x["setting"] for x in db.execute("SELECT name,setting FROM pg_settings WHERE name=ANY(%s)",(list(SETTINGS),))}
        require(settings==SETTINGS,"logging boundary not qualified")
        # Caller-controlled GUCs are never an authority input. The database
        # entry must independently reject or clear them before signed context.
        cursor=db.execute(statement,args)
        row=cursor.fetchone()
        require(cursor.fetchone() is None,"private result cardinality")
        result=result_checked(row,status,revision,digest)
    require(db.info.transaction_status==TransactionStatus.IDLE,"transaction not released")
    return result

def append_reviewed(db,ticket,account,intent,revision,payload,*,fixture=False):
    """Disabled until a reviewed real hosted entry is installed and qualified."""
    import hashlib
    try:
        require(fixture is True,"entry not admitted")
        require(type(payload) is str and 1<=len(payload)<=262144 and "\x00" not in payload and len(payload.encode("utf-8"))<=262144,"payload budget")
        digest=hashlib.sha256(payload.encode("utf-8")).hexdigest()
        binding(ticket,account,intent,revision,digest)
        return _execute(db,APPEND,(Jsonb(ticket),account,intent,revision,payload),"fixture-committed",revision+1,digest)
    except Exception:
        # Commit acknowledgement may be lost. HOLD does not prove absence of
        # effects; resolve with a separately signed fresh receipt, never an
        # automatic second append or a fabricated success.
        return dict(HOLD)

def read_receipt(db,ticket,account,intent,revision,digest,*,fixture=False):
    try:
        require(fixture is True and integer(revision,2,16),"receipt not admitted")
        binding(ticket,account,intent,revision-1,digest)
        return _execute(db,RECEIPT,(Jsonb(ticket),account,intent,revision,digest),"fixture-replay-noop",revision,digest)
    except Exception:
        return dict(HOLD)
