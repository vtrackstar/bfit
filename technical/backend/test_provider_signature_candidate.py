import base64,json,unittest
from cryptography.hazmat.primitives.asymmetric import ec,rsa,padding
from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature
from cryptography.hazmat.primitives import hashes
from .provider_signature_candidate import verifier
from .provider_identity_candidate import resolve_provider_identity
def b64(v):return base64.urlsafe_b64encode(v).decode().rstrip("=")
def enc(v):return b64(json.dumps(v,separators=(",",":")).encode())
class ProviderSignatureTests(unittest.TestCase):
    def test_signed_and_forged_tokens(self):
        issuer="https://fixture.supabase.co/auth/v1";sub="11111111-1111-4111-8111-111111111111"
        claims=dict(iss=issuer,aud="authenticated",sub=sub,iat=900,exp=1100,session_id="22222222-2222-4222-8222-222222222222")
        account=dict(subject=sub,epoch=1,enabled=True,role="client",lifecycle="active")
        for alg in ("ES256","RS256"):
            if alg=="ES256":
                private=ec.generate_private_key(ec.SECP256R1());n=private.public_key().public_numbers()
                j=dict(kid="test",use="sig",alg=alg,kty="EC",crv="P-256",x=b64(n.x.to_bytes(32,"big")),y=b64(n.y.to_bytes(32,"big")))
                def sign(m):
                    r,s=decode_dss_signature(private.sign(m,ec.ECDSA(hashes.SHA256())))
                    return r.to_bytes(32,"big")+s.to_bytes(32,"big")
            else:
                private=rsa.generate_private_key(public_exponent=65537,key_size=2048);n=private.public_key().public_numbers()
                j=dict(kid="test",use="sig",alg=alg,kty="RSA",n=b64(n.n.to_bytes(256,"big")),e=b64(n.e.to_bytes(3,"big")))
                def sign(m):return private.sign(m,padding.PKCS1v15(),hashes.SHA256())
            verify=verifier(dict(keys=[j]),trusted_issuer=issuer,fictional=True)
            config=dict(issuer=issuer,audience="authenticated",algorithm=alg,maxAgeSeconds=300,environment="provider-sandbox")
            def signed(p=claims,h=None):
                m=enc(h or dict(alg=alg,kid="test",typ="JWT"))+"."+enc(p)
                return m+"."+b64(sign(m.encode()))
            def resolve(token):return resolve_provider_identity(token,config,verify,lambda _:account,1000,fictional=True)
            good=signed();self.assertEqual(resolve(good)["subject"],sub)
            h,p,s=good.split(".")
            self.assertIsNone(resolve(h+"."+enc(claims|dict(exp=2000))+"."+s))
            self.assertIsNone(resolve(signed(claims|dict(aud="wrong"))))
            self.assertIsNone(resolve(signed(claims|dict(nbf=2000))))
            self.assertIsNone(resolve(signed(h=dict(alg=alg,kid="unknown"))))
            self.assertIsNone(resolve(signed(h=dict(alg=alg,kid="test",jku="https://evil.test"))))
            self.assertIsNone(resolve(signed(h=dict(alg="none",kid="test"))))
            with self.assertRaises(ValueError):verifier(dict(keys=[j,j]),trusted_issuer=issuer,fictional=True)
