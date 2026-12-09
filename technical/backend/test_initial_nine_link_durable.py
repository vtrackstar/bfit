import copy,os,unittest,time
from concurrent.futures import ThreadPoolExecutor
from threading import Event,Barrier
from uuid import uuid4
from .store import connect,migrate
from .contracts import Hold
from .nine_family_server_preflight import KEYS,snapshot_digest
from .initial_nine_link_durable import initial_commit,receipt_intent,validate_nine
from .training_sync_receipt import operate
from .training_sync_snapshot import commit_reviewed,read_snapshot
from .training_sync_control import control

@unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN"),"isolated local PostgreSQL required")
class InitialDurableTests(unittest.TestCase):
    def setUp(self):
        self.tenant="fixture-nine-"+uuid4().hex;self.owner="fixture-nine-owner"
        self.payload=[[k,'{"fictional":true,"note":"Café 😀"}'] for k in sorted(KEYS)]
        # Include actual supported Mobility array boundary.
        for p in self.payload:
            if p[0]=="bfit-mobility-draft-v1":p[1]='[{"fictional":true}]'
        local=dict(subject=self.owner,revision=39,quarantined=False,rows=self.payload)
        empty=dict(subject=self.owner,revision=0,quarantined=False,rows=[])
        self.b=dict(subject=self.owner,tenant=self.tenant,epoch=1,intent="fixture-initial-a",destinationRevision=0,destinationDigest=snapshot_digest(empty,self.owner),scope="initial-self-training-records",sourceRevision=39,sourceDigest="a"*64,localDigest=snapshot_digest(local,self.owner),recordCount=9,retainedLocal=dict(baseline=1,receipts=27))
        self.identity=dict(tenant=self.tenant,actor=self.owner,role="client",verified=True,fresh=True,online=True)
        self.now=1000
        with connect() as db:migrate(db)
    def guard(self,db):return dict(subject=self.owner,tenant=self.tenant,epoch=1,verified=True,fresh=True,sessionActive=True)
    def proof(self,e,p):
        ok=e["binding"]==self.b and p==self.payload
        return dict(envelope=e,nativeValid=ok,observedHistoryPreserved=ok,sourceReviewed=ok,safetyClear=ok,attemptAbsent=ok)
    def save(self,**overrides):
        q=dict(binding=self.b,payload=self.payload,trusted_review=self.proof,session_guard=self.guard,control_revision=0,issued_at=1000,expires_at=6000,clock=lambda:self.now,fictional=True)
        q.update(overrides);return initial_commit(**q)
    def counts(self):
        with connect() as db:
            return tuple(db.execute("SELECT count(*) n FROM bfit_synthetic."+t+" WHERE tenant=%s AND owner_id=%s",(self.tenant,self.owner)).fetchone()["n"] for t in ("app_training_sync_receipt","app_training_sync_manifest","app_training_sync_blob","app_training_sync_manifest_row"))
    def test_parallel_exact_commit_and_scope_isolation(self):
        start=time.perf_counter();barrier=Barrier(4)
        def work(_):barrier.wait(timeout=5);return self.save()["status"]
        with ThreadPoolExecutor(max_workers=4) as pool:out=list(pool.map(work,range(4)))
        self.assertEqual(out.count("fictional-initial-nine-committed"),1);self.assertEqual(out.count("fictional-initial-replay-noop"),3)
        self.assertEqual(self.counts(),(1,1,2,9))
        self.assertFalse(self.save()["uploadAuthorized"])
        changed=copy.deepcopy(self.b);changed["sourceDigest"]="b"*64
        with self.assertRaises(Hold):self.save(binding=changed)
        changed["intent"]="fixture-another"
        with self.assertRaises(Hold):self.save(binding=changed)
        old=dict(subject=self.owner,intent=receipt_intent(self.b),baseDigest="a"*64,localDigest="b"*64,remoteDigest="c"*64)
        with self.assertRaises(Hold):operate(self.tenant,self.owner,self.identity,old,"reserve",fictional=True)
        with self.assertRaises(Hold):commit_reviewed(self.tenant,self.owner,self.identity,intent=old["intent"],expected=0,rows=[["bfit-first-pushup-v1","{}"]],review=lambda *_:None,fictional=True)
        with self.assertRaises(Hold):read_snapshot(self.tenant,self.owner,self.identity,fictional=True)
        self.assertEqual(self.counts(),(1,1,2,9))
        print("BFIT_INITIAL_NINE_DURABLE",dict(workers=4,commits=1,replays=3,rows=9,elapsed_ms=round((time.perf_counter()-start)*1000,2),scope="fictional local durable store only"))
    def test_final_guard_failure_and_retry(self):
        calls=0
        def guard(db):
            nonlocal calls
            calls+=1
            return dict(self.guard(db),sessionActive=calls<3)
        with self.assertRaises(Hold):self.save(session_guard=guard)
        self.assertEqual(calls,3);self.assertEqual(self.counts(),(0,0,0,0))
        self.assertEqual(self.save()["status"],"fictional-initial-nine-committed")
    def test_pause_resume_during_native_review(self):
        start=Event();resume=Event()
        def proof(e,p):
            start.set()
            if not resume.wait(8):raise Hold("review timeout")
            return self.proof(e,p)
        with ThreadPoolExecutor(max_workers=2) as pool:
            pending=pool.submit(self.save,trusted_review=proof)
            try:
                self.assertTrue(start.wait(5))
                paused=control(self.tenant,self.owner,self.identity,"pause",fictional=True)
                control(self.tenant,self.owner,self.identity,"resume",expected=paused["revision"],fictional=True)
            finally:resume.set()
            with self.assertRaises(Hold):pending.result(timeout=5)
        self.assertEqual(self.counts(),(0,0,0,0))
    def test_foreign_stale_invalid_or_expired(self):
        bad=copy.deepcopy(self.b);bad["localDigest"]="0"*64
        with self.assertRaises(Hold):self.save(binding=bad)
        with self.assertRaises(Hold):self.save(payload=self.payload[:-1])
        with self.assertRaises(Hold):self.save(trusted_review=lambda *_:None)
        with self.assertRaises(Hold):self.save(session_guard=lambda d:dict(self.guard(d),subject="fixture-other"))
        self.now=6001
        with self.assertRaises(Hold):self.save()
        self.now=1000
        with self.assertRaises(Hold):self.save(fictional=False)
        self.assertEqual(self.counts(),(0,0,0,0))
    def test_partial_inventory_and_owner_export(self):
        from .initial_nine_link_export import export_initial
        from .training_sync_control import export_training_history
        # Every nonempty subset is accepted structurally; actual durable paths
        # below test one, two, five and nine records under independent owners.
        from itertools import combinations
        for n in range(1,10):
            for subset in combinations(self.payload,n):self.assertEqual(len(validate_nine(list(subset))),n)
        with self.assertRaises(Hold):validate_nine([])
        for n in (1,2,5,9):
            with self.subTest(records=n):
                self.owner="fixture-partial-"+str(n)
                selected=[["bfit-first-pushup-v1",'{"fictional":true}']] if n==1 else copy.deepcopy(self.payload[:n])
                self.b.update(subject=self.owner,recordCount=n,destinationDigest=snapshot_digest(dict(subject=self.owner,revision=0,quarantined=False,rows=[]),self.owner),localDigest=snapshot_digest(dict(subject=self.owner,revision=39,quarantined=False,rows=selected),self.owner))
                self.identity["actor"]=self.owner
                self.assertEqual(export_initial(self.tenant,self.owner,session_guard=self.guard,fictional=True)["status"],"no_snapshot")
                def proof(e,p):return dict(envelope=e,nativeValid=p==selected,observedHistoryPreserved=True,sourceReviewed=True,safetyClear=True,attemptAbsent=True)
                self.assertEqual(self.save(payload=selected,trusted_review=proof)["status"],"fictional-initial-nine-committed")
                self.assertEqual(self.save(payload=selected,trusted_review=proof)["status"],"fictional-initial-replay-noop")
                before=self.counts()
                result=export_initial(self.tenant,self.owner,session_guard=self.guard,fictional=True)
                self.assertEqual(result["record"]["payload"],selected)
                self.assertFalse(result["completeAccountExport"]);self.assertFalse(result["restoreAuthorized"])
                self.assertEqual(export_initial(self.tenant,self.owner,session_guard=self.guard,fictional=True),result)
                with self.assertRaises(Hold):read_snapshot(self.tenant,self.owner,self.identity,fictional=True)
                with self.assertRaises(Hold):export_training_history(self.tenant,self.owner,self.identity,fictional=True)
                with self.assertRaises(Hold):export_initial(self.tenant,self.owner,session_guard=lambda d:dict(self.guard(d),subject="fixture-foreign"),fictional=True)
                calls=0
                def revoked(d):
                    nonlocal calls
                    calls+=1
                    return dict(self.guard(d),sessionActive=calls<2)
                with self.assertRaises(Hold):export_initial(self.tenant,self.owner,session_guard=revoked,fictional=True)
                self.assertEqual(self.counts(),before)
                control(self.tenant,self.owner,self.identity,"pause",fictional=True)
                self.assertEqual(export_initial(self.tenant,self.owner,session_guard=self.guard,fictional=True),result)
                self.assertEqual(self.counts(),before)
    def test_old_destination_and_pending_receipt(self):
        old=dict(subject=self.owner,intent="fixture-old",baseDigest="a"*64,localDigest="b"*64,remoteDigest="c"*64)
        operate(self.tenant,self.owner,self.identity,old,"reserve",fictional=True)
        with self.assertRaises(Hold):self.save()
        commit_reviewed(self.tenant,self.owner,self.identity,intent=old["intent"],expected=0,rows=[["bfit-first-pushup-v1","{}"]],review=lambda b,*_:dict(binding=b,verified=True,observedHistoryPreserved=True),fictional=True)
        with self.assertRaises(Hold):self.save()
        self.assertEqual(self.counts(),(1,1,1,1))
if __name__=="__main__":unittest.main()
