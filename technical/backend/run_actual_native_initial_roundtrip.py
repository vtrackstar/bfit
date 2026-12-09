"""CI-only bridge: actual fictional browser replay -> local durable store -> export.
Input is from the trusted browser harness, not an HTTP endpoint or customer data.
Native semantics were checked by exact Release 2 engines in the harness. Python
independently checks the source bytes and projected rows; not a real provider.
"""
import json,sys,os,hashlib
from .store import connect,migrate
from .contracts import Hold
from .initial_nine_link_durable import initial_commit
from .initial_nine_link_export import export_initial
from .nine_family_server_preflight import exact,KEYS,raw_digest,snapshot_digest
def run():
    if os.environ.get("BFIT_NATIVE_DURABLE_REHEARSAL")!="1" or os.environ.get("CI")!="true":raise Hold("CI fictional harness required")
    raw=sys.stdin.buffer.read(1_000_001)
    if len(raw)>1_000_000:raise Hold("fixture input limit")
    q=json.loads(raw)
    if not exact(q,("kind","binding","snapshot","rows")) or q["kind"]!="fictional-native-roundtrip-v1":raise Hold("fixture scope")
    b,s,p=q["binding"],q["snapshot"],q["rows"]
    if b["subject"]!="fixture-release-two" or b["tenant"]!="fixture-aggregate-tenant" or b["intent"]!="fixture-first-link":raise Hold("fixed fictional identity required")
    if not exact(s,("schema","revision","quarantined","rows")) or s["schema"]!=1 or s["quarantined"] is not False or s["revision"]!=b["sourceRevision"]:raise Hold("source mismatch")
    source=sorted(s["rows"],key=lambda x:x[0])
    if len({x[0] for x in source})!=len(source):raise Hold("duplicate source")
    digest=raw_digest(dict(schema=1,revision=s["revision"],quarantined=False,rows=source))
    if digest!=b["sourceDigest"]:raise Hold("source digest mismatch")
    projected=[x for x in source if x[0] in KEYS]
    if p!=projected or len(projected)!=9 or snapshot_digest(dict(subject=b["subject"],revision=s["revision"],quarantined=False,rows=projected),b["subject"])!=b["localDigest"]:raise Hold("candidate mismatch")
    baseline=0;receipts=0
    for k,v in source:
        if k in KEYS:continue
        if k=="bfit-fixture-cutover-baseline-v1":
            if json.loads(v)!={"version":1,"sha256":hashlib.sha256(b"[]").hexdigest()}:raise Hold("baseline mismatch")
            baseline+=1
        elif k.startswith("bfit-fixture-receipt:"):
            a=json.loads(v)
            if not exact(a,("id","action","revision")) or k!="bfit-fixture-receipt:"+a["id"]:raise Hold("receipt mismatch")
            receipts+=1
        else:raise Hold("unmapped local metadata")
    if b["retainedLocal"]!={"baseline":baseline,"receipts":receipts}:raise Hold("metadata count mismatch")
    with connect() as db:migrate(db)
    def guard(epoch):
        return lambda db:dict(subject=b["subject"],tenant=b["tenant"],epoch=epoch,verified=True,fresh=True,sessionActive=True)
    def proof(envelope,payload):
        ok=envelope["binding"]==b and payload==projected
        return dict(envelope=envelope,nativeValid=ok,observedHistoryPreserved=ok,sourceReviewed=ok,safetyClear=ok,attemptAbsent=ok)
    args=dict(trusted_review=proof,session_guard=guard(b["epoch"]),control_revision=0,issued_at=1000,expires_at=6000,clock=lambda:1001,fictional=True)
    mode=os.environ.get("BFIT_INITIAL_HTTP_FIXTURE_OPERATION","rehearsal")
    if mode!="rehearsal":
        if os.environ.get("BFIT_COMBINED_DURABLE_HTTP")!="1" or mode not in ("commit","readback","competing"):raise Hold("isolated HTTP fixture operation required")
        def counts():
            with connect() as db:
                return [db.execute("SELECT count(*) n FROM bfit_synthetic."+t+" WHERE tenant=%s AND owner_id=%s",(b["tenant"],b["subject"])).fetchone()["n"] for t in ("app_training_sync_receipt","app_training_sync_manifest","app_training_sync_blob","app_training_sync_manifest_row")]
        if mode=="readback":
            exported=export_initial(b["tenant"],b["subject"],session_guard=guard(b["epoch"]),fictional=True)
            if exported["status"]!="no_snapshot" and (exported["record"]["payload"]!=projected or exported["restoreAuthorized"]):raise Hold("exact readback mismatch")
            print(json.dumps(dict(export=exported,counts=counts()),ensure_ascii=False,separators=(",",":")));return
        if mode=="competing":
            before=counts()
            if before[0]!=1 or before[1]!=1:raise Hold("established destination required")
            other=dict(b,intent="fixture-stale-second-device")
            try:initial_commit(other,projected,**args)
            except Hold as e:
                if str(e)!="destination not empty":raise
            else:raise Hold("competing initial intent unexpectedly accepted")
            if counts()!=before:raise Hold("competing intent changed durable records")
            print(json.dumps(dict(status="review-required",counts=before)));return
        result=initial_commit(b,projected,**args)
        print(json.dumps(dict(status=result["status"],counts=counts())));return
    result=initial_commit(b,projected,**args)
    if result["status"]!="fictional-initial-nine-committed":raise Hold("first commit expected")
    if initial_commit(b,projected,**args)["status"]!="fictional-initial-replay-noop":raise Hold("exact retry failed")
    exported=export_initial(b["tenant"],b["subject"],session_guard=guard(b["epoch"]+1),fictional=True)
    if exported["record"]["payload"]!=projected or exported["restoreAuthorized"]:raise Hold("export mismatch")
    print(json.dumps(exported,ensure_ascii=False,separators=(",",":")))
if __name__=="__main__":run()
