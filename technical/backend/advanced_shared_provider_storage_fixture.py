"""Rollback-only provider storage port. Existing head/anchor/event, no second
store. Never apply to hosted data: synthetic scope mapping and reviewed events
only; real auth, migration and every reader still require qualification."""
import json,os,hashlib
from copy import deepcopy
import psycopg
from psycopg.types.json import Jsonb
from .advanced_shared_pg17_fixture import DSN
from .advanced_shared_history_fixture import validate,reconstruct
from .nine_family_server_preflight import raw_digest
from .training_sync_snapshot import digest
from .history_delta_rehearsal import event as native_event, apply as native_apply
from .history_shadow_rehearsal import fingerprint as legacy_fingerprint
from .test_provider_sandbox_schema import MIGRATION,ENROLLMENT,A,B,X,Y

SCHEMA="bfit_training_candidate"
def encode(v):return json.dumps(v,ensure_ascii=False,separators=(",",":"),allow_nan=False)
def wrap(v):
    # JSONB object ordering is not an exact-byte encoding. Preserve raw JSON as
    # a string; SQL fingerprint binds the exact UTF-8 bytes.
    return dict(format="mixed-history-v1",raw=encode(v))
def unwrap(body,fingerprint):
    if not isinstance(body,dict) or set(body)!={"format","raw"} or body["format"]!="mixed-history-v1" or not isinstance(body["raw"],str):raise ValueError("format")
    raw=body["raw"]
    if len(raw.encode())>4*1024*1024 or hashlib.sha256(raw.encode()).hexdigest()!=fingerprint:raise ValueError("exact bytes")
    v=json.loads(raw)
    if encode(v)!=raw:raise ValueError("noncanonical bytes")
    return v
def port(anchor,events,final,*,preexisting_native=False,mapped_scope=None):
    # A dedicated format-transition event consumes the next shared revision;
    # never re-use a legacy digest as a mixed head or change command versions.
    old=validate(anchor)
    if old["advanced"]:raise ValueError("legacy anchor must be native only")
    legacy=dict(revision=1,digest=digest(old["native"]),rows=deepcopy(old["native"]))
    prefix=[]; prior=legacy["rows"]
    if preexisting_native:
        # Separate synthetic case: the reviewed native completion already
        # existed before the advanced workspace was introduced.
        native=[e for e in events if e["domain"]=="native-delta"]
        if len(native)!=1:raise ValueError("expected one native fixture")
        prior=native_apply(prior,native_event(prior,final["native"],2),2)
        prefix=[native_event(legacy["rows"],prior,2)]
    base=validate(dict(old,scope=mapped_scope or old["scope"],generation=0,revision=2+len(prefix),native=deepcopy(prior)))
    trans=dict(domain="mixed-format-transition",revision=base["revision"],baseDigest=digest(prior),nextDigest=raw_digest(base),state=base)
    out=[];a=base;source=old
    for e in events:
        next_source=reconstruct(source,e,expected_event_digest=raw_digest(e))
        if preexisting_native and e["domain"]=="native-delta":
            if next_source["native"]!=prior:raise ValueError("legacy mapping")
            source=next_source;continue
        b=validate(dict(a,revision=a["revision"]+1,native=deepcopy(prior if preexisting_native else next_source["native"]),advanced=deepcopy(next_source["advanced"])))
        n=dict(e,scope=a["scope"],generation=0,revision=b["revision"],baseDigest=raw_digest(a),nextDigest=raw_digest(b))
        if e["domain"]=="native-delta":n["delta"]=native_event(a["native"],b["native"],b["revision"])
        if reconstruct(a,n,expected_event_digest=raw_digest(n))!=b:raise ValueError("port mismatch")
        out.append(n);a=b;source=next_source
    if source!=final or a["advanced"]!=final["advanced"] or a["native"]!=final["native"]:raise ValueError("history mismatch")
    return legacy,prefix,trans,out,a
