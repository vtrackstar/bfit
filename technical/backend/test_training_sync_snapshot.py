import os,unittest
from concurrent.futures import ThreadPoolExecutor
from .store import connect,migrate
from .contracts import Hold
from .training_sync_receipt import operate
from .training_sync_snapshot import commit_reviewed,read_snapshot
@unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN"),"isolated PostgreSQL required")
class SyncSnapshotTests(unittest.TestCase):
    def test_atomic_commit_and_recovery(self):
        with connect() as db:migrate(db)
        tenant="fixture-snapshot-tenant";owner="fixture-snapshot-owner"
        identity=dict(tenant=tenant,actor=owner,role="client",verified=True,fresh=True,online=True)
        key="bfit-first-pushup-v1";rows=[[key,'{"history":[1]}']]
        def reserve(intent):return operate(tenant,owner,identity,dict(subject=owner,intent=intent,baseDigest="a"*64,localDigest="b"*64,remoteDigest="c"*64),"reserve",fictional=True)
        def review(binding,prior,next):return dict(binding=binding,verified=True,observedHistoryPreserved=True)
        def save(intent,expected,payload=rows,validator=review):return commit_reviewed(tenant,owner,identity,intent=intent,expected=expected,rows=payload,review=validator,fictional=True)
        a="fixture-snapshot-a";b="fixture-snapshot-b"
        with self.assertRaises(Hold):save(a,0)
        reserve(a)
        with self.assertRaises(Hold):save(a,0,validator=lambda *_:None)
        with ThreadPoolExecutor(max_workers=2) as pool:out=list(pool.map(lambda _:save(a,0),range(2)))
        self.assertEqual(sorted(x["status"] for x in out),["fictional_snapshot_committed","replay_noop"])
        self.assertEqual(read_snapshot(tenant,owner,identity,fictional=True)["payload"],rows)
        reserve(b)
        with self.assertRaises(Hold):save(b,0)
        self.assertEqual(save(b,1,[[key,'{"history":[1,2]}']])["revision"],2)
        self.assertEqual(save(a,0)["status"],"replay_noop")
        with self.assertRaises(Hold):save(a,0,[[key,'{"history":[3]}']])
        other=dict(identity,actor="fixture-other")
        self.assertEqual(read_snapshot(tenant,"fixture-other",other,fictional=True)["status"],"no_snapshot")
        with connect() as db:self.assertFalse(db.execute("SELECT has_table_privilege('bfit_fixture_reader','bfit_synthetic.app_training_sync_snapshot','SELECT') allowed").fetchone()["allowed"])

    def test_review_does_not_hold_lock_and_abandon_wins(self):
        from threading import Event
        with connect() as db:migrate(db)
        tenant="fixture-review-race-tenant";owner="fixture-review-race-owner";intent="fixture-review-race-intent"
        identity=dict(tenant=tenant,actor=owner,role="client",verified=True,fresh=True,online=True)
        binding=dict(subject=owner,intent=intent,baseDigest="a"*64,localDigest="b"*64,remoteDigest="c"*64)
        def op(action):return operate(tenant,owner,identity,binding,action,fictional=True)
        op("reserve")
        started=Event();resume=Event()
        def review(b,prior,candidate):
            started.set()
            if not resume.wait(10):raise RuntimeError("review timeout")
            return dict(binding=b,verified=True,observedHistoryPreserved=True)
        def save():
            return commit_reviewed(tenant,owner,identity,intent=intent,expected=0,rows=[["bfit-first-pushup-v1",'{"history":[1]}']],review=review,fictional=True)
        with ThreadPoolExecutor(max_workers=2) as pool:
            pending=pool.submit(save)
            try:
                self.assertTrue(started.wait(5))
                abandoned=pool.submit(op,"abandon")
                self.assertEqual(abandoned.result(timeout=5)["status"],"abandoned")
            finally:resume.set()
            with self.assertRaises(Hold):pending.result(timeout=5)
        self.assertEqual(read_snapshot(tenant,owner,identity,fictional=True)["status"],"no_snapshot")
