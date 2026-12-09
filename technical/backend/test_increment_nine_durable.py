import copy,json,os,unittest
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from uuid import uuid4
from .store import connect,migrate
from .contracts import Hold
from .initial_nine_link_durable import initial_commit
from .initial_nine_link_export import export_initial
from .nine_family_server_preflight import snapshot_digest,candidate_digest
from .training_sync_snapshot import materialize
from .increment_nine_durable import commit_increment,KEY
from .initial_nine_link_durable import validate_nine

@unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN"),"isolated PostgreSQL required")
class IncrementTests(unittest.TestCase):
    def setUp(self):
        self.tenant="fixture-inc-"+uuid4().hex;self.owner="fixture-owner";self.epoch=2
        self.prior=[[KEY,'{"app":{"revision":5,"history":{"logs":[{"id":1}],"external":[{"id":"a"}]}}}'],["bfit-first-pushup-v1","{}"]]
        self.prior.sort();self.next=copy.deepcopy(self.prior)
        for row in self.next:
            if row[0]==KEY:
                x=json.loads(row[1]);x["app"]["history"]["external"].append({"id":"b"});x["app"]["revision"]+=1;row[1]=json.dumps(x,separators=(",",":"))
        self.now=1000
        with connect() as db:migrate(db)
        def sd(p,rev):return snapshot_digest(dict(subject=self.owner,revision=rev,quarantined=False,rows=p),self.owner)
        self.initial=dict(subject=self.owner,tenant=self.tenant,epoch=2,intent="fixture-initial",destinationRevision=0,destinationDigest=sd([],0),scope="initial-self-training-records",sourceRevision=4,sourceDigest="a"*64,localDigest=sd(self.prior,4),recordCount=2,retainedLocal=dict(baseline=1,receipts=1))
        initial_commit(self.initial,self.prior,trusted_review=lambda e,p:self.proof(e,p,p),session_guard=self.guard,control_revision=0,issued_at=1000,expires_at=6000,clock=lambda:self.now,fictional=True)
        self.b=dict(subject=self.owner,scope="restored-conditioning-outside-append-v1",baseRevision=1,remoteRevision=1,sourceRevision=4,sourceDigest="b"*64,baseDigest=sd(self.prior,1),localDigest=sd(self.next,2),candidateDigest=candidate_digest(self.owner,self.next),activationDigest="c"*64,recordCount=2)
    def guard(self,db):return dict(subject=self.owner,tenant=self.tenant,epoch=2,verified=True,fresh=True,sessionActive=True)
    def proof(self,e,*p):return dict(envelope=e,nativeValid=True,observedHistoryPreserved=True,sourceReviewed=True,safetyClear=True,attemptAbsent=True)
    def save(self,**kw):
        args=dict(binding=self.b,payload=self.next,tenant=self.tenant,epoch=2,intent="fixture-increment",control_revision=0,issued_at=1000,expires_at=6000,clock=lambda:self.now,session_guard=self.guard,trusted_review=self.proof,explicit=True,fictional=True);args.update(kw);return commit_increment(**args)
    def history(self):
        with connect() as db:
            m=db.execute("SELECT revision,digest FROM bfit_synthetic.app_training_sync_manifest WHERE tenant=%s AND owner_id=%s ORDER BY revision",(self.tenant,self.owner)).fetchall()
            return [materialize(db,self.tenant,self.owner,x,validator=validate_nine)["payload"] for x in m]
    def test_concurrent_increment_and_exact_history(self):
        gate=Barrier(4)
        def attempt(_):gate.wait(timeout=5);return self.save()["status"]
        with ThreadPoolExecutor(max_workers=4) as pool:out=list(pool.map(attempt,range(4)))
        self.assertEqual(out.count("fictional-increment-committed"),1);self.assertEqual(out.count("fictional-increment-replay-noop"),3)
        self.assertEqual(self.history(),[self.prior,self.next])
        with self.assertRaises(Hold):self.save(intent="fixture-different")
        with self.assertRaises(Hold):export_initial(self.tenant,self.owner,session_guard=self.guard,fictional=True)
        self.assertEqual(self.history(),[self.prior,self.next])
    def test_scoped_revision_export(self):
        from .nine_history_export import export_nine_history
        from .training_sync_control import control
        def read(**kw):
            args=dict(tenant=self.tenant,owner=self.owner,session_guard=self.guard,fictional=True);args.update(kw);return export_nine_history(**args)
        first=read();self.assertEqual(first["latestRevision"],1);self.assertEqual(first["record"]["payload"],self.prior)
        with self.assertRaises(Hold):read(revision=2)
        self.save()
        latest=read();older=read(revision=1)
        self.assertEqual(latest["latestRevision"],2);self.assertEqual(latest["record"]["payload"],self.next)
        self.assertEqual(older["record"]["payload"],self.prior);self.assertEqual(latest["inventory"],older["inventory"])
        self.assertFalse(latest["completeAccountExport"]);self.assertFalse(latest["restoreAuthorized"])
        self.assertEqual(read(revision=2),latest)
        with self.assertRaises(Hold):read(revision=True)
        with self.assertRaises(Hold):read(revision=3)
        with self.assertRaises(Hold):read(session_guard=lambda d:dict(self.guard(d),subject="fixture-foreign"))
        calls=0
        def revoked(db):
            nonlocal calls
            calls+=1
            return dict(self.guard(db),sessionActive=calls<2)
        with self.assertRaises(Hold):read(session_guard=revoked)
        identity=dict(tenant=self.tenant,actor=self.owner,role="client",verified=True,fresh=True,online=True)
        control(self.tenant,self.owner,identity,"pause",fictional=True)
        self.assertEqual(read(),latest);self.assertEqual(self.history(),[self.prior,self.next])
    def test_native_revision_guard(self):
        from .increment_nine_durable import continuity
        for rev in (5,7,4,True,"6",None):
            p=copy.deepcopy(self.next)
            for row in p:
                if row[0]==KEY:
                    v=json.loads(row[1]);v["app"]["revision"]=rev;row[1]=json.dumps(v,separators=(",",":"))
            with self.assertRaises(Hold):continuity(self.prior,p)
        continuity(self.prior,self.next)
        self.assertEqual(self.history(),[self.prior])
    def test_guard_rollback(self):
        calls=0
        def guard(db):
            nonlocal calls
            calls+=1
            return dict(self.guard(db),sessionActive=calls<3)
        with self.assertRaises(Hold):self.save(session_guard=guard)
        self.assertEqual(self.history(),[self.prior]);self.assertEqual(self.save()["revision"],2)
    def test_invalid_or_unconfirmed(self):
        for overrides in (dict(explicit=False),dict(fictional=False),dict(payload=self.prior),dict(trusted_review=lambda *_:None),dict(session_guard=lambda d:dict(self.guard(d),subject="fixture-foreign"))):
            with self.assertRaises(Hold):self.save(**overrides)
        self.assertEqual(self.history(),[self.prior])
if __name__=="__main__":unittest.main()
