"""Read-only session-row verification rehearsal; not a live provider adapter.
Do not grant access to provider-managed auth tables or call this using an admin service token.
Requires a trusted verifier and separate reviewed restricted database role for real use.
"""
from pathlib import Path
from .provider_identity_candidate import verify_provider_proof, canonical_uuid
QUERY=(Path(__file__).resolve().parents[1]/"provider-sandbox"/"candidates"/"session_eligibility.sql").read_text()

def review_session_row(db,token,config,verify,now,*,fictional=False):
    if fictional is not True:return None
    try:
        if db.info.dbname!="bfit_synthetic" or db.info.host not in ("127.0.0.1","::1"):return None
        p=verify_provider_proof(token,config,verify,now,fictional=True)
        if not p or not canonical_uuid(p["sub"]) or not canonical_uuid(p["session_id"]):return None
        row=db.execute(QUERY,dict(subject=p["sub"],session_id=p["session_id"])).fetchone()
        if not row or row["eligible"] is not True:return None
        return {"subject":p["sub"],"sessionId":p["session_id"],"issuer":p["iss"],"rowEligible":True,"productionEnabled":False,"uploadAuthorized":False}
    except Exception:return None
