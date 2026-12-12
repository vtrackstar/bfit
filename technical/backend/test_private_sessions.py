import unittest
from fastapi.testclient import TestClient
from .private_http import create_private_app,COOKIE,ORIGIN
from .private_sessions import FixtureSessions,ISSUER,AUDIENCE
class FixtureSessionTests(unittest.TestCase):
    def setUp(self):
        self.now=1000000;self.owner="fixture-owner";self.tenant="fixture-tenant";self.handle="a"*64
        self.account=dict(tenant=self.tenant,actor=self.owner,role="client",enabled=True,epoch=1)
        self.proof=dict(issuer=ISSUER,audience=AUDIENCE,subject=self.owner,tenant=self.tenant,proofId="fixture-proof-a",verified=True,verifiedAt=self.now,expires=self.now+600000,epoch=1)
        self.registry=FixtureSessions(proof_resolver=lambda k:self.proof if k==self.handle else None,account_resolver=lambda *_:self.account,clock=lambda:self.now,fictional=True)
    def issue(self):return self.registry.issue(self.handle)
    def test_issuance_and_cookie(self):
        issued=self.issue();self.assertEqual(self.registry.resolve(issued["token"])["actor"],self.owner)
        self.assertNotIn(issued["token"],self.registry._sessions)
        self.assertIsNone(self.registry.resolve("b"*64))
        self.assertRaises(ValueError,self.issue)
        r=self.registry.cookie_response(issued);cookie=r.headers["set-cookie"]
        for part in ("Secure","HttpOnly","SameSite=strict","Path=/"):self.assertIn(part,cookie)
        self.assertNotIn("Domain=",cookie);self.assertNotIn(issued["token"],r.body.decode())
        self.assertEqual(r.headers["cache-control"],"no-store, private")
    def test_proof_and_account_restrictions(self):
        for patch in (dict(verified=False),dict(issuer="fixture-other"),dict(audience="fixture-other"),dict(subject="fixture-other"),dict(epoch=2),dict(verifiedAt=self.now+1),dict(verifiedAt=self.now-300001),dict(expires=self.now),dict(role="coach")):
            original=self.proof.copy();self.proof.update(patch)
            self.assertRaises(ValueError,self.issue);self.proof=original
        self.account["enabled"]=False;self.assertRaises(ValueError,self.issue)
    def test_rotation_and_revoke(self):
        first=self.issue();self.proof["proofId"]="fixture-proof-b";self.now+=1000;self.proof["verifiedAt"]=self.now
        second=self.registry.issue(self.handle,replace=first["token"])
        self.assertNotEqual(first["token"],second["token"]);self.assertIsNone(self.registry.resolve(first["token"]))
        self.assertFalse(self.registry.revoke(second["token"],first["csrf"]))
        self.assertIsNotNone(self.registry.resolve(second["token"]))
        self.assertTrue(self.registry.revoke(second["token"],second["csrf"]));self.assertIsNone(self.registry.resolve(second["token"]))
        self.assertRaises(ValueError,self.issue)
    def test_live_epoch_and_expiry(self):
        first=self.issue();self.account["epoch"]=2;self.assertIsNone(self.registry.resolve(first["token"]))
        self.proof.update(proofId="fixture-proof-b",epoch=2);second=self.issue()
        self.now+=300001;self.assertIsNone(self.registry.resolve(second["token"]))
    def test_revoke_through_http(self):
        issued=self.issue();o=dict(id="fixture-log",tenant=self.tenant,owner=self.owner,revision="fixture-rev",kind="own-log",publicOrigin=False,privateCache=False,projection=dict(recordCount=1,revision="fixture-rev"))
        e=dict(actor=self.owner,tenant=self.tenant,owner=self.owner,object=o["id"],revision=o["revision"],verified=True,fresh=True)
        app=create_private_app(session=self.registry.resolve,resource=lambda _:o,evidence=lambda *_:e,clock=lambda:self.now,fictional=True,revoke_session=self.registry.revoke)
        headers={"Cookie":COOKIE+"="+issued["token"]}
        with TestClient(app,base_url=ORIGIN) as c:
            path="/v1/private/own-log/fixture-log"
            self.assertEqual(c.get(path,headers=headers).status_code,200)
            self.assertEqual(c.post("/v1/private/logout",headers=headers).status_code,401)
            self.assertEqual(c.post("/v1/private/logout",headers=headers|{"Origin":ORIGIN,"X-BFit-CSRF":"c"*64}).status_code,401)
            self.assertEqual(c.get(path,headers=headers).status_code,200)
            r=c.post("/v1/private/logout",headers=headers|{"Origin":ORIGIN,"X-BFit-CSRF":issued["csrf"]})
            self.assertEqual(r.status_code,200);self.assertIn("Max-Age=0",r.headers["set-cookie"])
            self.assertEqual(c.get(path,headers=headers).status_code,401)
            self.assertEqual(c.post("/v1/private/logout",headers=headers|{"Origin":ORIGIN,"X-BFit-CSRF":issued["csrf"]}).status_code,401)
    def test_restart_does_not_restore_session(self):
        issued=self.issue()
        other=FixtureSessions(proof_resolver=lambda _:None,account_resolver=lambda *_:self.account,clock=lambda:self.now,fictional=True)
        self.assertIsNone(other.resolve(issued["token"]))
if __name__=="__main__":unittest.main()
