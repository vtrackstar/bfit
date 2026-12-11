"""Transaction-bound account enrollment rehearsal using current session rows.

Local disposable PostgreSQL only. No hosted migration, new public RPC, login
role, or actual credential. Existing proof validator and enrollment role
remain separate. A provider-backed adapter is still required for real users.
"""
from .provider_identity_candidate import verify_provider_proof

# The local test owner creates a narrow session proof function; the enroller
# receives only a boolean. No provider auth-table SELECT grant to API roles.
def enroll_current_session(db, token, config, verify, now, *, explicit=False, fictional=False):
    hold={"status":"unavailable","uploadAuthorized":False,"productionEnabled":False}
    if explicit is not True or fictional is not True:return hold
    try:
        if db.info.dbname!="bfit_synthetic" or db.info.host not in ("127.0.0.1","::1"):return hold
        p=verify_provider_proof(token,config,verify,now,fictional=True)
        if not p:return hold
        with db.transaction():
            if db.execute("SELECT current_user AS role").fetchone()["role"]!="bfit_account_enroller":return hold
            # Use the exact independently verified subject/session, never a
            # browser-supplied account ID. The proof locks the session row.
            if db.execute("SELECT bfit_account.fixture_session_fence(%s::uuid,%s::uuid) AS eligible",(p["sub"],p["session_id"])).fetchone()["eligible"] is not True:return hold
            db.execute("SELECT set_config('bfit.enrollment_subject',%s,true)",(p["sub"],))
            db.execute("INSERT INTO bfit_account.identity(auth_subject) VALUES (%s) ON CONFLICT (auth_subject) DO NOTHING",(p["sub"],))
            row=db.execute("SELECT account_id,lifecycle,revision FROM bfit_account.identity WHERE auth_subject=%s",(p["sub"],)).fetchone()
            db.execute("SELECT set_config('bfit.enrollment_subject','',true)")
            if not row or row["lifecycle"]!="active":return hold
            return {"status":"fictional-account-ready","accountId":str(row["account_id"]),"revision":row["revision"],"uploadAuthorized":False,"productionEnabled":False}
    except Exception:return hold
