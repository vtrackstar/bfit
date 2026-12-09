"""Read-only hosted signing-key preflight. No login, token, key material output or writes."""
import json
import ssl
import sys
import httpx
from .provider_signature_candidate import _public_key_verifier,unique

ISSUER="https://plymigufepnnlzgybpuh.supabase.co/auth/v1"
URL=ISSUER+"/.well-known/jwks.json"
MAX_BYTES=65536

def inspect(client):
    with client.stream("GET",URL,headers={"Accept":"application/json","Cache-Control":"no-cache"}) as response:
        if response.status_code!=200 or response.url!=httpx.URL(URL) or "application/json" not in response.headers.get("content-type","").lower():
            raise ValueError("key discovery unavailable")
        body=bytearray()
        for chunk in response.iter_bytes():
            body.extend(chunk)
            if len(body)>MAX_BYTES:raise ValueError("key response exceeds limit")
        keys=json.loads(body,object_pairs_hook=unique,parse_constant=lambda _: (_ for _ in ()).throw(ValueError("invalid constant")))
        # Reuse exactly the same public-key parser used in existing signed-JWT
        # regression tests. Do not verify or generate an end-user token here.
        _public_key_verifier(keys,trusted_issuer=ISSUER)
        return dict(audit="hosted-signing-key-preflight",keyCount=len(keys["keys"]),
                    algorithms=sorted({k["alg"] for k in keys["keys"]}),
                    keyParserCompatible=True,tokenVerified=False,currentSessionVerified=False,
                    runtimeRoleQualified=False,hostedWrites=False,releaseAdmission=False)

def main():
    try:
        tls=ssl.create_default_context()
        tls.minimum_version=ssl.TLSVersion.TLSv1_2
        with httpx.Client(verify=tls,follow_redirects=False,trust_env=False,timeout=httpx.Timeout(8.0)) as client:
            result=inspect(client)
        print(json.dumps(result))
        return 0
    except Exception:
        # Never emit response contents, exception details, headers or credentials.
        print(json.dumps(dict(audit="hosted-signing-key-preflight",status="hold",reason="public signing-key discovery or supported-key validation did not succeed",tokenVerified=False,releaseAdmission=False)))
        return 1

if __name__=="__main__":sys.exit(main())
