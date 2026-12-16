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

    def test_content_storage_legacy_and_owner_isolation(self):
        from psycopg.types.json import Jsonb
        from .training_sync_snapshot import digest
        with connect() as db:migrate(db)
        tenant="fixture-content-tenant";owner="fixture-content-owner"
        identity=dict(tenant=tenant,actor=owner,role="client",verified=True,fresh=True,online=True)
        key1="bfit-first-pullup-v1";key2="bfit-first-pushup-v1"
        first=[[key1,'{"history":[1]}'],[key2,'{"history":[1]}']]
        second=[[key1,first[0][1]],[key2,'{"history":[1,2]}']]
        def reserve(actor,intent):
            i=dict(identity,actor=actor)
            operate(tenant,actor,i,dict(subject=actor,intent=intent,baseDigest="a"*64,localDigest="b"*64,remoteDigest="c"*64),"reserve",fictional=True)
        def save(actor,intent,rev,rows):
            return commit_reviewed(tenant,actor,dict(identity,actor=actor),intent=intent,expected=rev,rows=rows,review=lambda b,*_:dict(binding=b,verified=True,observedHistoryPreserved=True),fictional=True)
        a,b,c="fixture-content-a","fixture-content-b","fixture-content-c"
        reserve(owner,a)
        with connect() as db,db.transaction():
            db.execute("INSERT INTO bfit_synthetic.app_training_sync_snapshot VALUES (%s,%s,%s,%s,%s,%s)",(tenant,owner,1,a,digest(first),Jsonb(first)))
            db.execute("UPDATE bfit_synthetic.app_training_sync_receipt SET state='committed' WHERE tenant=%s AND intent=%s",(tenant,a))
        self.assertEqual(read_snapshot(tenant,owner,identity,fictional=True)["payload"],first)
        self.assertEqual(save(owner,a,0,first)["status"],"replay_noop")
        reserve(owner,b);self.assertEqual(save(owner,b,1,second)["revision"],2)
        reserve(owner,c);self.assertEqual(save(owner,c,2,second)["revision"],3)
        self.assertEqual(save(owner,b,1,second)["status"],"replay_noop")
        from .training_sync_control import export_training_history
        exported=export_training_history(tenant,owner,identity,fictional=True)
        self.assertEqual([r["payload"] for r in exported["revisions"]],[first,second,second])
        self.assertFalse(exported["completeAccountExport"])
        self.assertEqual(read_snapshot(tenant,owner,identity,fictional=True)["payload"],second)
        other="fixture-content-other";reserve(other,"fixture-content-other-a");save(other,"fixture-content-other-a",0,second)
        with connect() as db:
            self.assertEqual(db.execute("SELECT count(*) n FROM bfit_synthetic.app_training_sync_blob WHERE tenant=%s AND owner_id=%s",(tenant,owner)).fetchone()["n"],2)
            self.assertEqual(db.execute("SELECT count(*) n FROM bfit_synthetic.app_training_sync_blob WHERE tenant=%s AND owner_id=%s",(tenant,other)).fetchone()["n"],2)
            self.assertEqual(db.execute("SELECT count(*) n FROM bfit_synthetic.app_training_sync_manifest_row WHERE tenant=%s AND owner_id=%s",(tenant,owner)).fetchone()["n"],4)
