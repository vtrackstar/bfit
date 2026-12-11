"""Private customer history integrity executor; not a public export or restore.
Claims must come from independently authenticated server code. Actual workout
semantics, customer consent and device recovery require separate qualification.
"""
import json
from psycopg.pq import TransactionStatus
from .customer_control_executor import CLAIMS,ISSUER,HOLD,need,uid,uint,shape,_clean,_scope
from .customer_native_replay_review import replay,digest,MAX_EVENTS,strict

ROLE="bfit_customer_history_gateway"
MAX_PACKET_BYTES=10*1024*1024

def _result(db,statement,args):
    row=db.execute(statement,args).fetchone()
    need(shape(row,("result",)))
    return row["result"]

def _execute_history_locked(db,command):
    need(shape(command,("claims","account")))
    account=command["account"];c=command["claims"]
    need(uid(account) and shape(c,CLAIMS) and uid(c["sub"]) and uid(c["session_id"]))
    need(c["iss"]==ISSUER and c["aud"]==c["role"]=="authenticated" and c["is_anonymous"] is False)
    need(uint(c["iat"]) and uint(c["exp"]) and 0<c["exp"]-c["iat"]<=3600)
    original,login=_scope(db)
    need(original and login!=ROLE and _clean(db))
    db.execute("SET LOCAL ROLE bfit_customer_history_gateway")
    need(_scope(db)==(False,ROLE))
    db.execute("SELECT set_config('request.jwt.claims',%s,true)",(json.dumps(c,separators=(",",":"),allow_nan=False),))
    head=_result(db,"SELECT bfit_account.customer_history_head(%s::uuid) AS result",(account,))
    need(shape(head,("status","revision","generation","digest","releaseAdmission")))
    need(head["status"]=="head-verified" and head["releaseAdmission"] is False and type(head["generation"]) is int and head["generation"]==0)
    need(uint(head["revision"]) and 1<=head["revision"]<=MAX_EVENTS+1 and digest(head["digest"]))
    packet=_result(db,"SELECT bfit_account.customer_history_snapshot(%s::uuid,%s,%s) AS result",(account,head["revision"],head["digest"]))
    need(shape(packet,("status","head","anchors","events","initialReceipt","releaseAdmission")))
    need(packet["status"]=="snapshot-ready" and packet["releaseAdmission"] is False)
    need(len(json.dumps(packet,ensure_ascii=False,separators=(",",":"),allow_nan=False).encode("utf-8"))<=MAX_PACKET_BYTES)
    raw=replay(packet["head"],packet["anchors"],packet["events"],packet["initialReceipt"],trusted_revision=head["revision"],trusted_digest=head["digest"])
    # Recheck current authenticated head before returning any verified bytes.
    need(_result(db,"SELECT bfit_account.customer_history_head(%s::uuid) AS result",(account,))==head)
    db.execute("SELECT set_config('request.jwt.claims','',true)")
    need(_clean(db))
    db.execute("RESET ROLE")
    need(_scope(db)==(True,login) and _clean(db))
    # Internal server-only result. Never serialize directly to the browser.
    return {"status":"history-integrity-verified","revision":head["revision"],"digest":head["digest"],"rows":strict(raw),"semanticVerified":False,"restoreAuthorized":False,"releaseAdmission":False}

def execute_customer_history(db,command):
    """One restricted transaction, no automatic retries or direct table reads."""
    try:
        need(db.autocommit and db.info.transaction_status==TransactionStatus.IDLE)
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
            result=_execute_history_locked(db,command)
        need(db.info.transaction_status==TransactionStatus.IDLE)
        return result
    except Exception:
        return dict(HOLD)
