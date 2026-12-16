import os,unittest
from concurrent.futures import ThreadPoolExecutor
from .store import connect,migrate
from .contracts import Hold
from .training_sync_receipt import operate
@unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN"),"dedicated local PostgreSQL required")
class SyncReceiptTests(unittest.TestCase):
    def test_durable_reservation(self):
        with connect() as db:migrate(db)
        tenant="fixture-sync-tenant";owner="fixture-sync-owner"
        identity=dict(tenant=tenant,actor=owner,role="client",verified=True,fresh=True,online=True)
        binding=dict(subject=owner,intent="fixture-sync-a",baseDigest="a"*64,localDigest="b"*64,remoteDigest="c"*64)
        def op(action,b=binding,i=identity):return operate(tenant,owner,i,b,action,fictional=True)
        self.assertEqual(op("readback")["status"],"receipt-unknown")
        with ThreadPoolExecutor(max_workers=2) as pool:out=list(pool.map(lambda _:op("reserve"),range(2)))
        self.assertEqual(sorted(x["status"] for x in out),["open-unconfirmed","reserved"])
        self.assertTrue(all(not x["applyAuthorized"] and not x["uploadAuthorized"] for x in out))
        with self.assertRaises(Hold):op("reserve",dict(binding,localDigest="d"*64))
        with self.assertRaises(Hold):op("reserve",dict(binding,intent="fixture-sync-b"))
        with self.assertRaises(Hold):op("readback",i=dict(identity,actor="fixture-other"))
        self.assertEqual(op("abandon")["status"],"abandoned")
        self.assertEqual(op("reserve")["status"],"already-abandoned")
        self.assertEqual(op("reserve",dict(binding,intent="fixture-sync-b"))["status"],"reserved")
        with self.assertRaises(Hold):op("commit")
        with connect() as db:
            self.assertFalse(db.execute("SELECT has_table_privilege('bfit_fixture_reader','bfit_synthetic.app_training_sync_receipt','SELECT') allowed").fetchone()["allowed"])
            self.assertEqual(db.execute("SELECT count(*) AS n FROM bfit_synthetic.app_training_sync_receipt WHERE tenant=%s",(tenant,)).fetchone()["n"],2)

    def test_cancel_before_reservation_fences_delayed_delivery(self):
        with connect() as db:migrate(db)
        tenant="fixture-cancel-tenant";owner="fixture-cancel-owner"
        i=dict(tenant=tenant,actor=owner,role="client",verified=True,fresh=True,online=True)
        b=dict(subject=owner,intent="fixture-cancel-intent",baseDigest="a"*64,localDigest="b"*64,remoteDigest="c"*64)
        def op(action):return operate(tenant,owner,i,b,action,fictional=True)
        self.assertEqual(op("readback")["status"],"receipt-unknown")
        self.assertEqual(op("abandon")["status"],"abandoned")
        self.assertEqual(op("reserve")["status"],"already-abandoned")
        self.assertEqual(op("readback")["status"],"already-abandoned")
        self.assertEqual(op("abandon")["status"],"already-abandoned")
        with connect() as db:
            self.assertEqual(db.execute("SELECT count(*) n FROM bfit_synthetic.app_training_sync_receipt WHERE tenant=%s AND state='open'",(tenant,)).fetchone()["n"],0)
