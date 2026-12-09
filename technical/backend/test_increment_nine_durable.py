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
    def test_repeated_increment_chain(self):
        from .nine_history_export import export_nine_history
        from .increment_nine_durable import MAX_REVISIONS
        first_binding=copy.deepcopy(self.b);first_payload=copy.deepcopy(self.next)
        self.save()
        prior=first_payload
        def snapshot(p,rev):return snapshot_digest(dict(subject=self.owner,revision=rev,quarantined=False,rows=p),self.owner)
        def next_update(previous,base_revision):
            p=copy.deepcopy(previous)
            for row in p:
                if row[0]==KEY:
                    v=json.loads(row[1]);v["app"]["history"]["external"].append({"id":"outside-"+str(base_revision)});v["app"]["revision"]+=1;row[1]=json.dumps(v,separators=(",",":"))
            b=dict(first_binding,baseRevision=base_revision,remoteRevision=base_revision,sourceRevision=base_revision+5,baseDigest=snapshot(previous,base_revision),localDigest=snapshot(p,base_revision+1),candidateDigest=candidate_digest(self.owner,p))
            return b,p
        expected=[self.prior,first_payload]
        for base_revision in range(2,12):
            b,p=next_update(prior,base_revision)
            self.assertEqual(self.save(binding=b,payload=p,intent="fixture-increment-"+str(base_revision))["revision"],base_revision+1)
            expected.append(p);prior=p
        self.assertEqual(self.history(),expected)
        self.assertEqual(self.save(binding=first_binding,payload=first_payload)["status"],"fictional-increment-replay-noop")
        with self.assertRaises(Hold):self.save(binding=first_binding,payload=first_payload,intent="fixture-stale")
        with self.assertRaises(Hold):self.save(binding=dict(first_binding,baseRevision=MAX_REVISIONS,remoteRevision=MAX_REVISIONS))
        latest=export_nine_history(self.tenant,self.owner,session_guard=self.guard,fictional=True)
        self.assertEqual(latest["latestRevision"],12);self.assertEqual(latest["record"]["payload"],expected[-1])
        middle=export_nine_history(self.tenant,self.owner,session_guard=self.guard,revision=6,fictional=True)
        self.assertEqual(middle["record"]["payload"],expected[5]);self.assertEqual(middle["inventory"],latest["inventory"])
        with connect() as db:
            count=db.execute("SELECT count(*) n FROM bfit_synthetic.app_training_sync_blob WHERE tenant=%s AND owner_id=%s",(self.tenant,self.owner)).fetchone()["n"]
        self.assertEqual(count,13)
        print("BFIT_BOUNDED_INCREMENT_CHAIN",dict(revisions=12,blobs=count,oldRetryNoop=True,staleIntentDenied=True))
    def test_scoped_review_additions(self):
        from .increment_nine_durable import continuity,SCOPES
        from .nine_history_export import export_nine_history
        import time
        # A separate owner preserves the original test chain and uses the
        # same native store, not a parallel data model.
        self.owner="fixture-review-owner"
        older="bfit-50plus-v1";glutes="bfit-glutes-v1"
        prior=sorted([[older,'{"reviews":{"1":{"rating":"3"}},"confidence":"steady"}'],[glutes,'{"records":{"4-B":{"note":"prior"}},"reviews":{},"week":4}']])
        def sd(p,rev):return snapshot_digest(dict(subject=self.owner,revision=rev,quarantined=False,rows=p),self.owner)
        initial=dict(self.initial,subject=self.owner,destinationDigest=sd([],0),localDigest=sd(prior,4))
        initial_commit(initial,prior,trusted_review=lambda e,p:self.proof(e,p,p),session_guard=self.guard,control_revision=0,issued_at=1000,expires_at=6000,clock=lambda:self.now,fictional=True)
        def change(p,key,edit):
            q=copy.deepcopy(p)
            for row in q:
                if row[0]==key:
                    v=json.loads(row[1]);edit(v);row[1]=json.dumps(v,separators=(",",":"))
            return q
        def binding(a,b,rev,scope):
            return dict(self.b,subject=self.owner,scope=scope,baseRevision=rev,remoteRevision=rev,sourceRevision=rev+5,baseDigest=sd(a,rev),localDigest=sd(b,rev+1),candidateDigest=candidate_digest(self.owner,b),recordCount=len(b))
        a=change(prior,older,lambda v:v["reviews"].update({"2":{"rating":"4"}}))
        b=change(prior,glutes,lambda v:v["reviews"].update({"4":{"note":"new check-in"}}))
        for key,p in ((older,a),(glutes,b)):
            self.assertEqual(continuity(prior,p),SCOPES[key])
            with self.assertRaises(Hold):continuity(prior,p,scope=SCOPES[KEY])
        for p in (change(a,older,lambda v:v["reviews"]["1"].update({"rating":"5"})),change(a,older,lambda v:v.update({"confidence":"changed"})),change(a,older,lambda v:v["reviews"].update({"3":{"rating":"4"}})),change(a,glutes,lambda v:v["reviews"].update({"4":{"note":"new"}})),change(b,glutes,lambda v:v["records"]["4-B"].update({"note":"edited"}))):
            with self.assertRaises(Hold):continuity(prior,p)
        ba=binding(prior,a,1,SCOPES[older]);bb=binding(prior,b,1,SCOPES[glutes])
        start=time.perf_counter();gate=Barrier(2)
        def attempt(item):
            key,p,bind=item;gate.wait(timeout=5)
            try:return key,self.save(binding=bind,payload=p,intent="fixture-review-"+key)["status"]
            except Hold:return key,"held"
        with ThreadPoolExecutor(max_workers=2) as pool:out=dict(pool.map(attempt,[(older,a,ba),(glutes,b,bb)]))
        self.assertEqual(list(out.values()).count("fictional-increment-committed"),1);self.assertEqual(list(out.values()).count("held"),1)
        winner=older if out[older]=="fictional-increment-committed" else glutes
        accepted=a if winner==older else b
        # A separately reviewed rebase can retain the already-committed
        # independent family exactly and add only the held check-in.
        other=glutes if winner==older else older
        other_payload=dict(b if winner==older else a)
        combined=[[k,other_payload[k] if k==other else v] for k,v in accepted]
        bc=binding(accepted,combined,2,SCOPES[other])
        self.assertEqual(self.save(binding=bc,payload=combined,intent="fixture-review-rebase")["revision"],3)
        self.assertEqual(self.history(),[prior,accepted,combined])
        result=export_nine_history(self.tenant,self.owner,session_guard=self.guard,fictional=True)
        self.assertEqual(result["record"]["payload"],combined)
        with self.assertRaises(Hold):self.save(binding=bb,payload=b,intent="fixture-stale-review")
        print("BFIT_SCOPED_REVIEW_INCREMENTS",dict(revisions=3,parallelCommits=1,held=1,rebaseReviewed=True,elapsed_ms=round((time.perf_counter()-start)*1000,2)))
    def test_committed_checkpoint_resolution(self):
        from .increment_nine_durable import resolve_increment_checkpoint
        from .training_sync_control import control
        e=dict(scope="bfit-nine-increment-v1",binding=copy.deepcopy(self.b),tenant=self.tenant,epoch=2,intent="fixture-increment",controlRevision=0,issuedAt=1000,expiresAt=6000)
        def resolve(envelope=e,**kw):
            args=dict(tenant=self.tenant,owner=self.owner,session_guard=self.guard,fictional=True);args.update(kw)
            return resolve_increment_checkpoint(envelope,**args)
        with self.assertRaises(Hold):resolve()
        self.save()
        expected=dict(subject=self.owner,revision=2,snapshotDigest=self.b["localDigest"],activationDigest=self.b["activationDigest"],sourceRevision=self.b["sourceRevision"],sourceDigest=self.b["sourceDigest"],state="committed")
        self.assertEqual(resolve(),expected)
        self.assertEqual(resolve(),expected)
        for field,value in (("sourceRevision",99),("sourceDigest","d"*64),("activationDigest","d"*64),("localDigest","d"*64),("baseDigest","d"*64)):
            bad=copy.deepcopy(e);bad["binding"][field]=value
            with self.assertRaises(Hold):resolve(bad)
        for field,value in (("intent","fixture-other"),("epoch",3),("issuedAt",999),("controlRevision",1)):
            with self.assertRaises(Hold):resolve(dict(e,**{field:value}))
        with self.assertRaises(Hold):resolve(session_guard=lambda d:dict(self.guard(d),subject="fixture-other"))
        with self.assertRaises(Hold):resolve(fictional=False)
        calls=0
        def revoked(db):
            nonlocal calls
            calls+=1
            return dict(self.guard(db),sessionActive=calls<2)
        with self.assertRaises(Hold):resolve(session_guard=revoked)
        p=copy.deepcopy(self.next)
        for row in p:
            if row[0]==KEY:
                v=json.loads(row[1]);v["app"]["history"]["external"].append({"id":"c"});v["app"]["revision"]+=1;row[1]=json.dumps(v,separators=(",",":"))
        b=dict(self.b,baseRevision=2,remoteRevision=2,sourceRevision=5,baseDigest=self.b["localDigest"],localDigest=snapshot_digest(dict(subject=self.owner,revision=3,quarantined=False,rows=p),self.owner),candidateDigest=candidate_digest(self.owner,p))
        self.save(binding=b,payload=p,intent="fixture-increment-two")
        with self.assertRaises(Hold):resolve()
        self.assertEqual(resolve(dict(e,binding=b,intent="fixture-increment-two"))["revision"],3)
        identity=dict(tenant=self.tenant,actor=self.owner,role="client",verified=True,fresh=True,online=True)
        control(self.tenant,self.owner,identity,"pause",fictional=True)
        with self.assertRaises(Hold):resolve(dict(e,binding=b,intent="fixture-increment-two"))
        self.assertEqual(self.history(),[self.prior,self.next,p])
    def test_milestone_replay_evidence_gate(self):
        from .increment_nine_durable import MILESTONE_SCOPES,resolve_increment_checkpoint
        from .initial_nine_link_durable import hash_value
        from .nine_family_server_preflight import KEYS
        from .nine_history_export import export_nine_history
        self.owner="fixture-milestone-owner"
        key="bfit-first-pushup-v1"
        profile={"setup":"fixture"}
        old=dict(profile=profile,plan=dict(targets=[2,2],paused=False,recheck=False,milestone=False),history=[],draft=None)
        new=copy.deepcopy(old)
        new["history"].append(dict(date="2026-12-04T12:00:00Z",pain="no",changed=False,recovery="ready",targets=[2,2],reps=[2,2],setup=profile))
        new["entriesUpdatedAt"]=new["history"][-1]["date"];new["plan"]["targets"]=[3,2]
        prior=[[k,json.dumps(old if k==key else {})] for k in sorted(KEYS)]
        target=[[k,json.dumps(new) if k==key else v] for k,v in prior]
        def sd(p,rev):return snapshot_digest(dict(subject=self.owner,revision=rev,quarantined=False,rows=p),self.owner)
        initial=dict(self.initial,subject=self.owner,destinationDigest=sd([],0),localDigest=sd(prior,4),recordCount=9)
        initial_commit(initial,prior,trusted_review=lambda e,p:self.proof(e,p,p),session_guard=self.guard,control_revision=0,issued_at=1000,expires_at=6000,clock=lambda:self.now,fictional=True)
        b=dict(self.b,subject=self.owner,scope=MILESTONE_SCOPES[key],baseDigest=sd(prior,1),localDigest=sd(target,2),candidateDigest=candidate_digest(self.owner,target),recordCount=9)
        # Synthetic adapter tests the evidence contract, NOT native programming.
        def evidence(e,a,z):
            self.assertEqual(a,dict(prior)[key]);self.assertEqual(z,dict(target)[key])
            return dict(envelope=e,key=key,priorDigest=hash_value(a),nextDigest=hash_value(z),nativeReplayVerified=True,safetyClear=True,attemptAbsent=True)
        args=dict(binding=b,payload=target,intent="fixture-milestone")
        for adapter in (None,lambda *_:None,lambda e,a,z:dict(evidence(e,a,z),nativeReplayVerified=False),lambda e,a,z:dict(evidence(e,a,z),nextDigest="0"*64),lambda e,a,z:dict(evidence(e,a,z),key="bfit-first-pullup-v1"),lambda e,a,z:dict(evidence(e,a,z),safetyClear=False),lambda e,a,z:dict(evidence(e,a,z),attemptAbsent=False)):
            with self.assertRaises(Hold):self.save(**args,trusted_milestone_replay=adapter)
            self.assertEqual(self.history(),[prior])
        self.assertEqual(self.save(**args,trusted_milestone_replay=evidence)["status"],"fictional-increment-committed")
        self.assertEqual(self.save(**args)["status"],"fictional-increment-replay-noop")
        with self.assertRaises(Hold):self.save(**dict(args,intent="fixture-competing-milestone"),trusted_milestone_replay=evidence)
        self.assertEqual(self.history(),[prior,target])
        e=dict(scope="bfit-nine-increment-v1",binding=b,tenant=self.tenant,epoch=2,intent=args["intent"],controlRevision=0,issuedAt=1000,expiresAt=6000)
        self.assertEqual(resolve_increment_checkpoint(e,tenant=self.tenant,owner=self.owner,session_guard=self.guard,fictional=True)["revision"],2)
        exported=export_nine_history(self.tenant,self.owner,session_guard=self.guard,fictional=True)
        self.assertEqual(exported["record"]["payload"],target)
        self.assertFalse(exported["restoreAuthorized"])
        print("BFIT_MILESTONE_DURABLE_GATE",dict(missingOrAlteredProofDenied=7,exactRetryNoop=True,staleIntentDenied=True,historyPreserved=True,syntheticProofOnly=True))
    def test_weekend_initialized_completion(self):
        from .increment_nine_durable import continuity,SCOPES
        key="bfit-weekend-warrior-v1"
        old=dict(w="1",logs={"1-0":dict(note="prior",done=True,mode="Strength"),"1-1":dict(note="",done=False,mode="Cardio"),"1-2":dict(note="",done=False,mode="Strength")})
        new=copy.deepcopy(old);new["logs"]["1-1"]["done"]=True
        rows=lambda v:[[key,json.dumps(v)]]
        self.assertEqual(continuity(rows(old),rows(new)),SCOPES[key])
        for change in (lambda v:v["logs"]["1-0"].update(note="edited"),lambda v:v["logs"]["1-1"].update(note="edited"),lambda v:v["logs"]["1-1"].update(mode="HIIT"),lambda v:v["logs"]["1-1"].update(interrupted=True),lambda v:v["logs"]["1-2"].update(done=True),lambda v:v["logs"].pop("1-0"),lambda v:v.update(w="2")):
            q=copy.deepcopy(new);change(q)
            with self.assertRaises(Hold):continuity(rows(old),rows(q))
        held=copy.deepcopy(old);held["logs"]["1-1"]["interrupted"]=True
        with self.assertRaises(Hold):continuity(rows(held),rows(new))
    def test_multi_device_milestone_conflict_stress(self):
        """Synthetic replay evidence; actual native proof is separately qualified."""
        from .increment_nine_durable import MILESTONE_SCOPES,resolve_increment_checkpoint
        from .initial_nine_link_durable import hash_value
        from .nine_family_server_preflight import KEYS
        from .nine_history_export import export_nine_history
        self.owner="fixture-stress-owner"
        key="bfit-first-pushup-v1";profile={"setup":"fixture"}
        old=dict(profile=profile,plan=dict(targets=[2,2],paused=False,recheck=False,milestone=False),history=[],draft=None)
        prior=[[k,json.dumps(old if k==key else {})] for k in sorted(KEYS)]
        def sd(p,r):return snapshot_digest(dict(subject=self.owner,revision=r,quarantined=False,rows=p),self.owner)
        initial=dict(self.initial,subject=self.owner,destinationDigest=sd([],0),localDigest=sd(prior,4),recordCount=9)
        initial_commit(initial,prior,trusted_review=lambda e,p:self.proof(e,p,p),session_guard=self.guard,control_revision=0,issued_at=1000,expires_at=6000,clock=lambda:self.now,fictional=True)
        def candidate(n):
            v=copy.deepcopy(old);date="2026-12-04T12:00:00Z"
            v["history"].append(dict(date=date,pain="no",changed=False,recovery="ready",targets=[2,2],reps=[n,2],setup=profile))
            v["entriesUpdatedAt"]=date;v["plan"]["targets"]=[3,2]
            p=[[k,json.dumps(v) if k==key else raw] for k,raw in prior]
            b=dict(self.b,subject=self.owner,scope=MILESTONE_SCOPES[key],baseDigest=sd(prior,1),localDigest=sd(p,2),candidateDigest=candidate_digest(self.owner,p),recordCount=9)
            return b,p
        options=[candidate(2),candidate(3)]
        gate=Barrier(8)
        def attempt(i):
            b,p=options[i%2]
            def proof(e,a,z):
                ok=a==dict(prior)[key] and z==dict(p)[key]
                return dict(envelope=e,key=key,priorDigest=hash_value(a),nextDigest=hash_value(z),nativeReplayVerified=ok,safetyClear=ok,attemptAbsent=ok)
            gate.wait(timeout=10)
            try:
                result=self.save(binding=b,payload=p,intent="fixture-stress-device-"+str(i%2),trusted_milestone_replay=proof)
                return i%2,result["status"]
            except Hold:return i%2,"held"
        with ThreadPoolExecutor(max_workers=8) as pool:out=list(pool.map(attempt,range(8)))
        winners=[i for i,status in out if status=="fictional-increment-committed"]
        self.assertEqual(len(winners),1)
        winner=winners[0]
        self.assertEqual(out.count((winner,"fictional-increment-replay-noop")),3)
        self.assertEqual(out.count((1-winner,"held")),4)
        b,p=options[winner]
        self.assertEqual(self.history(),[prior,p])
        self.assertEqual(export_nine_history(self.tenant,self.owner,session_guard=self.guard,fictional=True)["record"]["payload"],p)
        with connect() as db:
            n=db.execute("SELECT count(*) n FROM bfit_synthetic.app_training_sync_blob WHERE tenant=%s AND owner_id=%s",(self.tenant,self.owner)).fetchone()["n"]
        # Blobs are content-addressed: eight identical empty rows share one blob.
        self.assertEqual(n,len({raw for _,raw in prior})+1)
        print("BFIT_MILESTONE_CONFLICT_STRESS",dict(concurrentRequests=8,commits=1,retries=3,held=4,exactHistory=True,syntheticProofOnly=True))
    def test_mobility_native_feedback_normalization(self):
        from .increment_nine_durable import continuity,SCOPES
        key="bfit-mobility-draft-v1"
        movement=dict(key="fixture",side="both",level=1,reps=4,paused=False,streak=1,recheck=True,budgetDeferred=True,history=[])
        old=dict(version=2,plan=[copy.deepcopy(movement)],archive=[copy.deepcopy(movement)],safetyHold=None)
        new=copy.deepcopy(old)
        for field in ("plan","archive"):
            new[field][0].update(streak=0,recheck=False,budgetDeferred=False,history=[dict(date="2026-12-09T12:00:00Z",result="comfortable",recovered=False,level=1,reps=4)])
        rows=lambda x:[[key,json.dumps(x)]]
        self.assertEqual(continuity(rows(old),rows(new)),SCOPES[key])
        for edit in (lambda x:x.update(level=2),lambda x:x.update(reps=5),lambda x:x.update(streak=2),lambda x:x.update(paused=True),lambda x:x["history"][0].update(recovered=True),lambda x:x["history"][0].update(result="pain"),lambda x:x["history"][0].update(interrupted=True),lambda x:x["history"][0].update(date="invalid")):
            bad=copy.deepcopy(new)
            for field in ("plan","archive"):edit(bad[field][0])
            with self.assertRaises(Hold):continuity(rows(old),rows(bad))
        bad=copy.deepcopy(new);bad["archive"][0]["history"][0]["date"]="2026-12-10T12:00:00Z"
        with self.assertRaises(Hold):continuity(rows(old),rows(bad))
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
