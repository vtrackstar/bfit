import unittest,httpx
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature
from cryptography.hazmat.primitives import hashes
from .provider_gateway_candidate import ProviderGatewayCandidate
from .test_provider_signature_candidate import b64,enc
class ProviderGatewayTests(unittest.TestCase):
    def test_transport_and_revocation_boundaries(self):
        issuer="https://fixture.supabase.co/auth/v1";subject="11111111-1111-4111-8111-111111111111"
        config=dict(issuer=issuer,audience="authenticated",algorithm="ES256",maxAgeSeconds=300,environment="provider-sandbox")
        p=ec.generate_private_key(ec.SECP256R1());n=p.public_key().public_numbers()
        jwks=dict(keys=[dict(kid="fixture",use="sig",alg="ES256",kty="EC",crv="P-256",x=b64(n.x.to_bytes(32,"big")),y=b64(n.y.to_bytes(32,"big")))])
        msg=enc(dict(alg="ES256",kid="fixture"))+"."+enc(dict(iss=issuer,aud="authenticated",sub=subject,iat=900,exp=1200,session_id="22222222-2222-4222-8222-222222222222"))
        r,s=decode_dss_signature(p.sign(msg.encode(),ec.ECDSA(hashes.SHA256())));token=msg+"."+b64(r.to_bytes(32,"big")+s.to_bytes(32,"big"))
        now=[1000];calls=[];mode=["ok"]
        account=dict(subject=subject,epoch=1,enabled=True,role="client",lifecycle="active")
        def handler(request):
            calls.append(request.url.path)
            self.assertEqual(request.url.host,"fixture.supabase.co");self.assertFalse(request.url.query)
            if request.url.path.endswith("/jwks.json"):
                self.assertNotIn("authorization",request.headers)
                if mode[0]=="keys-down":return httpx.Response(503)
                return httpx.Response(200,json=jwks)
            self.assertEqual(request.headers["Authorization"],"Bearer "+token)
            if mode[0]=="redirect":return httpx.Response(302,headers={"location":"https://evil.test"})
            if mode[0]=="revoked":return httpx.Response(401)
            if mode[0]=="wrong-owner":return httpx.Response(200,json=dict(id="other",role="authenticated"))
            if mode[0]=="disabled-during-request":account["enabled"]=False
            return httpx.Response(200,json=dict(id=subject,role="authenticated"))
        g=ProviderGatewayCandidate(config=config,publishable_key="sb_publishable_fixturekey",transport=httpx.MockTransport(handler),clock=lambda:now[0],account_lookup=lambda _:account.copy(),fictional=True)
        try:
            self.assertEqual(g.resolve(token)["subject"],subject)
            self.assertEqual(g.resolve(token)["subject"],subject)
            self.assertEqual(sum(x.endswith("/jwks.json") for x in calls),1)
            for state in ("redirect","revoked","wrong-owner","disabled-during-request"):
                mode[0]=state;self.assertIsNone(g.resolve(token));account["enabled"]=True
            mode[0]="keys-down";now[0]+=61
            self.assertIsNone(g.resolve(token))
            mode[0]="ok";self.assertIsNotNone(g.resolve(token))
            g.invalidate_keys();mode[0]="keys-down";self.assertIsNone(g.resolve(token))
        finally:g.close()
