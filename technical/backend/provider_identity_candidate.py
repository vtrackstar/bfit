"""Provider identity boundary rehearsal. No network, real token verification or live login.
Injected verifier must cryptographically authenticate the token against pinned issuer/JWKS.
Never use decoded but unverified JWT claims or caller-supplied account/role as authority.
"""
from uuid import UUID
from urllib.parse import urlsplit
import re

def canonical_uuid(value):
    try:return isinstance(value,str) and str(UUID(value))==value
    except (ValueError,TypeError,AttributeError):return False

def verify_provider_proof(token,config,verify,now,*,fictional=False):
    if fictional is not True or not callable(verify) or type(now) is not int or now<0:return None
    try:
        if not isinstance(config,dict) or set(config)!={"issuer","audience","algorithm","maxAgeSeconds","environment"} or config["environment"]!="provider-sandbox":return None
        u=urlsplit(config["issuer"])
        if u.scheme!="https" or not u.hostname or not u.hostname.endswith(".supabase.co") or u.path!="/auth/v1" or u.username or u.password or u.query or u.fragment or u.port is not None:return None
        if config["audience"]!="authenticated" or config["algorithm"] not in ("ES256","RS256") or type(config["maxAgeSeconds"]) is not int or not 1<=config["maxAgeSeconds"]<=300:return None
        if not isinstance(token,str) or not 20<=len(token)<=8192 or not re.fullmatch(r"[A-Za-z0-9_.-]+",token):return None
        proof=verify(token,issuer=config["issuer"],audience=config["audience"],algorithm=config["algorithm"])
        if not isinstance(proof,dict) or set(proof)!={"verified","iss","aud","sub","iat","exp","session_id","alg"} or proof["verified"] is not True or proof["iss"]!=config["issuer"] or proof["aud"]!=config["audience"] or proof["alg"]!=config["algorithm"] or not canonical_uuid(proof["sub"]) or not canonical_uuid(proof["session_id"]):return None
        if type(proof["iat"]) is not int or type(proof["exp"]) is not int or not 0<=now-proof["iat"]<=config["maxAgeSeconds"] or not now<proof["exp"] or proof["exp"]-proof["iat"]>3600:return None
        return proof
    except Exception:return None

def resolve_provider_identity(token,config,verify,account_lookup,now,*,fictional=False):
    if not callable(account_lookup):return None
    try:
        proof=verify_provider_proof(token,config,verify,now,fictional=fictional)
        if proof is None:return None
        account=account_lookup(proof["sub"])
        if not isinstance(account,dict) or set(account)!={"subject","epoch","enabled","role","lifecycle"} or account["subject"]!=proof["sub"] or account["enabled"] is not True or account["role"]!="client" or account["lifecycle"] not in ("active","paused") or type(account["epoch"]) is not int or account["epoch"]<0:return None
        return dict(subject=proof["sub"],sessionId=proof["session_id"],epoch=account["epoch"],role="client",expires=min(proof["exp"],proof["iat"]+config["maxAgeSeconds"]+1),productionEnabled=False)
    except Exception:return None
