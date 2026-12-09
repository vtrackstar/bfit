"""Offline cryptographic JWT verification, synthetic issuer-bound public keys only."""
import json,re,base64
from cryptography.hazmat.primitives.asymmetric import ec,rsa,padding
from cryptography.hazmat.primitives.asymmetric.utils import encode_dss_signature
from cryptography.hazmat.primitives import hashes
def decode(v):
    if not isinstance(v,str) or not re.fullmatch(r"[A-Za-z0-9_-]+",v):raise ValueError("Invalid encoding")
    raw=base64.urlsafe_b64decode(v+"="*(-len(v)%4))
    if base64.urlsafe_b64encode(raw).decode().rstrip("=")!=v:raise ValueError("Noncanonical encoding")
    return raw
def unique(pairs):
    result={}
    for k,v in pairs:
        if k in result:raise ValueError("Duplicate JSON field")
        result[k]=v
    return result
def parse(v):
    return json.loads(decode(v),object_pairs_hook=unique,parse_constant=lambda _: (_ for _ in ()).throw(ValueError("Invalid constant")))
def integer(v):return int.from_bytes(decode(v),"big")
def _public_key_verifier(jwks,*,trusted_issuer):
    # Pure cryptographic parser; does not perform network, session or account authorization.
    if not isinstance(jwks,dict) or set(jwks)!={"keys"} or not isinstance(jwks["keys"],list) or not 1<=len(jwks["keys"])<=16:raise ValueError("Reviewed public key set required")
    keys={}
    for j in jwks["keys"]:
        if not isinstance(j,dict) or not isinstance(j.get("kid"),str) or not 1<=len(j["kid"])<=128 or j["kid"] in keys or j.get("use")!="sig" or any(k in j for k in ("d","p","q","dp","dq","qi","oth","k","jku","x5u")):raise ValueError("Invalid signing key")
        if j.get("kty")=="EC" and j.get("alg")=="ES256" and j.get("crv")=="P-256" and len(decode(j["x"]))==len(decode(j["y"]))==32:
            key=ec.EllipticCurvePublicNumbers(integer(j["x"]),integer(j["y"]),ec.SECP256R1()).public_key()
        elif j.get("kty")=="RSA" and j.get("alg")=="RS256" and 256<=len(decode(j["n"]))<=512 and integer(j["e"])==65537:
            key=rsa.RSAPublicNumbers(65537,integer(j["n"])).public_key()
            if not 2048<=key.key_size<=4096:raise ValueError("Invalid RSA size")
        else:raise ValueError("Unsupported key")
        keys[j["kid"]]=(j["alg"],key)
    def verify(token,*,issuer,audience,algorithm):
        try:
            if issuer!=trusted_issuer or not isinstance(token,str) or len(token)>8192:return None
            h,p,s=token.split(".")
            header=parse(h)
            if not isinstance(header,dict) or set(header)-{"alg","kid","typ"} or header.get("typ","JWT")!="JWT" or header.get("alg")!=algorithm:return None
            alg,key=keys[header["kid"]]
            if alg!=algorithm:return None
            sig=decode(s);message=(h+"."+p).encode("ascii")
            if alg=="ES256":
                if len(sig)!=64:return None
                key.verify(encode_dss_signature(int.from_bytes(sig[:32],"big"),int.from_bytes(sig[32:],"big")),message,ec.ECDSA(hashes.SHA256()))
            else:key.verify(sig,message,padding.PKCS1v15(),hashes.SHA256())
            claims=parse(p)
            if not isinstance(claims,dict) or claims.get("iss")!=issuer or claims.get("aud")!=audience:return None
            if "nbf" in claims:return None # unsupported time restriction must fail closed
            return {k:claims[k] for k in ("iss","aud","sub","iat","exp","session_id")}|dict(verified=True,alg=alg)
        except Exception:return None
    return verify


def verifier(jwks,*,trusted_issuer,fictional=False):
    if fictional is not True:raise ValueError("Isolated signature rehearsal only")
    return _public_key_verifier(jwks,trusted_issuer=trusted_issuer)