def qualify_provider_storage(anchor,events,final,*,preexisting_native=False,mapped=False):
    if os.environ.get("CI")!="true" or os.environ.get("BFIT_ADVANCED_PG17")!="1":raise ValueError("CI only")
    mapped_scope=None
    if mapped:
        from .advanced_shared_scope_binding_fixture import bind
        mapped_scope=bind(dict(account=X,subject=A,session=A,identityRevision=1,consentRevision=1,consentEpoch=1,generation=0,active=True,consentEnabled=True),fictional=True)["scope"]
    legacy,prefix,transition,items,target=port(anchor,events,final,preexisting_native=preexisting_native,mapped_scope=mapped_scope)
    legacy_head=(1+len(prefix),0,transition["baseDigest"])
    def seal(batch,es):
        if not es or len(es)>100:raise ValueError("batch bounds")
        return dict(batchId=batch,firstRevision=es[0]["revision"],finalRevision=es[-1]["revision"],eventDigests=[raw_digest(e) for e in es],baseDigest=es[0]["baseDigest"])
    first,second=items[:5],items[5:]
    r1=seal("fixture-provider-mixed-one",first);r2=seal("fixture-provider-mixed-two",second)
    middle=transition["state"]
    for e in first:middle=reconstruct(middle,e,expected_event_digest=raw_digest(e))
    def intent(e):return "fixture-mixed-"+e["domain"]+":"+ (e["command"]["id"] if e["domain"]=="advanced-command" else e["intent"])
    with psycopg.connect(DSN) as db,db.transaction(force_rollback=True):
        if db.info.dbname!="bfit_synthetic" or db.info.host not in ("127.0.0.1","::1"):raise ValueError("isolated only")
        db.execute("SET LOCAL statement_timeout='10s'")
        for role in ("anon","authenticated","service_role"):db.execute("CREATE ROLE "+role+" NOLOGIN")
        db.execute("CREATE SCHEMA auth")
        db.execute("CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULL::uuid $$")
        db.execute("CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT '{}'::jsonb $$")
        db.execute(MIGRATION.read_text());db.execute(ENROLLMENT.read_text())
        root=MIGRATION.parents[2]/"candidates"
        db.execute((root/"history_storage_candidate.sql").read_text());db.execute((root/"history_writer_role_candidate.sql").read_text())
        for name in ("history_initial_role_candidate.sql","history_reader_role_candidate.sql","history_control_role_candidate.sql","history_erasure_role_candidate.sql"):
            db.execute((root/name).read_text())
        db.execute("INSERT INTO bfit_account.identity(account_id,auth_subject) VALUES (%s,%s),(%s,%s)",(X,A,Y,B))
        for account in (X,Y):
            db.execute("INSERT INTO "+SCHEMA+".head(account_id,revision,digest) VALUES (%s,%s,%s)",(account,legacy_head[0],legacy_head[2]))
            db.execute("INSERT INTO "+SCHEMA+".anchor(account_id,revision,digest,body) VALUES (%s,1,%s,%s)",(account,legacy["digest"],Jsonb(legacy)))
            db.execute("INSERT INTO "+SCHEMA+".consent VALUES (%s,true,1,1)",(account,))
            db.execute("INSERT INTO "+SCHEMA+".initial_receipt(account_id,intent,fingerprint,digest,revision) VALUES (%s,%s,%s,%s,1)",(account,"fixture-native-initial",raw_digest(legacy),legacy["digest"]))
            for e in prefix:
                db.execute("INSERT INTO "+SCHEMA+".event VALUES (%s,%s,%s,%s,%s,%s,%s)",(account,e["revision"],"fixture-legacy-native",e["baseDigest"],e["nextDigest"],legacy_fingerprint(e),Jsonb(e)))
        def head(account=X):return db.execute("SELECT revision,generation,digest FROM "+SCHEMA+".head WHERE account_id=%s",(account,)).fetchone()
        if mapped:
            import subprocess
            from pathlib import Path
            db.execute("SET LOCAL ROLE bfit_training_reader")
            db.execute("SELECT set_config('bfit.training_subject',%s,true),set_config('bfit.training_account',%s,true)",(A,X))
            inv=dict(account=X,subject=A,head=dict(zip(("revision","generation","digest"),head())),anchors=[dict(zip(("revision","digest","body"),r)) for r in db.execute("SELECT revision,digest,body FROM "+SCHEMA+".anchor WHERE account_id=%s ORDER BY revision",(X,))],events=[dict(zip(("revision","intent","baseDigest","nextDigest","fingerprint","body"),r)) for r in db.execute("SELECT revision,intent,base_digest,next_digest,fingerprint,body FROM "+SCHEMA+".event WHERE account_id=%s ORDER BY revision",(X,))])
            script=Path(__file__).resolve().parents[1]/"provider-sandbox/check-portable-mixed-transition.fixture.mjs"
            subprocess.run(["node",str(script)],input=json.dumps(dict(inventory=inv,expected=transition,commands=[e["command"] for e in first],expectedFinal=raw_digest(middle))),text=True,timeout=30,check=True)
            db.execute("RESET ROLE")
            assert head()==legacy_head
            from .advanced_shared_portable_transition_sql_fixture import qualify_transition
            qualify_transition(db,inv,[e["command"] for e in first],target["scope"])
            assert head()==legacy_head
        def read():
            h=head()
            a=db.execute("SELECT digest,body FROM "+SCHEMA+".anchor WHERE account_id=%s AND revision=1",(X,)).fetchone()
            if a!=(legacy["digest"],legacy) or digest(a[1]["rows"])!=a[0]:raise ValueError("legacy anchor")
            es=db.execute("SELECT revision,intent,base_digest,next_digest,fingerprint,body FROM "+SCHEMA+".event WHERE account_id=%s ORDER BY revision",(X,)).fetchall()
            if len(es)<len(prefix) or len(es)>401+len(prefix):raise ValueError("history bound")
            prior=a[1]["rows"]
            for expected,(rev,i,bd,nd,fp,body) in zip(prefix,es):
                if body!=expected or (rev,i,bd,nd,fp)!=(expected["revision"],"fixture-legacy-native",expected["baseDigest"],expected["nextDigest"],legacy_fingerprint(body)):raise ValueError("legacy prefix")
                prior=native_apply(prior,body,rev)
            if digest(prior)!=legacy_head[2]:raise ValueError("legacy digest")
            if len(es)==len(prefix):
                if h!=legacy_head:raise ValueError("legacy head")
                return None,{}
            current=None;batch_events=[];receipts={}
            for idx,(rev,i,bd,nd,fp,body) in enumerate(es[len(prefix):]):
                v=unwrap(body,fp)
                if idx==0:
                    if v!=transition or i!="fixture-format-transition" or (rev,bd,nd)!=(legacy_head[0]+1,digest(prior),raw_digest(v["state"])) or v["state"]["native"]!=prior:raise ValueError("transition")
                    current=validate(v["state"]);continue
                if set(v)!={"event","receipt"}:raise ValueError("event wrapper")
                e=v["event"];d=raw_digest(e);batch_events.append(e)
                if (rev,i,bd,nd)!=(e["revision"],intent(e),e["baseDigest"],e["nextDigest"]):raise ValueError("event columns")
                current=reconstruct(current,e,expected_event_digest=d)
                r=v["receipt"]
                if r is not None:
                    if not isinstance(r,dict) or not isinstance(r.get("batchId"),str) or not r["batchId"].startswith("fixture-provider-") or len(r["batchId"])>100 or r["batchId"] in receipts or r!=seal(r["batchId"],batch_events):raise ValueError("batch receipt")
                    receipts[r["batchId"]]=r;batch_events=[]
            if batch_events or not receipts or h!=(current["revision"],0,raw_digest(current)):raise ValueError("head or incomplete batch")
            return current,receipts
        def insert(i,e,payload):
            db.execute("INSERT INTO "+SCHEMA+".event(account_id,revision,intent,base_digest,next_digest,fingerprint,body) VALUES (%s,%s,%s,%s,%s,%s,%s)",(X,e["revision"],i,e["baseDigest"],e["nextDigest"],raw_digest(payload),Jsonb(wrap(payload))))
        def control():
            # The existing account lifecycle controller takes this same account
            # advisory lock. No writer grant to change consent or identity.
            role=db.execute("SELECT current_user,current_setting('bfit.training_subject',true),current_setting('bfit.training_account',true)").fetchone()
            if role!=("bfit_training_writer",A,X):raise ValueError("bound writer")
            i=db.execute("SELECT account_id::text,auth_subject::text,lifecycle,revision FROM bfit_account.identity WHERE account_id=%s",(X,)).fetchone()
            cv=db.execute("SELECT enabled,revision,epoch FROM "+SCHEMA+".consent WHERE account_id=%s",(X,)).fetchone()
            if i!=(X,A,"active",1) or cv!=(True,1,1):raise ValueError("current consent or identity")
            return i,cv
        def commit(es,r,fail=False):
            with db.transaction():
                db.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s,58241029))",(X,))
                authority=control()
                if r!=seal(r["batchId"],es):raise ValueError("batch binding")
                current,receipts=read()
                if r["batchId"] in receipts:
                    if receipts[r["batchId"]]!=r:raise ValueError("changed retry")
                    return "exact-retry"
                original=head()
                if current is None:
                    if original!=legacy_head:raise ValueError("legacy head changed")
                    current=transition["state"]
                    insert("fixture-format-transition",transition,transition)
                candidate=current
                for e in es:candidate=reconstruct(candidate,e,expected_event_digest=raw_digest(e))
                for idx,e in enumerate(es):
                    insert(intent(e),e,dict(event=e,receipt=r if idx==len(es)-1 else None))
                    if fail and idx==2:raise RuntimeError("interrupted port")
                if db.execute("UPDATE "+SCHEMA+".head SET revision=%s,digest=%s WHERE account_id=%s AND generation=%s AND revision=%s AND digest=%s",(candidate["revision"],raw_digest(candidate),X,original[1],original[0],original[2])).rowcount!=1:raise ValueError("CAS")
                saved,actual=read()
                if saved!=candidate or actual!={**receipts,r["batchId"]:r} or control()!=authority:raise ValueError("readback or authority")
                return "committed"
        db.execute("SET LOCAL ROLE bfit_training_writer")
        db.execute("SELECT set_config('bfit.training_subject',%s,true),set_config('bfit.training_account',%s,true)",(A,X))
        assert head(Y) is None and read()==(None,{})
        def deny(fn,typ=ValueError):
            try:fn()
            except typ:return
            raise AssertionError("expected denial")
        # Exercise the actual provider-shaped identity/consent rows, not a
        # parallel mock account table. Changes are rolled back in savepoints.
        for table,assignment in (("bfit_account.identity","lifecycle='paused'"),("bfit_account.identity","revision=2"),(SCHEMA+".consent","enabled=false"),(SCHEMA+".consent","revision=2"),(SCHEMA+".consent","epoch=2")):
            with db.transaction(force_rollback=True):
                db.execute("RESET ROLE")
                db.execute("UPDATE "+table+" SET "+assignment+" WHERE account_id=%s",(X,))
                db.execute("SET LOCAL ROLE bfit_training_writer")
                deny(lambda:commit(first,r1))
        with db.transaction(force_rollback=True):
            db.execute("SELECT set_config('bfit.training_subject',%s,true)",(B,))
            deny(lambda:commit(first,r1))
        deny(lambda:commit(first,r1,True),RuntimeError)
        assert head()==legacy_head and read()==(None,{})
        assert commit(first,r1)=="committed" and read()==(middle,{r1["batchId"]:r1})
        deny(lambda:commit(second,r2,True),RuntimeError)
        assert read()==(middle,{r1["batchId"]:r1})
        assert commit(second,r2)=="committed" and read()==(target,{r1["batchId"]:r1,r2["batchId"]:r2})
        assert commit(first,r1)==commit(second,r2)=="exact-retry"
        with db.transaction(force_rollback=True):
            db.execute("RESET ROLE")
            db.execute("UPDATE "+SCHEMA+".consent SET enabled=false WHERE account_id=%s",(X,))
            db.execute("SET LOCAL ROLE bfit_training_writer")
            deny(lambda:commit(first,r1))
        deny(lambda:commit(first[:-1],seal(r1["batchId"],first[:-1])))
        deny(lambda:commit(first,seal("fixture-provider-new-id",first)))
        deny(lambda:commit(second,{**r2,"baseDigest":"0"*64}))
        assert head(Y) is None
        db.execute("RESET ROLE")
        assert head(Y)==legacy_head
        assert db.execute("SELECT count(*) FROM "+SCHEMA+".event WHERE account_id=%s",(X,)).fetchone()[0]==len(items)+1+len(prefix)
        for expected in prefix:
            saved=db.execute("SELECT body,fingerprint FROM "+SCHEMA+".event WHERE account_id=%s AND revision=%s",(X,expected["revision"])).fetchone()
            assert saved==(expected,legacy_fingerprint(expected))
            with db.transaction(force_rollback=True):
                db.execute("UPDATE "+SCHEMA+".event SET fingerprint=%s WHERE account_id=%s AND revision=%s",("0"*64,X,expected["revision"]))
                deny(read)
        # Tampering with a wrapper cannot survive the stored byte fingerprint.
        with db.transaction(force_rollback=True):
            db.execute("UPDATE "+SCHEMA+".event SET body=jsonb_set(body,'{raw}',to_jsonb('tampered'::text)) WHERE account_id=%s AND revision=3",(X,))
            try:read()
            except ValueError:pass
            else:raise AssertionError("tampered bytes")
        assert read()==(target,{r1["batchId"]:r1,r2["batchId"]:r2})
        with db.transaction(force_rollback=True):
            db.execute("DELETE FROM "+SCHEMA+".event WHERE account_id=%s AND revision=%s",(X,target["revision"]))
            deny(read)
        assert read()==(target,{r1["batchId"]:r1,r2["batchId"]:r2})
        from .advanced_shared_provider_lifecycle_fixture import qualify_reader,qualify_erasure
        receipts={r1["batchId"]:r1,r2["batchId"]:r2}
        from .advanced_shared_provider_head_loader_fixture import load, candidate_bytes
        db.execute("SET LOCAL ROLE bfit_training_reader")
        def load_head():
            return load(db,account=X,subject=A,scope=target["scope"],fictional=True)
        def independent_read():
            snap,rs=load_head()
            return json.loads(snap["stateRaw"]),rs
        snap,rs=load_head()
        assert snap==dict(account=X,subject=A,generation=target["generation"],revision=target["revision"],digest=raw_digest(target),stateRaw=encode(target)) and rs==receipts
        deny(lambda:load(db,account=Y,subject=B,scope=target["scope"],fictional=True))
        deny(lambda:load(db,account=X,subject=A,scope={**target["scope"],"subject":"fixture-other"},fictional=True))
        deny(lambda:load(db,account=X,subject=A,scope=target["scope"]))
        for statement,params in (
            ("UPDATE "+SCHEMA+".event SET fingerprint=%s WHERE account_id=%s AND revision=2",("0"*64,X)),
            ("DELETE FROM "+SCHEMA+".event WHERE account_id=%s AND revision=%s",(X,target["revision"])),
            ("UPDATE "+SCHEMA+".head SET digest=%s WHERE account_id=%s",("0"*64,X)),
        ):
            with db.transaction(force_rollback=True):
                db.execute("RESET ROLE");db.execute(statement,params)
                db.execute("SET LOCAL ROLE bfit_training_reader");deny(load_head)
        assert independent_read()==(target,receipts)
        import subprocess
        from pathlib import Path
        inventory=dict(account=X,subject=A,scope=target["scope"],head=dict(zip(("revision","generation","digest"),head())),anchors=[dict(zip(("revision","digest","body"),r)) for r in db.execute("SELECT revision,digest,body FROM "+SCHEMA+".anchor WHERE account_id=%s ORDER BY revision",(X,))],events=[dict(zip(("revision","intent","baseDigest","nextDigest","fingerprint","body"),r)) for r in db.execute("SELECT revision,intent,base_digest,next_digest,fingerprint,body FROM "+SCHEMA+".event WHERE account_id=%s ORDER BY revision",(X,))])
        portable=Path(__file__).resolve().parents[1]/"provider-sandbox/check-portable-mixed-head.fixture.mjs"
        subprocess.run(["node",str(portable)],input=json.dumps(dict(inventory=inventory,expected=dict(snapshot=snap,receipts=rs))),text=True,timeout=40,check=True)
        if mapped:
            import subprocess
            from pathlib import Path
            harness=Path(__file__).resolve().parents[1]/"provider-sandbox/check-loaded-mixed-workout-review.fixture.mjs"
            reviewed=json.loads(subprocess.check_output(["node",str(harness)],input=json.dumps(snap),text=True,timeout=40))
            assert independent_read()==(target,receipts)
            from .advanced_shared_provider_append_fixture import install_session,qualify_append
            db.execute("RESET ROLE")
            install_session(db)
            from .advanced_shared_inventory_transport_fixture import qualify_inventory
            qualify_inventory(db,snap)
            from .advanced_shared_portable_sql_append_fixture import qualify_sql_append
            qualify_sql_append(db,snap,reviewed["review"],reviewed["commandsRaw"],target["scope"])
            db.execute("SET LOCAL ROLE bfit_training_writer")
            qualify_append(db,snap,reviewed["review"],reviewed["commandsRaw"],target["scope"])
            db.execute("SET LOCAL ROLE bfit_training_reader")
            assert independent_read()==(target,receipts)
        qualify_reader(db,read=independent_read,head=head,legacy=legacy,target=target,receipts=receipts)
        db.execute("RESET ROLE")
        if mapped:
            from .advanced_shared_operator_erasure_fixture import qualify_operator_erasure
            qualify_operator_erasure(db)
        qualify_erasure(db,head=head,read=read,target=target,receipts=receipts,legacy_head=legacy_head)
    print("Provider table port: legacy revisions",legacy_head[0],";",len(items),"mixed events across two batches; prior receipt retry, both interruptions rolled back, changed retry denied, RLS rival denied, tamper and missing tail held; synthetic only")
