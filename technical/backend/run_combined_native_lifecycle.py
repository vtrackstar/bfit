"""CI-only lifecycle checks on the actual combined eleven-revision history.
No provider API, actual account, deletion execution or automatic retention action.
"""
import os,json,sys
from .store import connect
from .contracts import Hold
from .initial_nine_link_durable import require
from .nine_history_export import export_nine_history
from .training_sync_control import control,require_sync
from .account_deletion_review import review_deletion,fence_account,SYSTEMS

def run():
    require(os.environ.get("CI")=="true" and os.environ.get("BFIT_NATIVE_DURABLE_REHEARSAL")=="1" and os.environ.get("BFIT_COMBINED_DURABLE_HTTP")=="1","CI-only combined lifecycle")
    raw=sys.stdin.buffer.read(1_000_001);require(len(raw)<=1_000_000,"bounded evidence")
    q=json.loads(raw)
    require(set(q)=={"kind","initial"} and q["kind"]=="fictional-combined-native-lifecycle-v1","fixture only")
    t="fixture-aggregate-tenant";o="fixture-release-two"
    identity=dict(tenant=t,actor=o,role="client",verified=True,fresh=True,online=True)
    session=dict(subject=o,tenant=t,epoch=2,verified=True,fresh=True,sessionActive=True)
    reviewer=dict(tenant=t,actor="fixture-combined-privacy-reviewer",role="operator",verified=True,fresh=True)
    def history(rev=None,who=None):
        return export_nine_history(t,o,session_guard=lambda db:(session if who is None else who).copy(),revision=rev,fictional=True)
    def ctl(op,expected=None,who=identity):
        return control(t,o,who,op,expected=expected,fictional=True)
    def blocked(fn):
        try:fn()
        except Hold:return
        raise AssertionError("unexpected authorization")
    def can_sync():
        with connect() as db:require_sync(db,t,o)
    def counts():
        with connect() as db:
            return [db.execute("SELECT count(*) n FROM bfit_synthetic."+table+" WHERE tenant=%s AND owner_id=%s",(t,o)).fetchone()["n"] for table in ("app_training_sync_manifest","app_training_sync_manifest_row","app_training_sync_blob","app_training_sync_receipt","app_training_sync_snapshot")]
    before=history()
    require(before["latestRevision"]==11 and len(before["inventory"])==11 and not before["completeAccountExport"],"expected complete reviewed training revision inventory")
    all_records=[history(i) for i in range(1,12)]
    require(all(x["inventory"]==before["inventory"] and x["record"]["revision"]==i and len(x["record"]["payload"])==9 and not x["restoreAuthorized"] for i,x in enumerate(all_records,1)),"exact revision export")
    require(all_records[0]["record"]==q["initial"] and all_records[-1]==before,"initial/final readback")
    initial_counts=counts();require(initial_counts==[11,99,19,11,0],"exact manifest and deduplicated blob inventory")
    for patch in (dict(subject="fixture-other-owner"),dict(tenant="fixture-other-tenant"),dict(fresh=False),dict(sessionActive=False),dict(verified=False)):
        blocked(lambda:history(who=session|patch))
    blocked(lambda:ctl("pause",who=identity|{"actor":"fixture-other-owner"}))
    require(ctl("read")["revision"]==0,"initial control revision")
    can_sync()
    paused=ctl("pause");require(paused["state"]=="paused" and paused["revision"]==1 and not paused["localRecordsChanged"],"pause")
    blocked(can_sync);blocked(lambda:ctl("resume",0));blocked(lambda:ctl("resume",2))
    require(history()==before and counts()==initial_counts,"pause must preserve history and export")
    require(ctl("resume",1)["revision"]==2,"fresh resume")
    blocked(lambda:ctl("resume",1));can_sync()
    require(history()==before and counts()==initial_counts,"resume must preserve history")
    deletion=ctl("request-deletion");require(deletion["state"]=="deletion-review" and deletion["revision"]==3 and not deletion["deleted"] and not deletion["localRecordsChanged"],"review only")
    blocked(can_sync);blocked(lambda:ctl("resume",3))
    # Actual app data is inventoried; unverified external systems must remain
    # unresolved, not be falsely certified empty. No erasure is authorized.
    coverage={k:"unresolved" for k in SYSTEMS};coverage["training-sync"]="verified-reviewed"
    inventory=[dict(id="fixture-actual-training-history",owner=o,tenant=t,**{"class":"training"},ended=None,hold="unknown",needed="unknown",verified=True,version="fixture-revision-11",recipientScope="owner")]
    result=review_deletion(t,o,reviewer,expected=0,inventory=inventory,coverage=coverage,as_of="2026-12-09",fictional=True)
    require(result["status"]=="review-blocked" and not result["deleted"] and not result["execute"],"unresolved deletion must remain blocked")
    blocked(lambda:fence_account(t,o,reviewer,expected=result["reviewRevision"],evidence=result["evidenceDigest"],confirmed=True,fictional=True))
    require(all(history(i)==x for i,x in enumerate(all_records,1)) and counts()==initial_counts,"deletion review may not change training history")
    # Small bounded load on the real reviewed record history, not a production
    # capacity estimate. Independent DB connections exercise tenant locking.
    from concurrent.futures import ThreadPoolExecutor
    from time import perf_counter
    def task(i):
        started=perf_counter();rev=i%11+1
        if i%4==3:
            blocked(lambda:history(rev,session|{"subject":"fixture-other-owner"}))
            outcome="denied"
        else:
            require(history(rev)==all_records[rev-1],"concurrent export mismatch")
            outcome="exact"
        return outcome,round((perf_counter()-started)*1000,2)
    start=perf_counter()
    with ThreadPoolExecutor(max_workers=4) as pool:
        samples=list(pool.map(task,range(24),timeout=20))
    times=sorted(ms for _,ms in samples)
    require(sum(k=="exact" for k,_ in samples)==18 and sum(k=="denied" for k,_ in samples)==6,"bounded concurrent outcomes")
    require(history()==before and counts()==initial_counts,"concurrent read-only workload changed durable history")
    stress=dict(workers=4,requests=24,exact=18,denied=6,p50Ms=times[11],p95Ms=times[22],maxMs=times[-1],elapsedMs=round((perf_counter()-start)*1000,2),productionCapacity=False)
    print(json.dumps(dict(stress=stress,revisions=11,records=9,distinctBlobs=19,pausedExportExact=True,resumeRequiresFreshRevision=True,wrongOwnerAndRevokedSessionDenied=True,deletionReviewBlocked=True,cloudHistoryPreserved=True,completeAccountExport=False,actualErasure=False,releaseAdmission=False,scope="disposable CI PostgreSQL; fictional identity"),separators=(",",":")))
if __name__=="__main__":run()
