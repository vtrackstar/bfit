import unittest,httpx
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature
from cryptography.hazmat.primitives import hashes
from .test_provider_signature_candidate import b64,enc
from .provider_hosted_owner_auth_smoke import Smoke,Hold,ISSUER

class OwnerAuthSmokeTests(unittest.TestCase):
    def test_two_owner_and_revocation_contract(self):
        private=ec.generate_private_key(ec.SECP256R1());n=private.public_key().public_numbers()
        jwks=dict(keys=[dict(kid="fixture",use="sig",alg="ES256",kty="EC",crv="P-256",x=b64(n.x.to_bytes(32,"big")),y=b64(n.y.to_bytes(32,"big")))])
        def jwt(a,s):
            message=enc(dict(alg="ES256",kid="fixture"))+"."+enc(dict(iss=ISSUER,aud="authenticated",sub=a,iat=900,exp=1200,session_id=s))
            r,z=decode_dss_signature(private.sign(message.encode(),ec.ECDSA(hashes.SHA256())))
            return message+"."+b64(r.to_bytes(32,"big")+z.to_bytes(32,"big"))
        a="11111111-1111-4111-8111-111111111111";b="22222222-2222-4222-8222-222222222222"
        t=jwt(a,"33333333-3333-4333-8333-333333333333");u=jwt(b,"44444444-4444-4444-8444-444444444444")
        state={"revoked":set(),"bad":False}
        def handle(req):
            self.assertEqual(req.url.host,"plymigufepnnlzgybpuh.supabase.co")
            self.assertEqual(req.headers["apikey"],"sb_publishable_fixturekey")
            if req.url.path.endswith("jwks.json"):return httpx.Response(200,json=jwks)
            if req.url.path.endswith("/token"):
                if req.url.params["grant_type"]=="refresh_token":
                    self.assertIn(t,state["revoked"])
                    return httpx.Response(400,json={"error":"invalid refresh"})
                import json
                body=json.loads(req.content)
                return httpx.Response(200,json={"access_token":t if body["email"]=="a@example.invalid" else u,"refresh_token":"fixture-refresh"})
            token=req.headers["Authorization"].removeprefix("Bearer ")
            if req.url.path.endswith("/logout"):
                self.assertEqual(req.url.params["scope"],"local")
                state["revoked"].add(token);return httpx.Response(204)
            self.assertTrue(req.url.path.endswith("/user"))
            return httpx.Response(200,json=dict(id=a if token==t else b,role="authenticated",is_anonymous=state["bad"],email_confirmed_at="fixture"))
        with httpx.Client(transport=httpx.MockTransport(handle),follow_redirects=False,trust_env=False) as c:
            with self.assertRaises(Hold):Smoke(c,"sb_secret_fixture")
            s=Smoke(c,"sb_publishable_fixturekey",clock=lambda:1000);s.keys()
            first=s.login("a@example.invalid","fixture");second=s.login("b@example.invalid","fixture")
            state["bad"]=True
            with self.assertRaises(Hold):s.user(t,a)
            state["bad"]=False
            self.assertTrue(s.revoke_test(first,second)["refreshRejected"])
            self.assertTrue(s.cleanup())
            self.assertEqual(state["revoked"],{t,u})
            self.assertFalse(s.sessions)
