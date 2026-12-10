"""CI-only actual restored-native increment into local PostgreSQL.
No HTTP endpoint, real account or hosted write. Requires prior native UI review.
The trusted test harness is not production proof of session or consent.
"""
import json,sys,os,re,hashlib
from .contracts import Hold
from .store import connect
from .increment_nine_durable import commit_increment,resolve_increment_checkpoint,ALL_SCOPES,MILESTONE_SCOPES
from .nine_history_export import export_nine_history
from .nine_family_server_preflight import exact,KEYS,raw_digest,snapshot_digest,candidate_digest,integer
from .initial_nine_link_durable import require,validate_nine
def run():
    require(os.environ.get("BFIT_NATIVE_DURABLE_REHEARSAL")=="1" and os.environ.get("CI")=="true","CI-only harness")
    raw=sys.stdin.buffer.read(1_000_001);require(len(raw)<=1_000_000,"fixture input limit")
    q=json.loads(raw)
    independent=q.pop("independentReview",None) if isinstance(q,dict) else None
    require((exact(q,("kind","binding","consentIdentity","snapshot","admission","rows","explicit")) or exact(q,("kind","binding","consentIdentity","snapshot","admission","rows","explicit","milestoneReplay"))) and q["kind"]=="fictional-native-increment-v1" and q["explicit"] is True,"explicit fixture scope")
    b,s,a,p=q["binding"],q["snapshot"],q["admission"],q["rows"]
    base_revision=b["baseRevision"]
    require(type(base_revision) is int and 1<=base_revision<=10,"bounded browser rehearsal")
    owner="fixture-release-two";tenant="fixture-aggregate-tenant";epoch=2
    require(b["subject"]==owner and b["scope"] in ALL_SCOPES.values(),"fixed fictional owner")
    consent=q["consentIdentity"]
    require(exact(consent,("subject","tenant","epoch","intent","verified","fresh","sessionActive")) and consent["subject"]==owner and consent["tenant"]==tenant and type(consent["epoch"]) is int and consent["epoch"]==epoch and consent["intent"]=="fixture-native-increment-"+str(base_revision) and all(consent[k] is True for k in ("verified","fresh","sessionActive")),"fictional consent identity mismatch")

    require(exact(s,("schema","revision","quarantined","rows")) and type(s["schema"]) is int and s["schema"]==1 and s["quarantined"] is False and integer(s["revision"]) and s["revision"]==b["sourceRevision"],"local source mismatch")
    require(exact(a,("version","kind","releaseAdmission","destinationObservation","stageDigest","sourceDigest","recordCount","sourceRevision","activationDigest")) and a["kind"]=="restore-active-fixture" and a["releaseAdmission"] is False and a["version"]==1 and a["sourceRevision"]==1 and a["activationDigest"]==b["activationDigest"] and a["recordCount"]==b["recordCount"]==9,"admission mismatch")
    require(isinstance(s["rows"],list) and len(s["rows"])<=10000 and all(isinstance(x,list) and len(x)==2 and all(isinstance(v,str) for v in x) for x in s["rows"]),"source shape")
    source=sorted(s["rows"],key=lambda x:x[0]);require(len({k for k,_ in source})==len(source),"duplicate source")
    require(raw_digest(dict(schema=1,revision=s["revision"],quarantined=False,rows=source))==b["sourceDigest"],"source digest mismatch")
    projected=validate_nine([x for x in source if x[0] in KEYS]);require(p==projected and len(p)==9 and candidate_digest(owner,p)==b["candidateDigest"],"candidate mismatch")
    baseline=0;revisions=set();receipts=0
    empty=hashlib.sha256(b"[]").hexdigest()
    require(a["destinationObservation"]==empty,"local baseline mismatch")
    for k,v in source:
        if k in KEYS:continue
        if k=="bfit-fixture-cutover-baseline-v1":
            require(json.loads(v)=={"version":1,"sha256":empty},"baseline mismatch");baseline+=1
        elif k.startswith("bfit-fixture-receipt:"):
            entry=json.loads(v);require(exact(entry,("id","action","revision")) and isinstance(entry["id"],str) and re.fullmatch(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}",entry["id"]) and k=="bfit-fixture-receipt:"+entry["id"] and isinstance(entry["action"],str) and len(entry["action"])<=32000 and integer(entry["revision"]) and 1<=entry["revision"]<=s["revision"] and entry["revision"] not in revisions,"receipt mismatch")
            revisions.add(entry["revision"]);receipts+=1
        else:raise Hold("unmapped local metadata")
    require(baseline==1,"baseline missing")
    def guard(db):return dict(subject=owner,tenant=tenant,epoch=epoch,verified=True,fresh=True,sessionActive=True)
    def history(revision=None):return export_nine_history(tenant,owner,session_guard=guard,revision=revision,fictional=True)
    mode=os.environ.get("BFIT_INCREMENT_HTTP_FIXTURE_OPERATION","")
    require(not mode or (os.environ.get("BFIT_COMBINED_DURABLE_HTTP")=="1" and mode in ("commit","readback","competing") and base_revision==1),"bounded HTTP increment fixture")
    original=history(1);old=history(base_revision);prior=old["record"]["payload"]
    require(original["inventory"][0]["snapshotDigest"]==a["sourceDigest"] and old["latestRevision"] in ([base_revision,base_revision+1] if mode else [base_revision]) and old["inventory"][base_revision-1]["snapshotDigest"]==b["baseDigest"],"account revision changed")
    def blobs():
        with connect() as db:return db.execute("SELECT count(*) n FROM bfit_synthetic.app_training_sync_blob WHERE tenant=%s AND owner_id=%s",(tenant,owner)).fetchone()["n"]
    if independent is not None:
        changed=[k for k,v in p if dict(prior).get(k)!=v]
        require(len(changed)==1 and independent==dict(status="server-increment-reviewed",baseDigest=b["baseDigest"],candidateDigest=b["candidateDigest"],sourceDigest=b["sourceDigest"],scope=b["scope"],key=changed[0],releaseAdmission=False),"independent native review binding mismatch")
    count=blobs()
    def proof(e,previous,next):
        ok=e["binding"]==b and previous==prior and next==projected
        return dict(envelope=e,nativeValid=ok,observedHistoryPreserved=ok,sourceReviewed=ok,safetyClear=ok,attemptAbsent=ok)
    args=dict(tenant=tenant,epoch=epoch,intent="fixture-native-increment-"+str(base_revision),control_revision=0,issued_at=1000,expires_at=6000,clock=lambda:1001,session_guard=guard,trusted_review=proof,explicit=True,fictional=True)
    # The sealed browser harness supplies a replay-derived record, not a
    # client assertion. This subprocess is CI only, not a production verifier.
    if b["scope"] in MILESTONE_SCOPES.values():
        key=next(k for k,v in MILESTONE_SCOPES.items() if v==b["scope"])
        replay=q.get("milestoneReplay")
        require(exact(replay,("key","prior","derived")) and replay["key"]==key and replay["prior"]==dict(prior)[key] and isinstance(replay["derived"],str) and json.loads(replay["derived"])==json.loads(dict(projected)[key]),"actual browser replay mismatch")
        from .initial_nine_link_durable import hash_value
        def milestone_proof(e,a,z):
            ok=e["binding"]==b and a==replay["prior"] and json.loads(z)==json.loads(replay["derived"])
            return dict(envelope=e,key=key,priorDigest=hash_value(a),nextDigest=hash_value(z),nativeReplayVerified=ok,safetyClear=ok,attemptAbsent=ok)
        args["trusted_milestone_replay"]=milestone_proof
    else:
        require("milestoneReplay" not in q,"unexpected milestone evidence")
    if mode:
        # The real HTTP test stages the trusted reviewed packet server-side.
        # GET does not commit, POST uses the existing guarded transaction.
        envelope=dict(scope="bfit-nine-increment-v1",binding=b,tenant=tenant,epoch=epoch,intent=args["intent"],controlRevision=0,issuedAt=1000,expiresAt=6000)
        if mode=="commit":
            result=commit_increment(b,p,**args)
            print(json.dumps(result,separators=(",",":")));return
        if mode=="competing":
            before=history();size=blobs()
            try:commit_increment(b,p,**dict(args,intent="fixture-other-device"))
            except Hold:pass
            else:raise Hold("stale competing intent accepted")
            require(history()==before and blobs()==size,"competing intent changed durable records")
            print(json.dumps(dict(status="review-required",revision=before["latestRevision"],blobs=size),separators=(",",":")));return
        latest=history()
        if latest["latestRevision"]==base_revision:
            print(json.dumps(dict(status="not-committed",revision=base_revision,blobs=blobs(),latest=latest),separators=(",",":")));return
        require(latest["latestRevision"]==base_revision+1 and latest["record"]["payload"]==p,"increment readback mismatch")
        checkpoint=resolve_increment_checkpoint(envelope,tenant=tenant,owner=owner,session_guard=guard,fictional=True)
        older=history(1);parent=history(base_revision)
        require(checkpoint["revision"]==base_revision+1 and checkpoint["snapshotDigest"]==b["localDigest"] and older["record"]["payload"]==prior and latest["inventory"]==older["inventory"],"exact checkpoint mismatch")
        print(json.dumps(dict(status="fictional-native-increment-roundtrip",latest=latest,older=older,parent=parent,additionalBlobs=1,blobs=blobs(),checkpoint=checkpoint,localReceiptsRetained=receipts),ensure_ascii=False,separators=(",",":")));return
    # Model a disconnect after independent review starts but before any write,
    # and an acknowledgement lost after commit. No live HTTP is exercised.
    def interrupted_review(*unused):raise ConnectionError("fictional transport interruption")
    try:commit_increment(b,p,**dict(args,trusted_review=interrupted_review))
    except ConnectionError:pass
    else:raise Hold("interrupted review unexpectedly returned")
    require(history()==old and blobs()==count,"precommit interruption changed durable history")
    for patch in (dict(clock=lambda:6001),dict(session_guard=lambda db:dict(guard(db),sessionActive=False)),dict(session_guard=lambda db:dict(guard(db),subject="fixture-other-owner")),dict(session_guard=lambda db:dict(guard(db),epoch=epoch+1))):
        try:commit_increment(b,p,**dict(args,**patch))
        except Hold:pass
        else:raise Hold("stale or mismatched session accepted")
    require(history()==old and blobs()==count,"invalid reconnect changed durable history")
    # Discard the first response, as if the connection ended after commit.
    def lost_acknowledgement():
        require(commit_increment(b,p,**args)["status"]=="fictional-increment-committed","commit expected")
        raise ConnectionError("fictional acknowledgement lost")
    try:lost_acknowledgement()
    except ConnectionError:pass
    else:raise Hold("lost acknowledgement not simulated")
    require(commit_increment(b,p,**args)["status"]=="fictional-increment-replay-noop","exact reconnect retry expected")
    try:commit_increment(b,p,**dict(args,clock=lambda:6001))
    except Hold:pass
    else:raise Hold("expired committed intent retry accepted")

    try:commit_increment(b,p,**dict(args,intent="fixture-other-device"))
    except Hold:pass
    else:raise Hold("stale competing intent accepted")
    latest=history();older=history(1);parent=history(base_revision)
    require(latest["latestRevision"]==base_revision+1 and latest["record"]["payload"]==p and older["record"]==original["record"] and parent["record"]==old["record"] and latest["inventory"]==older["inventory"],"revision readback mismatch")
    envelope=dict(scope="bfit-nine-increment-v1",binding=b,tenant=tenant,epoch=epoch,intent=args["intent"],controlRevision=0,issuedAt=1000,expiresAt=6000)
    checkpoint=resolve_increment_checkpoint(envelope,tenant=tenant,owner=owner,session_guard=guard,fictional=True)
    require(checkpoint["revision"]==base_revision+1 and checkpoint["snapshotDigest"]==b["localDigest"],"checkpoint readback mismatch")
    require(blobs()==count+1,"only changed raw record should add storage")
    print(json.dumps(dict(status="fictional-native-increment-roundtrip",latest=latest,older=older,additionalBlobs=1,reconnectionRehearsal=dict(precommitUnchanged=True,lostAckRetryNoop=True,expiredAndWrongIdentityDenied=True,liveTransport=False),localReceiptsRetained=receipts,checkpoint=checkpoint,parent=parent),ensure_ascii=False,separators=(",",":")))
if __name__=="__main__":run()
