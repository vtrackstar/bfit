"""Session projection rehearsal matching inspected Supabase schema.
No live DB connection, grants, endpoint or production write authority.
Only use inside disposable CI; caller supplies trusted transaction and proof.
"""
from datetime import datetime,timezone
from .provider_identity_candidate import canonical_uuid

QUERY="""SELECT s.id::text AS session_id,s.user_id::text AS subject,
 LEAST(COALESCE(s.not_after,to_timestamp(%s)),to_timestamp(%s)) AS expires
 FROM auth.sessions s JOIN auth.users u ON u.id=s.user_id
 WHERE s.id=%s::uuid AND s.user_id=%s::uuid
 AND u.is_anonymous IS FALSE AND u.email_confirmed_at IS NOT NULL
 AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=to_timestamp(%s))
 AND (s.not_after IS NULL OR s.not_after>to_timestamp(%s))
 FOR SHARE OF s,u"""

def project(db,proof,now,*,fictional=False):
    if fictional is not True:return None
    try:
        if type(now) is not int or now<0 or not isinstance(proof,dict):return None
        if set(proof)!={"verified","iss","aud","sub","session_id","iat","exp","alg"}:return None
        if proof["verified"] is not True or proof["iss"]!="https://plymigufepnnlzgybpuh.supabase.co/auth/v1" or proof["aud"]!="authenticated" or proof["alg"]!="ES256":return None
        subject,sid=proof["sub"],proof["session_id"]
        if not canonical_uuid(subject) or not canonical_uuid(sid):return None
        iat,exp=proof["iat"],proof["exp"]
        if type(iat) is not int or type(exp) is not int or not 0<=now-iat<=300 or not now<exp or exp-iat>3600:return None
        row=db.execute(QUERY,(exp,exp,sid,subject,now,now)).fetchone()
        if not row or row["subject"]!=subject or row["session_id"]!=sid:return None
        expiry=row["expires"]
        if not isinstance(expiry,datetime) or expiry.tzinfo is None:return None
        expires=int(expiry.timestamp())
        if not now<expires<=exp:return None
        return dict(subject=subject,sessionId=sid,active=True,checkedAt=now,expires=expires)
    except Exception:return None
