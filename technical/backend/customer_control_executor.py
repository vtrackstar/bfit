"""Private control executor candidate; no network, DSN, route or deployment.

Only call with the exact claim projection from independently authenticated
server code. Never expose this function or its command input to a browser.
The database resolver rechecks live session, account, consent and release gate.
A separately qualified production login must be limited to the control role.
"""
import json
import re
from psycopg.pq import TransactionStatus

ROLE="bfit_customer_control_gateway"
CLAIMS={"sub","session_id","iss","aud","role","is_anonymous","iat","exp"}
ISSUER="https://plymigufepnnlzgybpuh.supabase.co/auth/v1"
UUID=re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")
HOLD={"status":"review-required","releaseAdmission":False}
GUC=("request.jwt.claims","bfit.training_subject","bfit.training_account","bfit.enrollment_subject")
ENROLL="SELECT bfit_account.customer_enroll(%s) AS result"
CONTROL="SELECT bfit_account.customer_consent_control(%s::uuid,%s,%s,%s,%s,%s) AS result"

class ControlHold(Exception):pass

def need(ok):
    if not ok:raise ControlHold("customer control held")

def uint(v):
    return type(v) is int and 0<=v<=9007199254740991

def uid(v):
    return isinstance(v,str) and UUID.fullmatch(v) is not None

def shape(v,keys):
    return isinstance(v,dict) and set(v)==set(keys)

def validate(command):
    need(shape(command,("claims","name","args")))
    c=command["claims"];args=command["args"];name=command["name"]
    need(shape(c,CLAIMS) and uid(c["sub"]) and uid(c["session_id"]))
    need(c["iss"]==ISSUER and c["aud"]==c["role"]=="authenticated" and c["is_anonymous"] is False)
    need(uint(c["iat"]) and uint(c["exp"]) and 0<c["exp"]-c["iat"]<=3600)
    need(isinstance(args,list))
    if name=="enroll":
        need(len(args)==1 and args[0] is True)
        return ENROLL,tuple(args),c
    need(name=="control" and len(args)==6 and uid(args[0]))
    op=args[1]
    if op=="inspect":
        need(args[2:5]==[None,None,None] and args[5] is False)
    else:
        need(op in ("enable-sync","pause","resume","request-deletion") and args[5] is True)
        need(all(uint(v) and v<9007199254740991 for v in args[2:5]) and args[2]>=1 and args[4]>=1)
    return CONTROL,tuple(args),c

def consent(v,status):
    return shape(v,("status","lifecycle","identityRevision","consentRevision","epoch","enabled","uploadAuthorized","releaseAdmission")) and v["status"]==status and v["lifecycle"] in ("active","paused","deletion-review") and all(uint(v[k]) for k in ("identityRevision","consentRevision","epoch")) and v["identityRevision"]>=1 and v["epoch"]>=1 and type(v["enabled"]) is bool and (not v["enabled"] or v["lifecycle"]=="active") and v["uploadAuthorized"] is False and v["releaseAdmission"] is False

def result_ok(v,statement,args):
    if v==HOLD:return True
    if statement==ENROLL:
        return shape(v,("status","accountId","revision","consent","uploadAuthorized","releaseAdmission")) and v["status"]=="account-ready" and uid(v["accountId"]) and uint(v["revision"]) and consent(v["consent"],"account-state") and v["revision"]==v["consent"]["identityRevision"] and v["consent"]["lifecycle"] in ("active","paused") and v["uploadAuthorized"] is False and v["releaseAdmission"] is False
    if args[1]=="inspect":return consent(v,"account-state")
    life={"pause":"paused","request-deletion":"deletion-review"}.get(args[1],"active")
    return consent(v,"control-applied") and v["identityRevision"]==args[2]+1 and v["consentRevision"]==args[3]+1 and v["epoch"]==args[4]+1 and v["enabled"] is (args[1]=="enable-sync") and v["lifecycle"]==life

def _scope(db):
    row=db.execute("SELECT current_user=session_user AS original, current_user::text AS role").fetchone()
    return row["original"] is True,row["role"]

def _clean(db):
    return all(not db.execute("SELECT current_setting(%s,true) AS v",(k,)).fetchone()["v"] for k in GUC)

def _execute_locked(db,command):
    """Internal core: caller owns transaction/savepoint and rollback on error."""
    statement,args,claims=validate(command)
    original,role=_scope(db)
    need(original and role!=ROLE and _clean(db))
    # The session's own role must be restored before any other request.
    db.execute("SET LOCAL ROLE bfit_customer_control_gateway")
    need(_scope(db)==(False,ROLE))
    db.execute("SELECT set_config('request.jwt.claims',%s,true)",(json.dumps(claims,separators=(",",":"),allow_nan=False),))
    row=db.execute(statement,args).fetchone()
    need(shape(row,("result",)) and result_ok(row["result"],statement,args))
    result=row["result"]
    db.execute("SELECT set_config('request.jwt.claims','',true)")
    need(_clean(db))
    db.execute("RESET ROLE")
    need(_scope(db)==(True,role) and _clean(db))
    return result

