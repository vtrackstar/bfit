"""Bounded synthetic scale rehearsal; never connect to a live provider.
Uses the real fixture transaction APIs with explicitly synthetic proof adapters.
Native semantic replay of the extra fictional entries is NOT asserted.
"""
import os,json,copy
from time import perf_counter
from concurrent.futures import ThreadPoolExecutor
from .store import connect
from .contracts import Hold
from .initial_nine_link_durable import initial_commit,require
from .increment_nine_durable import commit_increment,MAX_REVISIONS,KEY
from .nine_family_server_preflight import snapshot_digest,candidate_digest,raw_digest,rows,LIMIT
from .nine_history_export import export_nine_history

def run():
    require(os.environ.get("CI")=="true" and os.environ.get("BFIT_COMBINED_DURABLE_HTTP")=="1" and os.environ.get("BFIT_NATIVE_DURABLE_REHEARSAL")=="1","CI-only")
    def identity(t,o):return dict(subject=o,tenant=t,epoch=2,verified=True,fresh=True,sessionActive=True)
    def read(t,o,rev=None,who=None):
        return export_nine_history(t,o,session_guard=lambda db:who or identity(t,o),revision=rev,fictional=True)
    def counts(t,o):
        with connect() as db:
            return [db.execute("SELECT count(*) n FROM bfit_synthetic."+table+" WHERE tenant=%s AND owner_id=%s",(t,o)).fetchone()["n"] for table in ("app_training_sync_manifest","app_training_sync_manifest_row","app_training_sync_blob","app_training_sync_receipt","app_training_sync_snapshot")]
    def denied(fn):
        try:fn()
        except Hold:return
        raise AssertionError("expected review hold")
    src_t="fixture-aggregate-tenant";src_o="fixture-release-two"
    source=read(src_t,src_o);require(source["latestRevision"]==11,"previous actual chain required")
    source_counts=counts(src_t,src_o);payload=source["record"]["payload"]
    from .run_provider_history_transaction_rehearsal import run as provider_history
    provider_history(read(src_t,src_o,1)["record"]["payload"],read(src_t,src_o,2)["record"]["payload"])
    owners=[("fixture-scale-shared","fixture-scale-a"),("fixture-scale-shared","fixture-scale-b"),("fixture-scale-independent","fixture-scale-c")]
    def digest(o,r,p):return snapshot_digest(dict(subject=o,revision=r,quarantined=False,rows=p),o)
    def base_args(t,o):return dict(control_revision=0,issued_at=1000,expires_at=6000,clock=lambda:1001,session_guard=lambda db:identity(t,o),fictional=True)
    def init(pair):
        t,o=pair;b=dict(subject=o,tenant=t,epoch=2,intent="fixture-scale-initial",destinationRevision=0,destinationDigest=digest(o,0,[]),scope="initial-self-training-records",sourceRevision=1,sourceDigest=raw_digest(payload),localDigest=digest(o,1,payload),recordCount=9,retainedLocal=dict(baseline=1,receipts=0))
        def proof(e,p):
            ok=e["binding"]==b and p==payload
            return dict(envelope=e,nativeValid=ok,observedHistoryPreserved=ok,sourceReviewed=ok,safetyClear=ok,attemptAbsent=ok)
        args=dict(base_args(t,o),trusted_review=proof)
        require(initial_commit(b,payload,**args)["status"]=="fictional-initial-nine-committed","seed")
        require(initial_commit(b,payload,**args)["status"]=="fictional-initial-replay-noop","seed replay")
        require(counts(t,o)==[1,9,9,1,0],"seed inventory")
    with ThreadPoolExecutor(max_workers=3) as pool:list(pool.map(init,owners,timeout=30))
    t,o=owners[0];prior=copy.deepcopy(payload);expected=[copy.deepcopy(prior)];times=[]
    def packet(p,rev):
        candidate=copy.deepcopy(p)
        for item in candidate:
            if item[0]==KEY:
                row=json.loads(item[1]);history=row["app"]["history"]["external"];entry=copy.deepcopy(history[-1]);history.append(entry)
                row["app"]["revision"]+=1
                item[1]=json.dumps(row,ensure_ascii=False,separators=(",",":"))
        b=dict(subject=o,scope="restored-conditioning-outside-append-v1",baseRevision=rev,remoteRevision=rev,sourceRevision=rev+1,sourceDigest=raw_digest(candidate),baseDigest=digest(o,rev,p),localDigest=digest(o,rev+1,candidate),candidateDigest=candidate_digest(o,candidate),activationDigest="a"*64,recordCount=9)
        def proof(e,old,new):
            ok=e["binding"]==b and old==p and new==candidate
            return dict(envelope=e,nativeValid=ok,observedHistoryPreserved=ok,sourceReviewed=ok,safetyClear=ok,attemptAbsent=ok)
        args=dict(base_args(t,o),tenant=t,epoch=2,intent="fixture-scale-increment-"+str(rev),trusted_review=proof,explicit=True)
        return b,candidate,args
    for rev in range(1,MAX_REVISIONS):
        b,nxt,args=packet(prior,rev);start=perf_counter()
        if rev in (1,MAX_REVISIONS-1):
            with ThreadPoolExecutor(max_workers=4) as pool:results=list(pool.map(lambda _:commit_increment(b,nxt,**args)["status"],range(4),timeout=30))
            require(results.count("fictional-increment-committed")==1 and results.count("fictional-increment-replay-noop")==3,"concurrent idempotency")
        else:require(commit_increment(b,nxt,**args)["status"]=="fictional-increment-committed","append")
        times.append(round((perf_counter()-start)*1000,2));expected.append(copy.deepcopy(nxt));prior=nxt
    require(counts(t,o)==[MAX_REVISIONS,9*MAX_REVISIONS,8+MAX_REVISIONS,MAX_REVISIONS,0],"deduplicated growth inventory")
    start=perf_counter();latest=read(t,o);export_ms=round((perf_counter()-start)*1000,2)
    require(latest["latestRevision"]==MAX_REVISIONS and latest["record"]["payload"]==expected[-1] and len(latest["inventory"])==MAX_REVISIONS,"boundary readback")
    for rev in (1,MAX_REVISIONS//2,MAX_REVISIONS):require(read(t,o,rev)["record"]["payload"]==expected[rev-1],"exact historical export")
    b,nxt,args=packet(prior,MAX_REVISIONS);denied(lambda:commit_increment(b,nxt,**args));denied(lambda:read(t,o,MAX_REVISIONS+1))
    # Bounded keyset traversal of actual durable fixture chain. No history
    # cap is raised and no raw record is returned by the paging prototype.
    from .history_page_rehearsal import page_history,PAGE_MAX
    import secrets
    secret=secrets.token_bytes(32)
    def page(cursor=None,who=None,now=1001,pair=(t,o),limit=PAGE_MAX):
        return page_history(*pair,session_guard=lambda db:who or identity(*pair),clock=lambda:now,secret=secret,cursor=cursor,limit=limit,fictional=True)
    first=page();cursor=first["nextCursor"];seen=list(first["entries"]);pages=1
    require(cursor and first["highWater"]==MAX_REVISIONS and not first["fullTraversalComplete"],"first page")
    bad=copy.deepcopy(cursor);bad["body"]["after"]+=1
    denied(lambda:page(bad));denied(lambda:page(cursor,now=200000));denied(lambda:page(cursor,who=dict(identity(t,o),epoch=3)));denied(lambda:page(cursor,pair=owners[1]));denied(lambda:page(limit=PAGE_MAX+1))
    while cursor:
        step=page(cursor);require(0<len(step["entries"])<=PAGE_MAX and step["highWater"]==MAX_REVISIONS,"bounded pinned page")
        seen+=step["entries"];cursor=step["nextCursor"];pages+=1
    require(step["fullTraversalComplete"] and seen==latest["inventory"],"exact complete traversal")
    require(page(pair=owners[1])["highWater"]==1,"isolated owner page")
    malformed=copy.deepcopy(first["nextCursor"]);malformed["mac"]="é"*64;denied(lambda:page(malformed))
    print(json.dumps(dict(audit="combined-history-keyset-rehearsal",pages=pages,revisions=len(seen),maxPage=PAGE_MAX,exactInventory=True,denials=6,rawPayloadReturned=False,productionCapacity=False,releaseAdmission=False)))

    # Exact checkpoint/delta codec rehearsal on real persisted payloads and
    # a separate extended synthetic Conditioning sequence. No second store.
    from .history_delta_rehearsal import event,apply,checkpoint,replay,encoded_bytes,INTERVAL
    from .training_sync_snapshot import digest as manifest_digest
    anchors={1:checkpoint(expected[0],1)};deltas={};prev=expected[0];delta_bytes=0;full_bytes=encoded_bytes(prev)
    for rev in range(2,1025):
        nxt=expected[rev-1] if rev<=MAX_REVISIONS else packet(prev,rev-1)[1]
        e=event(prev,nxt,rev);deltas[rev]=e;delta_bytes+=encoded_bytes(e);full_bytes+=encoded_bytes(nxt)
        if (rev-1)%INTERVAL==0:anchors[rev]=checkpoint(nxt,rev)
        at=1+((rev-1)//INTERVAL)*INTERVAL
        actual=replay(anchors[at],[deltas[x] for x in range(at+1,rev+1)],rev,expected_anchor_digest=anchors[at]["digest"])
        require(actual==nxt,"exact reconstructed revision")
        prev=nxt
    for rev in (1,16,17,63,64,65,512,1024):
        at=1+((rev-1)//INTERVAL)*INTERVAL
        recovered=replay(anchors[at],[deltas[x] for x in range(at+1,rev+1)],rev,expected_anchor_digest=anchors[at]["digest"])
        if rev<=MAX_REVISIONS:require(recovered==expected[rev-1],"exact original revision")
        elif rev==1024:require(recovered==prev,"extended final exact replay")
        else:require(manifest_digest(recovered)==(anchors[at]["digest"] if rev==at else deltas[rev]["nextDigest"]),"extended anchor or delta digest")
    bad=copy.deepcopy(deltas[2]);bad["insert"]+="x";denied(lambda:apply(expected[0],bad,2))
    bad=copy.deepcopy(deltas[2]);bad["baseDigest"]="0"*64;denied(lambda:apply(expected[0],bad,2))
    denied(lambda:replay(anchors[1],[deltas[x] for x in range(2,18)],17,expected_anchor_digest=anchors[1]["digest"]))
    denied(lambda:replay(anchors[1],[],1,expected_anchor_digest="0"*64))
    checkpoint_bytes=sum(encoded_bytes(x) for x in anchors.values())
    require(delta_bytes+checkpoint_bytes<full_bytes,"expected storage reduction")
    print(json.dumps(dict(audit="combined-delta-checkpoint-codec",revisions=1024,persistedRevisions=MAX_REVISIONS,checkpointInterval=INTERVAL,checkpoints=len(anchors),maxReplayEvents=INTERVAL-1,deltaBytes=delta_bytes,checkpointBytes=checkpoint_bytes,fullSnapshotBytes=full_bytes,denials=4,exactReconstruction=True,extendedNativeSemanticReplay=False,durableExtendedWrites=False,releaseAdmission=False)))
    # Persist the same events in an isolated shadow, never the live authority.
    from . import history_shadow_rehearsal as shadow
    from .training_sync_control import control
    shadow.create()
    try:
        protocol=shadow.qualify_lock_protocol(t,o,owners[1][1],owners[2][0])
        print(json.dumps(dict(audit="combined-shadow-owner-lock-protocol",**protocol,releaseAdmission=False)))
        auth=lambda db:identity(t,o)
        shadow.seed(t,o,expected[0],auth)
        rival_t,rival_o=owners[1];rival_auth=lambda db:identity(rival_t,rival_o)
        shadow.seed(rival_t,rival_o,payload,rival_auth)
        def append_shadow(rev,**kw):
            return shadow.append(t,o,deltas[rev],"fixture-shadow-"+str(rev),auth,**kw)
        def fail_midway():raise Hold("fictional interruption")
        denied(lambda:append_shadow(2,test_interrupt=fail_midway))
        require(shadow.read(t,o,1,auth)==expected[0],"rolled back seed")
        denied(lambda:shadow.read(t,o,2,auth))
        denied(lambda:shadow.read(t,o,1,rival_auth))
        shadow_times=[]
        for rev in range(2,1025):
            start=perf_counter()
            if rev in (2,1024):
                with ThreadPoolExecutor(max_workers=4) as pool:rr=list(pool.map(lambda _:append_shadow(rev),range(4),timeout=60))
                require(rr.count("committed")==1 and rr.count("replay-noop")==3,"shadow concurrent receipt")
            else:require(append_shadow(rev)=="committed","shadow durable append")
            shadow_times.append(round((perf_counter()-start)*1000,2))
            if rev in (16,17,64,65,512,1024):
                at=1+((rev-1)//INTERVAL)*INTERVAL
                require(shadow.read(t,o,rev,auth)==replay(anchors[at],[deltas[x] for x in range(at+1,rev+1)],rev,expected_anchor_digest=anchors[at]["digest"]),"shadow restart readback")
        denied(lambda:shadow.append(t,o,deltas[2],"fixture-shadow-stale",auth))
        bad=copy.deepcopy(deltas[2]);bad["insert"]+="x"
        denied(lambda:shadow.append(t,o,bad,"fixture-shadow-2",auth))
        # Pause/resume checked against the existing control authority.
        # Account controls consume a distinct verified-owner projection.
        # Keep both existing authorization contracts intact; never accept
        # a session-shaped dictionary as an account-control identity.
        owner_identity=dict(tenant=rival_t,actor=rival_o,role="client",verified=True,fresh=True,online=True)
        denied(lambda:control(rival_t,rival_o,identity(rival_t,rival_o),"pause",fictional=True))
        denied(lambda:control(rival_t,rival_o,dict(owner_identity,actor=o),"pause",fictional=True))
        denied(lambda:control(rival_t,rival_o,dict(owner_identity,online=False),"pause",fictional=True))
        def control_guard(db):
            require(rival_auth(db)==identity(rival_t,rival_o),"fixture session changed")
        paused=control(rival_t,rival_o,owner_identity,"pause",fictional=True,session_guard=control_guard)
        require(paused["state"]=="paused","actual control pause")
        require(shadow.read(rival_t,rival_o,1,rival_auth)==payload,"paused read")
        denied(lambda:shadow.append(rival_t,rival_o,deltas[2],"fixture-shadow-paused",rival_auth))
        denied(lambda:control(rival_t,rival_o,owner_identity,"resume",expected=paused["revision"]-1,fictional=True,session_guard=control_guard))
        resumed=control(rival_t,rival_o,owner_identity,"resume",expected=paused["revision"],fictional=True,session_guard=control_guard)
        require(resumed["state"]=="not-paused" and resumed["revision"]==paused["revision"]+1,"actual control resume")
        require(shadow.read(rival_t,rival_o,1,rival_auth)==payload,"separate owner unchanged")
        with connect() as db:
            n=[db.execute("SELECT count(*) n FROM bfit_history_shadow."+table+" WHERE tenant=%s AND owner_id=%s",(t,o)).fetchone()["n"] for table in ("head","anchor","event")]
            require(n==[1,64,1023],"shadow exact inventory")
            storage=db.execute("SELECT sum(pg_total_relation_size(x)) AS bytes FROM (VALUES ('bfit_history_shadow.head'::regclass),('bfit_history_shadow.anchor'::regclass),('bfit_history_shadow.event'::regclass)) q(x)").fetchone()["bytes"]
        require(shadow.read(t,o,1024,auth)==prev,"final exact durable recovery")
        print(json.dumps(dict(audit="combined-durable-shadow-checkpoints",revisions=1024,checkpoints=n[1],events=n[2],replayNoops=6,rollback=True,ownerIsolation=True,pausedWriteDenied=True,controlIdentityDenials=3,staleResumeDenied=True,exactRecovery=True,storageBytes=int(storage),appendP95Ms=sorted(shadow_times)[int((len(shadow_times)-1)*.95)],activeAuthority=False,nativeSemanticReplay=False,releaseAdmission=False)))
        from .history_chain_integrity_rehearsal import run as verify_full_chain
        verify_full_chain(t,o,auth,anchors,deltas,prev)
        from .history_population_rehearsal import run_population
        run_population(expected[0],expected[1],expected[2])
        require(shadow.read(t,o,1024,auth)==prev and shadow.read(rival_t,rival_o,1,rival_auth)==payload,"population workload preserved long and rival history")
        from .history_logical_restore_rehearsal import run as logical_restore
        logical_restore(t,o,auth,anchors,deltas,prev)
        # Exact database-tool backup is a separate optional CI gate. The
        # ordinary scale rehearsal remains unchanged on runners without tools.
        if os.environ.get("BFIT_HISTORY_DATABASE_BACKUP")=="1":
            from .history_database_backup_rehearsal import run as database_backup
            from .history_chain_integrity_rehearsal import reference
            restored=database_backup(t,o,auth,reference(t,o,anchors,deltas),os.environ["BFIT_SYNTHETIC_DSN"])
            print(json.dumps(dict(audit="combined-history-database-backup",**restored)))

        require(shadow.read(rival_t,rival_o,1,rival_auth)==payload,"restore preserved rival")
        from .history_migration_rehearsal import run as migration_stage
        migration_stage(identity,packet(expected[-1],MAX_REVISIONS)[1])
    finally:shadow.drop()
    before=counts(t,o)
    def mixed(i):
        pair=owners[i%3];s,u=pair;start=perf_counter()
        if i%5==0:
            denied(lambda:read(s,u,who=identity(s,"fixture-scale-foreign")));kind="denied"
        else:
            result=read(s,u);require(result["record"]["payload"]==(expected[-1] if pair==owners[0] else payload),"owner export isolation");kind="exact"
        return kind,round((perf_counter()-start)*1000,2)
    with ThreadPoolExecutor(max_workers=6) as pool:results=list(pool.map(mixed,range(36),timeout=90))
    require(sum(k=="denied" for k,_ in results)==8 and sum(k=="exact" for k,_ in results)==28,"mixed load outcomes")
    require(counts(t,o)==before and read(t,o)==latest and counts(src_t,src_o)==source_counts and read(src_t,src_o)==source,"source and boundary history preserved")
    for s,u in owners[1:]:require(counts(s,u)==[1,9,9,1,0],"other owner unchanged")
    # Byte limit is validated before database writes. Exercise UTF-8, not just characters.
    oversized=[[KEY,json.dumps({"fictionalPadding":"é"*(LIMIT//2)},ensure_ascii=False)]]
    try:rows(oversized)
    except ValueError:pass
    else:raise AssertionError("byte limit not enforced")
    def distribution(v):
        v=sorted(v);return dict(p50Ms=v[(len(v)-1)//2],p95Ms=v[int((len(v)-1)*.95)],maxMs=v[-1])
    print(json.dumps(dict(audit="combined-bounded-scale",owners=3,tenants=2,historyRevisions=MAX_REVISIONS,manifestRows=before[1],distinctBlobs=before[2],concurrentMixedRequests=36,workerThreads=6,denied=8,exact=28,concurrentReplayNoops=6,revisionLimitHeld=True,utf8LimitHeld=True,originalActualHistoryExact=True,commitLatency=distribution(times),mixedReadLatency=distribution([ms for _,ms in results]),fullExportMs=export_ms,reviewedHistoryBytes=sum(sum(len(k.encode())+len(v.encode()) for k,v in p) for p in expected),latestPayloadBytes=sum(len(k.encode())+len(v.encode()) for k,v in expected[-1]),productionCapacity=False,nativeSemanticReplay=False,releaseAdmission=False),separators=(",",":")))
if __name__=="__main__":run()
