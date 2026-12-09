"""Offline provider account enrollment rehearsal; not a remote adapter or HTTP endpoint.
Only a trusted injected verifier and independent current-session check may supply evidence.
The transaction caller must already be using a dedicated synthetic local database.
"""
from .provider_identity_candidate import verify_provider_proof,canonical_uuid
from .store import connect

def enrollment_proof(token,config,verify,current_session,now,*,explicit=False,fictional=False):
    if explicit is not True or fictional is not True or not callable(current_session):return None
    try:
        p=verify_provider_proof(token,config,verify,now,fictional=True)
        if not p:return None
        # Trusted provider lookup must be current and bind the same verified session.
        # The future real adapter must check session revocation and verified permanent user;
        # a decoded token, client-supplied object or cached getClaims result is insufficient.
        s=current_session(token)
        keys={"subject","sessionId","issuer","active","emailVerified","anonymous"}
        if not isinstance(s,dict) or set(s)!=keys or s["subject"]!=p["sub"] or s["sessionId"]!=p["session_id"] or s["issuer"]!=p["iss"] or s["active"] is not True or s["emailVerified"] is not True or s["anonymous"] is not False:return None
        return p["sub"]
    except Exception:return None

def enroll_in_fixture(db,token,config,verify,current_session,now,*,explicit=False,fictional=False):
    # Caller owns a rollback-only transaction on connect()'s isolated fixture DB.
    # No production credential, remote connector, or live provider call.
    deny={"status":"unavailable","uploadAuthorized":False,"productionEnabled":False}
    try:
        subject=enrollment_proof(token,config,verify,current_session,now,explicit=explicit,fictional=fictional)
        if not subject or not canonical_uuid(subject):return deny
        # Refuse arbitrary connection targets, even in the injected test path.
        if db.info.dbname!="bfit_synthetic" or db.info.host not in ("127.0.0.1","::1"):return deny
        with db.transaction():
            role=db.execute("SELECT current_user AS role").fetchone()
            if role["role"]!="bfit_account_enroller":return deny
            db.execute("SELECT set_config('bfit.enrollment_subject',%s,true)",(subject,))
            db.execute("INSERT INTO bfit_account.identity(auth_subject) VALUES (%s) ON CONFLICT (auth_subject) DO NOTHING",(subject,))
            row=db.execute("SELECT account_id,lifecycle,revision FROM bfit_account.identity WHERE auth_subject=%s",(subject,)).fetchone()
            db.execute("SELECT set_config('bfit.enrollment_subject','',true)")
            if not row or row["lifecycle"]!="active":return deny
            return {"status":"fictional-account-ready","accountId":str(row["account_id"]),"revision":row["revision"],"uploadAuthorized":False,"productionEnabled":False}
    except Exception:return deny