def _restricted_login(db):
    """Reject elevated or inherited/multi-role connections before any command."""
    row=db.execute("""SELECT rolcanlogin AND NOT (rolsuper OR rolcreatedb OR
        rolcreaterole OR rolreplication OR rolbypassrls OR rolinherit) AS restricted
        FROM pg_roles WHERE rolname=session_user""").fetchone()
    need(row is not None and row["restricted"] is True)
    roles=db.execute("""SELECT rolname::text AS role FROM pg_roles
        WHERE rolname<>session_user AND pg_has_role(session_user,oid,'MEMBER')
        ORDER BY rolname""").fetchall()
    need(roles==[{"role":ROLE}])
    row=db.execute("SELECT pg_has_role(session_user,%s,'USAGE') AS inherited",(ROLE,)).fetchone()
    need(row["inherited"] is False)
    need(_scope(db)[0] and _clean(db))

def execute_customer_control(db,command):
    """One fresh dedicated transaction; no retries. HOLD may be ambiguous.

    Caller must supply an independently qualified least-privilege connection,
    with dict_row and autocommit; never an existing request transaction.
    """
    try:
        need(db.autocommit and db.info.transaction_status==TransactionStatus.IDLE)
        with db.transaction():
            db.execute("SET LOCAL statement_timeout = '5s'")
            db.execute("SET LOCAL lock_timeout = '2s'")
            _restricted_login(db)
            result=_execute_locked(db,command)
        need(db.info.transaction_status==TransactionStatus.IDLE)
        return result
    except Exception:
        # Caller must discard ambiguous/broken connections, never replay.
        return dict(HOLD)

def verify_customer_renewal_eligibility(db,binding,claims):
    """Private adapter for the renewal candidate's live eligibility callback.

    Reuse the qualified owner-scoped inspect operation; no new SQL grants.
    Account must exist, match verified subject/session, and remain active or
    paused. Never enroll or enable sync as a side effect of renewal.
    """
    try:
        need(shape(binding,("ref","account","subject","session","generation","issuedAt","expiresAt","localUntil")))
        need(isinstance(binding["ref"],str) and re.fullmatch(r"[a-f0-9]{64}",binding["ref"]))
        need(all(uid(binding[k]) for k in ("account","subject","session")))
        need(binding["account"]!=binding["subject"])
        need(all(uint(binding[k]) for k in ("generation","issuedAt","expiresAt","localUntil")))
        need(shape(claims,CLAIMS) and claims["sub"]==binding["subject"] and claims["session_id"]==binding["session"])
        need(uint(claims["iat"]) and uint(claims["exp"]) and claims["iat"]>binding["issuedAt"])
        need(binding["localUntil"]>claims["iat"])
        state=execute_customer_control(db,{"name":"control","claims":claims,"args":[binding["account"],"inspect",None,None,None,False]})
        return consent(state,"account-state") and state["lifecycle"] in ("active","paused")
    except Exception:
        return False


def verify_customer_session_eligibility(db,binding,claims,clock=None):
    """Established-session live fence; no enrollment or credential rotation.
    Unlike renewal, the token timestamps must equal the vault binding.
    The restricted inspect transaction independently checks live auth.sessions,
    owner, lifecycle and release gate. No upload authority is implied.
    """
    try:
        import time
        now=(clock or time.time)()
        need(shape(binding,("ref","account","subject","session","generation","issuedAt","expiresAt","localUntil")))
        need(isinstance(binding["ref"],str) and re.fullmatch(r"[a-f0-9]{64}",binding["ref"]))
        need(all(uid(binding[k]) for k in ("account","subject","session")) and binding["account"]!=binding["subject"])
        need(all(uint(binding[k]) for k in ("generation","issuedAt","expiresAt","localUntil")) and binding["generation"]<9007199254740991)
        need(binding["issuedAt"]<=now<min(binding["expiresAt"],binding["localUntil"]) and now-binding["issuedAt"]<=300)
        need(0<binding["expiresAt"]-binding["issuedAt"]<=3600)
        need(shape(claims,CLAIMS) and claims["sub"]==binding["subject"] and claims["session_id"]==binding["session"])
        need(type(claims["iat"]) is int and type(claims["exp"]) is int and claims["iat"]==binding["issuedAt"] and claims["exp"]==binding["expiresAt"])
        state=execute_customer_control(db,{"name":"control","claims":claims,"args":[binding["account"],"inspect",None,None,None,False]})
        return consent(state,"account-state") and state["lifecycle"] in ("active","paused")
    except Exception:
        return False
