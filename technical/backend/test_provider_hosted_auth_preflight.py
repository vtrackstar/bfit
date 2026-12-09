import unittest,httpx
from cryptography.hazmat.primitives.asymmetric import ec
from .test_provider_signature_candidate import b64
from .provider_hosted_auth_preflight import inspect,URL

class HostedAuthPreflightTests(unittest.TestCase):
    def test_exact_public_key_route_and_failure_boundaries(self):
        n=ec.generate_private_key(ec.SECP256R1()).public_key().public_numbers()
        jwks=dict(keys=[dict(kid="fixture",use="sig",alg="ES256",kty="EC",crv="P-256",x=b64(n.x.to_bytes(32,"big")),y=b64(n.y.to_bytes(32,"big")))])
        def run(response):
            def handler(req):
                self.assertEqual(str(req.url),URL)
                self.assertEqual(req.method,"GET")
                self.assertNotIn("authorization",req.headers)
                self.assertNotIn("apikey",req.headers)
                self.assertNotIn("cookie",req.headers)
                return response
            with httpx.Client(transport=httpx.MockTransport(handler),follow_redirects=False,trust_env=False) as client:
                return inspect(client)
        good=run(httpx.Response(200,json=jwks))
        self.assertTrue(good["keyParserCompatible"])
        self.assertFalse(good["tokenVerified"] or good["currentSessionVerified"] or good["releaseAdmission"])
        for response in (httpx.Response(302,headers={"location":"https://example.com"}),httpx.Response(503),httpx.Response(200,json={"keys":[]}),httpx.Response(200,json={"keys":[dict(jwks["keys"][0],alg="HS256")]}),httpx.Response(200,json={"keys":[dict(jwks["keys"][0],d="forbidden")]}),httpx.Response(200,content=b'{"keys":[],"keys":[]}',headers={"content-type":"application/json"}),httpx.Response(200,content=b"x"*65537,headers={"content-type":"application/json"})):
            with self.assertRaises(ValueError):run(response)
