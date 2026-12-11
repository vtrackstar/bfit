"""Private receipt-only transaction candidate; no hosting or provider route.

Trusted server code must authenticate the exact bearer before passing its
allowlisted claims. No workout bytes, write, consent or enrollment authority.
An unknown receipt remains HOLD, never permission to resend a write.
"""
import json
import re
from psycopg.pq import TransactionStatus
from .customer_control_executor import CLAIMS,ISSUER,HOLD,GUC,need,uid,uint,shape,_clean,_scope

ROLE="bfit_customer_receipt_gateway"
INITIAL="SELECT bfit_account.customer_initial_native_receipt(%s::uuid,%s::uuid,%s) AS result"
INCREMENT="SELECT bfit_account.customer_native_receipt(%s::uuid,%s::uuid,%s,%s,%s,%s) AS result"

def digest(v):
    return isinstance(v,str) and re.fullmatch(r"[a-f0-9]{64}",v) is not None

def validate(command):
    need(shape(command,("claims","name","args")))
    c=command["claims"];a=command["args"]
    need(shape(c,CLAIMS) and uid(c["sub"]) and uid(c["session_id"]))
    need(c["iss"]==ISSUER and c["aud"]==c["role"]=="authenticated" and c["is_anonymous"] is False)
    need(uint(c["iat"]) and uint(c["exp"]) and 0<c["exp"]-c["iat"]<=3600)
    need(isinstance(a,list) and len(a)>=2 and uid(a[0]) and uid(a[1]))
    if command["name"]=="initial-receipt":
        need(len(a)==3 and digest(a[2]))
        return INITIAL,tuple(a),c,1,a[2]
    need(command["name"]=="increment-receipt" and len(a)==6)
    need(uint(a[2]) and 1<=a[2]<9007199254740991 and all(digest(v) for v in a[3:]))
    need(a[3]!=a[4])
    return INCREMENT,tuple(a),c,a[2]+1,a[4]

def _execute_receipt_locked(db,command):
    statement,args,claims,revision,expected=validate(command)
    original,login=_scope(db)
    need(original and login!=ROLE and _clean(db))
    db.execute("SET LOCAL ROLE bfit_customer_receipt_gateway")
    need(_scope(db)==(False,ROLE))
    db.execute("SELECT set_config('request.jwt.claims',%s,true)",(json.dumps(claims,separators=(",",":"),allow_nan=False),))
    row=db.execute(statement,args).fetchone()
    need(shape(row,("result",)))
    result=row["result"]
    need(result==HOLD or (shape(result,("status","revision","digest","releaseAdmission")) and result["status"]=="receipt-verified" and type(result["revision"]) is int and result["revision"]==revision and result["digest"]==expected and result["releaseAdmission"] is False))
    db.execute("SELECT set_config('request.jwt.claims','',true)")
    need(_clean(db))
    db.execute("RESET ROLE")
    need(_scope(db)==(True,login) and _clean(db))
    return result

def execute_customer_receipt(db,command):
    """Fresh restricted transaction only. A receipt query does not write history."""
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
            result=_execute_receipt_locked(db,command)
        need(db.info.transaction_status==TransactionStatus.IDLE)
        return result
    except Exception:
        return dict(HOLD)
