"""Compare physical PostgreSQL storage and concurrent writes in disposable synthetic fixtures."""
import json,random,string
from statistics import median
from time import perf_counter
from concurrent.futures import ThreadPoolExecutor
from .store import connect
from .training_sync_snapshot import digest,commit_reviewed,read_snapshot
from .training_sync_receipt import operate
from psycopg.types.json import Jsonb
KEYS=["bfit-first-5k-dev-v1","bfit-first-pistol-squat-v1","bfit-first-pullup-v1","bfit-first-pushup-v1"]
def sample(owner,revision):
    # Intentionally incompressible deterministic fictional notes, not native validated workouts.
    return [[key,json.dumps({"history":list(range(1,revision+1)) if i==3 else [1],"sample":"".join(random.Random(owner*10+i).choices(string.ascii_letters,k=8192))},separators=(",",":"))] for i,key in enumerate(KEYS)]
def size(db,names):
    return sum(db.execute("SELECT pg_total_relation_size(%s::regclass) n",("bfit_synthetic."+name,)).fetchone()["n"] for name in names)
def run():
    legacy=["app_training_sync_snapshot"];optimized=["app_training_sync_blob","app_training_sync_manifest","app_training_sync_manifest_row"]
    with connect() as db:
        before=[size(db,legacy),size(db,optimized)]
    def owner_run(args):
        owner_no,mode=args
        tenant="fixture-bench-"+mode
        owner=f"fixture-bench-{mode}-{owner_no}"
        identity=dict(tenant=tenant,actor=owner,role="client",verified=True,fresh=True,online=True)
        times=[];logical=0
        for rev in range(1,11):
            rows=sample(owner_no,rev);logical+=len(json.dumps(rows,separators=(",",":")).encode())
            intent=f"fixture-bench-{mode}-{owner_no}-{rev}"
            start=perf_counter()
            operate(tenant,owner,identity,dict(subject=owner,intent=intent,baseDigest="a"*64,localDigest="b"*64,remoteDigest="c"*64),"reserve",fictional=True)
            if mode=="legacy":
                with connect() as db,db.transaction():
                    db.execute("INSERT INTO bfit_synthetic.app_training_sync_snapshot VALUES (%s,%s,%s,%s,%s,%s)",(tenant,owner,rev,intent,digest(rows),Jsonb(rows)))
                    db.execute("UPDATE bfit_synthetic.app_training_sync_receipt SET state='committed' WHERE tenant=%s AND intent=%s",(tenant,intent))
            else:
                result=commit_reviewed(tenant,owner,identity,intent=intent,expected=rev-1,rows=rows,review=lambda b,*_:dict(binding=b,verified=True,observedHistoryPreserved=True),fictional=True)
                assert result["revision"]==rev
            times.append((perf_counter()-start)*1000)
        assert read_snapshot(tenant,owner,identity,fictional=True)["payload"]==sample(owner_no,10)
        return times,logical
    results=[]
    for idx,mode in enumerate(("legacy","manifest")):
        start=perf_counter()
        with ThreadPoolExecutor(max_workers=4) as pool:out=list(pool.map(owner_run,[(n,mode) for n in range(12)]))
        elapsed=perf_counter()-start
        samples=sorted(t for times,_ in out for t in times)
        with connect() as db:physical=size(db,legacy if idx==0 else optimized)-before[idx]
        results.append(dict(mode=mode,accounts=12,revisions_per_account=10,workers=4,commits=len(samples),logical_payload_bytes=sum(n for _,n in out),relation_growth_bytes=physical,median_ms=round(median(samples),2),p95_ms=round(samples[int(len(samples)*.95)-1],2),elapsed_seconds=round(elapsed,2)))
    return dict(environment="synthetic",results=results,notes="Physical table, TOAST and index growth; excludes common receipt tables, backups and WAL. Legacy direct write baseline omits native review and is not latency-equivalent. Manifest uses synthetic review oracle, not actual native validator.",production_capacity_verified=False)
if __name__=="__main__":print(json.dumps(run(),indent=2))
