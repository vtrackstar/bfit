import unittest
from .provider_identity_candidate import resolve_provider_identity
class ProviderIdentityCandidateTests(unittest.TestCase):
    def test_fail_closed_boundary(self):
        sub="11111111-1111-4111-8111-111111111111"
        c=dict(issuer="https://fixture.supabase.co/auth/v1",audience="authenticated",algorithm="ES256",maxAgeSeconds=300,environment="provider-sandbox")
        p=dict(verified=True,iss=c["issuer"],aud=c["audience"],sub=sub,iat=900,exp=1100,session_id="22222222-2222-4222-8222-222222222222",alg="ES256")
        a=dict(subject=sub,epoch=1,enabled=True,role="client",lifecycle="active")
        def run(proof=p,account=a,config=c,fictional=True):
            return resolve_provider_identity("fixture.synthetic.proof",config,lambda token,**kw:proof,lambda _:account,1000,fictional=fictional)
        self.assertEqual(run()["subject"],sub)
        self.assertIsNone(run(fictional=False))
        for patch in (dict(verified=False),dict(iss="https://foreign.supabase.co/auth/v1"),dict(aud="other"),dict(alg="none"),dict(iat=699),dict(iat=1001),dict(exp=1000),dict(sub="fixture-other"),dict(session_id=None)):
            self.assertIsNone(run(proof=p|patch))
        for patch in (dict(enabled=False),dict(role="coach"),dict(lifecycle="deletion-review"),dict(subject="other"),dict(epoch=True)):
            self.assertIsNone(run(account=a|patch))
        for patch in (dict(issuer="http://fixture.supabase.co/auth/v1"),dict(issuer="https://fixture.supabase.co.evil.test/auth/v1"),dict(algorithm="HS256"),dict(environment="production"),dict(maxAgeSeconds=301)):
            self.assertIsNone(run(config=c|patch))
        self.assertIsNotNone(run(account=a|dict(lifecycle="paused")))
