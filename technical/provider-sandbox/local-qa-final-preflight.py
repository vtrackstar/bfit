"""Attended local preflight: session-pooler lock, dormant DB, empty namespace,
non-secret born-expired synthetic result-logging canary. Never activates a key,
enables consent, or changes secrets. Always rolls back synthetic row.
"""
import getpass,hashlib,re,runpy,secrets,sys,warnings
from pathlib import Path
BASE_BLOB="d6252127953d040ee28bf1fcec211f5a3cb961ab"
LOCK=(58241029,34100)
CHECK_LOCK="""SELECT pg_backend_pid(), EXISTS(SELECT 1 FROM pg_locks
 WHERE locktype='advisory' AND pid=pg_backend_pid() AND classid=58241029::oid
 AND objid=34100::oid AND objsubid=2 AND mode='ExclusiveLock' AND granted)"""
GENERATE="""WITH t AS (SELECT floor(extract(epoch from clock_timestamp())*1000)::bigint AS now)
 INSERT INTO bfit_mixed_key_fixture.keyring(kid,material,issue_from,issue_until,verify_until,revoked,purpose)
 SELECT %s,extensions.gen_random_bytes(32),now-120000,now-90000,now-60000,true,'advanced-append' FROM t
 RETURNING material"""
class Hold(Exception):pass
def need(v):
    if not v:raise Hold("preflight condition")
def clean(api):
    names=api.names()
    need(not any(n.startswith(("BFIT_MIXED_QA_","BFIT_MIXED_TRANSPORT_TEST_")) for n in names))
def locked(db,pid):
    need(db.execute(CHECK_LOCK).fetchone()==(pid,True))
def rehearsal(db,api,preflight,suffix):
    need(re.fullmatch(r"[a-f0-9]{24}",suffix))
    pid=None;result=None
    control="BFIT_LOG_CONTROL_"+suffix
    try:
        db.execute("SET TRANSACTION READ ONLY")
        preflight(db)
        clean(api)
        row=db.execute("SELECT pg_backend_pid(),pg_try_advisory_lock(%s,%s)",LOCK).fetchone()
        need(isinstance(row,tuple) and len(row)==2 and type(row[0]) is int and row[1] is True)
        pid=row[0];db.rollback()
        db.execute("SET TRANSACTION READ ONLY");locked(db,pid);db.rollback()
        db.execute("SET TRANSACTION READ WRITE");locked(db,pid)
        # Nonsecret positive log control; no credentials or secret values in SQL.
        db.execute("DO $$ BEGIN RAISE WARNING '"+control+"'; END $$")
        row=db.execute(GENERATE,("fixture-log-proof-"+suffix,)).fetchone()
        need(isinstance(row,tuple) and len(row)==1 and isinstance(row[0],(bytes,bytearray,memoryview)) and len(row[0])==32)
        result=bytes(row[0]).hex()
        # Public canary result, never used to sign; key is born revoked and expired.
        need(db.execute("SELECT count(*) FROM bfit_mixed_key_fixture.keyring WHERE kid=%s AND revoked AND verify_until<floor(extract(epoch from clock_timestamp())*1000)::bigint",("fixture-log-proof-"+suffix,)).fetchone()==(1,))
        db.rollback()
        db.execute("SET TRANSACTION READ ONLY");locked(db,pid);preflight(db);clean(api)
        need(db.execute("SELECT pg_advisory_unlock(%s,%s)",LOCK).fetchone()==(True,))
        need(db.execute(CHECK_LOCK).fetchone()==(pid,False));pid=None
        db.rollback()
        return control,result
    finally:
        db.rollback()
        if pid is not None:
            # Release only the exact known session lock. No blind unlock-all.
            db.execute("SET TRANSACTION READ ONLY")
            locked(db,pid)
            need(db.execute("SELECT pg_advisory_unlock(%s,%s)",LOCK).fetchone()==(True,))
            need(db.execute(CHECK_LOCK).fetchone()==(pid,False));db.rollback()


def check_local_session(db,api,opener,token):
    """Read-only account/session qualification, disabled endpoint and local
    logout only. No signing keys, secret writes, consent or workout changes.
    An unqualified token is never used to log out an unidentified account.
    """
    from urllib.request import Request
    from bounded_qa_operator_assembly import qualify_local_session
    from bounded_qa_provider_readback import BASE,PUBLIC,EDGE,HOLD
    from bounded_qa_finalization import SESSION_COUNT
    from bounded_qa_operator_session import ACTIVE
    session,readback=qualify_local_session(db,opener,token,api)
    try:
        need(session.acquire() is True)
        need(readback.head()==session.lease.baseline)
        code,body=readback._post(EDGE,{"operation":"qa-runtime-status","expected":{"account":session.lease.account,"mode":"disabled"}},with_status=True)
        need(code==503 and body==HOLD)
        # Only the exact qualified disposable session, never global logout.
        target=BASE+"/auth/v1/logout?scope=local"
        req=Request(target,method="POST",headers={"apikey":PUBLIC,"Authorization":"Bearer "+token,"Accept":"application/json"})
        with opener.open(req,timeout=12) as response:
            need(response.geturl()==target and response.status in (200,204))
        readback._token=None
        def absent():
            return db.execute(ACTIVE,(session.auth_session,session.lease.subject)).fetchone()==(0,) and db.execute(SESSION_COUNT).fetchone()==(0,)
        need(session._read(absent) is True)
    finally:
        session.close()
    need(session.closed)
    return True

def main():
    warnings.simplefilter("error",getpass.GetPassWarning)
    root=Path(__file__).resolve().parent
    db=None
    try:
        need(sys.argv[1:] in ([],["--session-check"]))
        session_check=sys.argv[1:]==["--session-check"]
        need(sys.stdin.isatty() and sys.stderr.isatty())
        path=root/"bfit-preflight.py";ca=root/"prod-ca-2021.crt"
        raw=path.read_bytes();need(ca.is_file() and hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\0"+raw).hexdigest()==BASE_BLOB)
        m=runpy.run_path(str(path))
        confirmation="VERIFIED DISPOSABLE SESSION ONLY" if session_check else "VERIFIED NONSECRET ONLY"
        need(input("Confirm exclusive local sandbox test (type "+confirmation+"): ")==confirmation)
        api=m["SecretAPI"](getpass.getpass("Scoped secrets read/write PAT (local only): "))
        db=m["connect_local"](ca,True,getpass.getpass("Database password (local only): "))
        if session_check:
            token=getpass.getpass("Fresh disposable QA access JWT (local only): ")
            need(check_local_session(db,api,api.opener,token) is True)
            db=None
            print("LOCAL_DISPOSABLE_SESSION_CHECK_PASS; activation=false; logout=verified",flush=True)
            return 0
        control,result=rehearsal(db,api,m["preflight"],secrets.token_hex(12))
        db.close();db=None
        print("NONSECRET_LOG_CONTROL "+control,flush=True)
        print("NONSECRET_LOG_RESULT "+result,flush=True)
        print("FINAL_LOCAL_PREFLIGHT_PASS; activation=false; keys=0; namespace=empty",flush=True)
        return 0
    except (Exception,KeyboardInterrupt):
        print("HOLD: preflight incomplete; do not retry until reviewed",flush=True)
        return 2
    finally:
        if db is not None:
            try:db.close()
            except Exception:pass
if __name__=="__main__":sys.exit(main())
