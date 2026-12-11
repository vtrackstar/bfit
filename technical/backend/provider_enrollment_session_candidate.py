"""Transaction-bound account lookup and enrollment rehearsal.

Local disposable PostgreSQL only. No hosted migration, public RPC, login
role, or actual credential. Existing proof validator and enrollment role
remain separate. A provider-backed adapter is still required for real users.
"""
from .provider_identity_candidate import verify_provider_proof

class AccountHold(Exception):
    pass

def _account_session(db,token,config,verify,now,*,create=False,fictional=False):
    hold={"status":"unavailable","uploadAuthorized":False,"productionEnabled":False}
    if fictional is not True:return hold
    try:
        if db.info.dbname!="bfit_synthetic" or db.info.host not in ("127.0.0.1","::1"):return hold
        p=verify_provider_proof(token,config,verify,now,fictional=True)
        if not p:return hold
        with db.transaction():
            if db.execute("SELECT current_user AS role").fetchone()["role"]!="bfit_account_enroller":raise AccountHold()
            def fence():
                return db.execute("SELECT bfit_account.fixture_session_fence(%s::uuid,%s::uuid) AS eligible",(p["sub"],p["session_id"])).fetchone()["eligible"] is True
            # The proof locks the exact mock session and user rows. Never
            # accept an account ID supplied by the browser.
            if not fence():raise AccountHold()
            db.execute("SELECT set_config('bfit.enrollment_subject',%s,true)",(p["sub"],))
            if create is True:
                db.execute("INSERT INTO bfit_account.identity(auth_subject) VALUES (%s) ON CONFLICT (auth_subject) DO NOTHING",(p["sub"],))
            row=db.execute("SELECT account_id,lifecycle,revision FROM bfit_account.identity WHERE auth_subject=%s",(p["sub"],)).fetchone()
            db.execute("SELECT set_config('bfit.enrollment_subject','',true)")
            # Recheck after a potentially waiting insert/lookup. Raise rather
            # than return on failed evidence so a new mapping is rolled back.
            if not fence():raise AccountHold()
            if not row or row["lifecycle"]!="active":raise AccountHold()
            return {"status":"fictional-account-ready","accountId":str(row["account_id"]),"revision":row["revision"],"uploadAuthorized":False,"productionEnabled":False}
    except Exception:return hold

def inspect_current_session(db,token,config,verify,now,*,fictional=False):
    """Read an existing mapping only. No enrollment or lifecycle update."""
    return _account_session(db,token,config,verify,now,fictional=fictional)

def enroll_current_session(db,token,config,verify,now,*,explicit=False,fictional=False):
    if explicit is not True:
        return {"status":"unavailable","uploadAuthorized":False,"productionEnabled":False}
    return _account_session(db,token,config,verify,now,create=True,fictional=fictional)
