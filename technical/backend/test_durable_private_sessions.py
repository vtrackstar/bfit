import os,secrets,unittest
from concurrent.futures import ThreadPoolExecutor
from .store import connect,migrate
from .private_sessions import ISSUER,AUDIENCE,digest
from .durable_private_sessions import DurableFixtureSessions

@unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN"),"dedicated local PostgreSQL required")
class DurableSessionTests(unittest.TestCase):
    def test_cross_instance_authority(self):
        with connect() as db:migrate(db)
        now=[1700000000000]
        tenant="fixture-durable-session-tenant";owner="fixture-durable-session-owner"
        account=dict(tenant=tenant,actor=owner,role="client",enabled=True,epoch=1)
        handle="a"*64
        proof=dict(issuer=ISSUER,audience=AUDIENCE,subject=owner,tenant=tenant,proofId="fixture-durable-proof-a",verified=True,verifiedAt=now[0],expires=now[0]+300000,epoch=1)
        key=secrets.token_bytes(32)
        def worker(k=key):
            return DurableFixtureSessions(generation_key=k,proof_resolver=lambda h:proof.copy() if h==handle else None,account_resolver=lambda t,a:account.copy() if (t,a)==(tenant,owner) else None,clock=lambda:now[0],fictional=True)
        a,b=worker(),worker()
        with self.assertRaises(ValueError):a.issue(handle)
        generation=a.activate_generation(fictional=True)
        self.assertEqual(b.activate_generation(expected=generation,fictional=True),generation)
        def attempt(w):
            try:return w.issue(handle)
            except ValueError:return None
        with ThreadPoolExecutor(max_workers=2) as pool:
            issued=list(pool.map(attempt,[a,b]))
        self.assertEqual(sum(x is not None for x in issued),1)
        first=next(x for x in issued if x)
        self.assertEqual(a.resolve(first["token"]),b.resolve(first["token"]))
        self.assertEqual(b.resolve(first["token"])["csrf"],first["csrf"])
        self.assertIsNone(worker(secrets.token_bytes(32)).resolve(first["token"]))
        with connect() as db:
            row=db.execute("SELECT * FROM bfit_synthetic.app_session_authority WHERE token_digest=%s",(digest(first["token"]),)).fetchone()
            self.assertIsNotNone(row)
            self.assertNotIn(first["token"],row.values());self.assertNotIn(first["csrf"],row.values())
            self.assertFalse(db.execute("SELECT has_table_privilege('bfit_fixture_reader','bfit_synthetic.app_session_authority','SELECT') allowed").fetchone()["allowed"])
        proof.update(proofId="fixture-durable-proof-b")
        second=b.issue(handle,replace=first["token"])
        self.assertIsNone(a.resolve(first["token"]));self.assertIsNotNone(a.resolve(second["token"]))
        self.assertFalse(a.revoke(second["token"],first["csrf"]))
        self.assertTrue(a.revoke(second["token"],second["csrf"]))
        self.assertIsNone(b.resolve(second["token"]))
        with self.assertRaises(ValueError):worker(secrets.token_bytes(32)).issue(handle)
        proof.update(proofId="fixture-durable-proof-c")
        third=a.issue(handle)
        account["epoch"]=2
        self.assertIsNone(b.resolve(third["token"]))
        proof.update(proofId="fixture-durable-proof-d",epoch=2)
        fourth=b.issue(handle)
        self.assertEqual(a.revoke_account(tenant,owner),1)
        self.assertIsNone(b.resolve(fourth["token"]))
        proof.update(proofId="fixture-durable-proof-e")
        fifth=a.issue(handle)
        c=worker(secrets.token_bytes(32))
        with self.assertRaises(ValueError):c.activate_generation(expected="0"*64,fictional=True)
        rotated=c.activate_generation(expected=generation,fictional=True)
        self.assertNotEqual(rotated,generation)
        self.assertIsNone(a.resolve(fifth["token"]))
        self.assertIsNone(c.resolve(fifth["token"]))
        with self.assertRaises(ValueError):a.revoke_account(tenant,owner)
        with self.assertRaises(ValueError):c.issue(handle) # consumed proof remains fenced
        proof.update(proofId="fixture-durable-proof-f")
        sixth=c.issue(handle)
        self.assertIsNone(a.resolve(sixth["token"]))
        self.assertIsNotNone(c.resolve(sixth["token"]))
        now[0]+=300001
        self.assertIsNone(c.resolve(sixth["token"]))
        self.assertIsNone(attempt(c))
if __name__=="__main__":unittest.main()
