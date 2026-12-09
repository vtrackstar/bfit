"""CI-only population and sampled contention rehearsal on the disposable shadow.
Bulk seeds are fictional test fixtures, not account registration. Population
size is not simultaneous user capacity. Existing authoritative tenant gates remain intact.
"""
import json
from time import perf_counter
from concurrent.futures import ThreadPoolExecutor
from psycopg.types.json import Jsonb
from .store import connect
from .contracts import Hold
from .initial_nine_link_durable import require
from .history_delta_rehearsal import checkpoint,event,encoded_bytes
from . import history_shadow_rehearsal as shadow

STAGES=(100,1000,10000)
TENANTS=8
SAMPLES=24
WORKERS=8
MAX_SEED_BYTES=384*1024*1024
PREFIX="fixture-scale-pop-"

def pair(i):
    return PREFIX+str(i%TENANTS),PREFIX+"owner-"+str(i)

def identity(t,o):
    return dict(subject=o,tenant=t,epoch=2,verified=True,fresh=True,sessionActive=True)

def distribution(v):
    v=sorted(v)
    return dict(p50Ms=v[(len(v)-1)//2],p95Ms=v[int((len(v)-1)*.95)],maxMs=v[-1])

def counts(db):
    return [db.execute("SELECT count(*) n FROM bfit_history_shadow."+table+" WHERE tenant LIKE %s",(PREFIX+"%",)).fetchone()["n"] for table in ("head","anchor","event")]

def seed_batch(start,stop,a,b):
    shadow.ci_only()
    require(0<=start<stop<=STAGES[-1] and stop-start<=1000,"bounded fixture batch")
    with connect() as db,db.transaction():
        db.execute("SET LOCAL statement_timeout = '30s'")
        # This is a pre-workload fixture population, never a runtime signup.
        # No concurrent operation on these identities until the batch commits.
        db.execute("""INSERT INTO bfit_history_shadow.head(tenant,owner_id,revision,digest)
            SELECT %s||(i%%8)::text,%s||i::text,1,CASE WHEN i%%2=0 THEN %s ELSE %s END
            FROM generate_series(%s::integer,%s::integer) g(i)""",(PREFIX,PREFIX+"owner-",a["digest"],b["digest"],start+1,stop))
        db.execute("""INSERT INTO bfit_history_shadow.anchor(tenant,owner_id,revision,digest,body)
            SELECT %s||(i%%8)::text,%s||i::text,1,CASE WHEN i%%2=0 THEN %s ELSE %s END,
            CASE WHEN i%%2=0 THEN %s::jsonb ELSE %s::jsonb END
            FROM generate_series(%s::integer,%s::integer) g(i)""",(PREFIX,PREFIX+"owner-",a["digest"],b["digest"],Jsonb(a),Jsonb(b),start+1,stop))

def run_population(base,second,third):
    shadow.ci_only()
    a,b=checkpoint(base,1),checkpoint(second,1)
    require(a["digest"]!=b["digest"],"distinct fixture variants")
    require(max(encoded_bytes(a),encoded_bytes(b))*STAGES[-1]<=MAX_SEED_BYTES,"population seed byte budget")
    variants=((base,second,event(base,second,2)),(second,third,event(second,third,2)))
    # Existing long-history and rival accounts coexist in this same schema.
    def timed(fn):
        start=perf_counter();result=fn()
        return result,round((perf_counter()-start)*1000,2)
    def exercise(i):
        t,o=pair(i);auth=lambda db:identity(t,o)
        before,after,e=variants[i%2]
        intent="fixture-shadow-pop-"+str(i)
        times={}
        r,times["initialRead"]=timed(lambda:shadow.read(t,o,1,auth));require(r==before,"exact seed read")
        r,times["append"]=timed(lambda:shadow.append(t,o,e,intent,auth));require(r=="committed","owner append")
        r,times["replay"]=timed(lambda:shadow.append(t,o,e,intent,auth));require(r=="replay-noop","owner replay")
        r,times["latestRead"]=timed(lambda:shadow.read(t,o,2,auth));require(r==after,"exact owner readback")
        start=perf_counter()
        try:shadow.read(t,o,2,lambda db:identity(t,PREFIX+"foreign"))
        except Hold:times["denied"]=round((perf_counter()-start)*1000,2)
        else:raise AssertionError("foreign owner admitted")
        return times
    previous=0;reports=[]
    for stage in STAGES:
        start=perf_counter()
        for lo in range(previous,stage,1000):seed_batch(lo,min(lo+1000,stage),a,b)
        seed_ms=round((perf_counter()-start)*1000,2)
        with connect() as db:require(counts(db)==[stage,stage,len(reports)*SAMPLES],"population inventory")
        # Deterministic evenly-spaced samples from newly seeded owners.
        ids=[previous+1+i*(stage-previous-1)//(SAMPLES-1) for i in range(SAMPLES)]
        require(len(set(ids))==SAMPLES,"sample identity collision")
        start=perf_counter()
        with ThreadPoolExecutor(max_workers=WORKERS) as pool:observed=list(pool.map(exercise,ids,timeout=120))
        elapsed=round((perf_counter()-start)*1000,2)
        with connect() as db:
            require(counts(db)==[stage,stage,(len(reports)+1)*SAMPLES],"exact post-workload inventory")
            size=db.execute("SELECT sum(pg_total_relation_size(x)) bytes FROM (VALUES ('bfit_history_shadow.head'::regclass),('bfit_history_shadow.anchor'::regclass),('bfit_history_shadow.event'::regclass)) q(x)").fetchone()["bytes"]
        reports.append(dict(population=stage,tenants=TENANTS,sampledOwners=SAMPLES,concurrentWorkers=WORKERS,operations=5*SAMPLES,exactReads=2*SAMPLES,commits=SAMPLES,replays=SAMPLES,denials=SAMPLES,seedMs=seed_ms,workloadMs=elapsed,relationBytesIncludingLongHistory=int(size),latency={k:distribution([x[k] for x in observed]) for k in observed[0]}))
        previous=stage
    print(json.dumps(dict(audit="combined-shadow-population-rehearsal",stages=reports,syntheticPopulation=True,fullPopulationConcurrent=False,registrationTest=False,productionCapacity=False,releaseAdmission=False),separators=(",",":")))
