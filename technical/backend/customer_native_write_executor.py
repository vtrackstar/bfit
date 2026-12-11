"""Private native writer candidate; no public route or production connection.

The review callback is a trusted server configuration dependency, NEVER a
request field. It must review exact raw source/prior/next bytes, including
native semantics, continuity and safety; structural fixture review is not
production evidence. The SQL function rechecks session, consent and head.
"""
import json
from psycopg.pq import TransactionStatus
from .customer_control_executor import CLAIMS,ISSUER,HOLD,need,uid,uint,shape,_clean,_scope
from .customer_native_replay_review import canonical,strict,sha,digest

ROLE="bfit_customer_native_write_gateway"
LINK="SELECT bfit_account.customer_link_reviewed_native(%s::uuid,%s::uuid,%s,%s,%s,%s,%s,%s,%s) AS result"
APPEND="SELECT bfit_account.customer_append_reviewed_native(%s::uuid,%s::uuid,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) AS result"
ADD="SELECT bfit_account.customer_add_reviewed_native_family(%s::uuid,%s::uuid,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) AS result"
COMMON=("account","request","identityRevision","consentRevision","epoch","explicit","sourceDigest","nextRaw","nextDigest","operation")

def raw_ok(v,expected):
    return isinstance(v,str) and len(v.encode("utf-8"))<=262144 and digest(expected) and sha(v)==expected and canonical(strict(v))==v

def validate(command):
    need(shape(command,("claims","review")))
    c=command["claims"];p=command["review"]
    need(shape(c,CLAIMS) and uid(c["sub"]) and uid(c["session_id"]))
    need(c["iss"]==ISSUER and c["aud"]==c["role"]=="authenticated" and c["is_anonymous"] is False)
    need(uint(c["iat"]) and uint(c["exp"]) and 0<c["exp"]-c["iat"]<=3600)
    need(isinstance(p,dict) and p.get("operation") in ("initial-link","increment","add-family"))
    initial=p["operation"]=="initial-link"
    need(shape(p,COMMON if initial else (*COMMON,"baseRevision","baseDigest","priorRaw")))
    need(uid(p["account"]) and uid(p["request"]) and p["explicit"] is True)
    need(all(uint(p[k]) for k in ("identityRevision","consentRevision","epoch")) and p["identityRevision"]>=1 and p["epoch"]>=1)
    need(digest(p["sourceDigest"]) and raw_ok(p["nextRaw"],p["nextDigest"]))
    args=(p["account"],p["request"],p["identityRevision"],p["consentRevision"],p["epoch"])
    if initial:return LINK,(*args,p["sourceDigest"],p["nextRaw"],p["nextDigest"],True),c,p,1
    need(uint(p["baseRevision"]) and 1<=p["baseRevision"]<9007199254740991)
    need(raw_ok(p["priorRaw"],p["baseDigest"]) and p["baseDigest"]!=p["nextDigest"])
    old=dict(strict(p["priorRaw"]));new=dict(strict(p["nextRaw"]))
    if p["operation"]=="add-family":
        need(set(old)<set(new) and len(new)==len(old)+1 and all(old[k]==new[k] for k in old))
        statement=ADD
    else:
        need(set(old)==set(new) and sum(old[k]!=new[k] for k in old)==1)
        statement=APPEND
    return statement,(*args,p["baseRevision"],p["baseDigest"],p["priorRaw"],p["nextRaw"],p["sourceDigest"],p["nextDigest"],True),c,p,p["baseRevision"]+1

def _execute_write_locked(db,command,review_exact):
    statement,args,c,p,revision=validate(command)
    original,login=_scope(db)
    need(original and login!=ROLE and _clean(db))
    # Callback receives a detached immutable string. A client Boolean, digest
    # alone or structural validation cannot substitute for trusted native review.
    evidence=json.dumps({"subject":c["sub"],"session":c["session_id"],"review":p},ensure_ascii=False,separators=(",",":"),allow_nan=False)
    need(callable(review_exact) and review_exact(evidence) is True)
    db.execute("SET LOCAL ROLE bfit_customer_native_write_gateway")
    need(_scope(db)==(False,ROLE))
    db.execute("SELECT set_config('request.jwt.claims',%s,true)",(json.dumps(c,separators=(",",":"),allow_nan=False),))
    row=db.execute(statement,args).fetchone()
    need(shape(row,("result",)))
    result=row["result"]
    need(result==HOLD or (shape(result,("status","revision","digest","releaseAdmission")) and result["status"] in ("committed","replay-noop") and type(result["revision"]) is int and result["revision"]==revision and result["digest"]==p["nextDigest"] and result["releaseAdmission"] is False))
    db.execute("SELECT set_config('request.jwt.claims','',true)")
    need(_clean(db))
    db.execute("RESET ROLE")
    need(_scope(db)==(True,login) and _clean(db))
    return result

def create_customer_native_writer(*,enabled=False,review_exact=None):
    """Default-disabled private entrypoint. No automatic retry after HOLD."""
    def execute(db,command):
        if enabled is not True:return dict(HOLD)
        try:
            need(callable(review_exact) and db.autocommit and db.info.transaction_status==TransactionStatus.IDLE)
            with db.transaction():
                db.execute("SET LOCAL statement_timeout = '5s'")
                db.execute("SET LOCAL lock_timeout = '2s'")
                r=db.execute("""SELECT rolcanlogin AND NOT (rolsuper OR rolcreatedb OR
                 rolcreaterole OR rolreplication OR rolbypassrls OR rolinherit) AS restricted
                 FROM pg_roles WHERE rolname=session_user""").fetchone()
                need(r is not None and r["restricted"] is True)
                roles=db.execute("""SELECT rolname::text AS role FROM pg_roles
                 WHERE rolname<>session_user AND pg_has_role(session_user,oid,'MEMBER')
                 ORDER BY rolname""").fetchall()
                need(roles==[{"role":ROLE}])
                need(db.execute("SELECT pg_has_role(session_user,%s,'USAGE') AS inherited",(ROLE,)).fetchone()["inherited"] is False)
                result=_execute_write_locked(db,command,review_exact)
            need(db.info.transaction_status==TransactionStatus.IDLE)
            return result
        except Exception:
            return dict(HOLD)
    return execute
