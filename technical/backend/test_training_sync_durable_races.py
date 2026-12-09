"""Real local PostgreSQL durable-store race qualification, fictional records only.
Use existing receipt/control/manifest transaction path. No new tables, provider or API.
Four-family transport remains bounded; this is not all-nine sync admission.
"""
import os,unittest,copy,time
from concurrent.futures import ThreadPoolExecutor
from threading import Event,Lock,Barrier
from uuid import uuid4
from .store import connect,migrate
from .contracts import Hold
from .training_sync_receipt import operate
from .training_sync_snapshot import commit_reviewed,read_snapshot
from .training_sync_control import control,export_training_history

KEY="bfit-first-pushup-v1"
FIRST=[[KEY,'{"history":[1]}']]
SECOND=[[KEY,'{"history":[1,2]}']]
@unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN"),"isolated PostgreSQL required")
class DurableRaces(unittest.TestCase):
    def setUp(self):
        self.tenant="fixture-race-"+uuid4().hex
        self.owner="fixture-owner";self.intent="fixture-intent"
        self.identity=dict(tenant=self.tenant,actor=self.owner,role="client",verified=True,fresh=True,online=True)
        with connect() as db:migrate(db)
    def receipt(self,operation="reserve",intent=None,owner=None):
        owner=owner or self.owner
        return operate(self.tenant,owner,dict(self.identity,actor=owner),dict(subject=owner,intent=intent or self.intent,baseDigest="a"*64,localDigest="b"*64,remoteDigest="c"*64),operation,fictional=True)
    def review(self,b,prior,payload):
        ok=(prior==[] and payload==FIRST) or (prior==FIRST and payload==SECOND)
        return dict(binding=b,verified=ok,observedHistoryPreserved=ok)
    def save(self,*,intent=None,expected=0,payload=None,review=None,guard=None):
        return commit_reviewed(self.tenant,self.owner,self.identity,intent=intent or self.intent,expected=expected,rows=copy.deepcopy(FIRST if payload is None else payload),review=review or self.review,session_guard=guard,fictional=True)
    def read(self):
        return read_snapshot(self.tenant,self.owner,self.identity,fictional=True)
    def counts(self):
        with connect() as db:
            return tuple(db.execute("SELECT count(*) n FROM bfit_synthetic."+table+" WHERE tenant=%s AND owner_id=%s",(self.tenant,self.owner)).fetchone()["n"] for table in ("app_training_sync_manifest","app_training_sync_blob","app_training_sync_manifest_row"))
    def race(self,mutation,*,guard=None):
        self.receipt();started=Event();resume=Event()
        def review(b,prior,payload):
            started.set()
            if not resume.wait(8):raise Hold("fixture review timed out")
            return self.review(b,prior,payload)
        with ThreadPoolExecutor(max_workers=2) as pool:
            pending=pool.submit(self.save,review=review,guard=guard)
            try:
                self.assertTrue(started.wait(5))
                # Independent DB connection must finish while expensive review is paused.
                change=pool.submit(mutation)
                change.result(timeout=5)
            finally:resume.set()
            with self.assertRaises(Hold):pending.result(timeout=5)
        self.assertEqual(self.counts(),(0,0,0))
    def test_pause_during_review_wins_even_after_resume(self):
        def pause_resume():
            p=control(self.tenant,self.owner,self.identity,"pause",fictional=True)
            self.assertEqual(p["state"],"paused")
            q=control(self.tenant,self.owner,self.identity,"resume",expected=p["revision"],fictional=True)
            self.assertEqual(q["state"],"not-paused")
        self.race(pause_resume)
        self.assertEqual(self.receipt("readback")["status"],"already-abandoned")
        self.assertEqual(self.read()["status"],"no_snapshot")
    def test_session_revocation_during_review(self):
        revoked=Event()
        def guard(db):
            if revoked.is_set():raise Hold("fictional session revoked")
        self.race(revoked.set,guard=guard)
        self.assertEqual(self.receipt("readback")["status"],"open-unconfirmed")
        # A fresh independently authorized session can decide what to do with the open receipt.
        self.assertEqual(self.receipt("abandon")["status"],"abandoned")
        self.assertEqual(self.read()["status"],"no_snapshot")
    def test_last_guard_failure_rolls_back_every_write(self):
        self.receipt();calls=0
        def guard(db):
            nonlocal calls
            calls+=1
            if calls==3:raise Hold("fictional session expired after manifest write")
        with self.assertRaises(Hold):self.save(guard=guard)
        self.assertEqual(calls,3)
        self.assertEqual(self.counts(),(0,0,0))
        self.assertEqual(self.receipt("readback")["status"],"open-unconfirmed")
        self.assertEqual(self.save()["status"],"fictional_snapshot_committed")
        self.assertEqual(self.counts(),(1,1,1))
        self.assertEqual(self.read()["payload"],FIRST)
    def test_eight_parallel_retries_and_exact_history(self):
        start=time.perf_counter();self.receipt()
        barrier=Barrier(8)
        def worker(i):
            barrier.wait(timeout=8)
            return self.save()
        with ThreadPoolExecutor(max_workers=8) as pool:out=list(pool.map(worker,range(8)))
        self.assertEqual(sum(x["status"]=="fictional_snapshot_committed" for x in out),1)
        self.assertEqual(sum(x["status"]=="replay_noop" for x in out),7)
        self.assertEqual(self.counts(),(1,1,1))
        self.assertEqual(self.read()["payload"],FIRST)
        other="fixture-intent-two";self.receipt(intent=other)
        self.assertEqual(self.save(intent=other,expected=1,payload=SECOND)["revision"],2)
        self.assertEqual(self.save()["status"],"replay_noop")
        self.assertEqual(self.read()["payload"],SECOND)
        self.assertEqual(self.counts(),(2,2,2))
        exported=export_training_history(self.tenant,self.owner,self.identity,fictional=True)
        self.assertEqual([x["payload"] for x in exported["revisions"]],[FIRST,SECOND])
        self.assertEqual(read_snapshot(self.tenant,"fixture-foreign",dict(self.identity,actor="fixture-foreign"),fictional=True)["status"],"no_snapshot")
        self.assertEqual(self.receipt("readback",owner="fixture-foreign")["status"],"receipt-unknown")
        print("BFIT_DURABLE_RACE",dict(workers=8,commits=1,replays=7,elapsed_ms=round((time.perf_counter()-start)*1000,2),scope="local fictional four-family transport, one actual row"))
    def test_reservation_collision(self):
        barrier=Barrier(2)
        def attempt(intent):
            barrier.wait(timeout=5)
            try:return self.receipt(intent=intent)["status"]
            except Hold:return "held"
        with ThreadPoolExecutor(max_workers=2) as pool:out=list(pool.map(attempt,["fixture-intent-a","fixture-intent-b"]))
        self.assertEqual(sorted(out),["held","reserved"])
        self.assertEqual(self.counts(),(0,0,0))
if __name__=="__main__":unittest.main()
