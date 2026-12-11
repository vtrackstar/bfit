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
from .history_delta_rehearsal import event as native_event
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
def port(anchor,events,final):
    # A dedicated format-transition event consumes the next shared revision;
    # never re-use a legacy digest as a mixed head or change command versions.
    old=validate(anchor)
    if old["advanced"]:raise ValueError("legacy anchor must be native only")
    base=validate(dict(old,generation=0,revision=2))
    legacy=dict(revision=1,digest=digest(old["native"]),rows=deepcopy(old["native"]))
    trans=dict(domain="mixed-format-transition",revision=2,baseDigest=legacy["digest"],nextDigest=raw_digest(base),state=base)
    out=[];a=base;source=old
    for e in events:
        next_source=reconstruct(source,e,expected_event_digest=raw_digest(e))
        b=validate(dict(a,revision=a["revision"]+1,native=deepcopy(next_source["native"]),advanced=deepcopy(next_source["advanced"])))
        n=dict(e,generation=0,revision=b["revision"],baseDigest=raw_digest(a),nextDigest=raw_digest(b))
        if e["domain"]=="native-delta":n["delta"]=native_event(a["native"],b["native"],b["revision"])
        if reconstruct(a,n,expected_event_digest=raw_digest(n))!=b:raise ValueError("port mismatch")
        out.append(n);a=b;source=next_source
    if source!=final or a["advanced"]!=final["advanced"] or a["native"]!=final["native"]:raise ValueError("history mismatch")
    return legacy,trans,out,a
def qualify_provider_storage(anchor,events,final):
    if os.environ.get("CI")!="true" or os.environ.get("BFIT_ADVANCED_PG17")!="1":raise ValueError("CI only")
    legacy,transition,items,target=port(anchor,events,final)
    batch="fixture-provider-mixed-batch"
    receipt=dict(batchId=batch,firstRevision=items[0]["revision"],finalRevision=items[-1]["revision"],eventDigests=[raw_digest(e) for e in items],baseDigest=items[0]["baseDigest"])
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
        db.execute("INSERT INTO bfit_account.identity(account_id,auth_subject) VALUES (%s,%s),(%s,%s)",(X,A,Y,B))
        for account in (X,Y):
            db.execute("INSERT INTO "+SCHEMA+".head(account_id,revision,digest) VALUES (%s,1,%s)",(account,legacy["digest"]))
            db.execute("INSERT INTO "+SCHEMA+".anchor(account_id,revision,digest,body) VALUES (%s,1,%s,%s)",(account,legacy["digest"],Jsonb(legacy)))
            db.execute("INSERT INTO "+SCHEMA+".consent VALUES (%s,true,1,1)",(account,))
        def head(account=X):return db.execute("SELECT revision,generation,digest FROM "+SCHEMA+".head WHERE account_id=%s",(account,)).fetchone()
        def read():
            h=head()
            a=db.execute("SELECT digest,body FROM "+SCHEMA+".anchor WHERE account_id=%s AND revision=1",(X,)).fetchone()
            if a!=(legacy["digest"],legacy) or digest(a[1]["rows"])!=a[0]:raise ValueError("legacy anchor")
            es=db.execute("SELECT revision,intent,base_digest,next_digest,fingerprint,body FROM "+SCHEMA+".event WHERE account_id=%s ORDER BY revision",(X,)).fetchall()
            if not es:return None
            current=None;batch_digests=[]
            for idx,(rev,i,bd,nd,fp,body) in enumerate(es):
                v=unwrap(body,fp)
                if idx==0:
                    if v!=transition or i!="fixture-format-transition" or (rev,bd,nd)!=(2,legacy["digest"],raw_digest(v["state"])):raise ValueError("transition")
                    current=validate(v["state"]);continue
                if set(v)!={"event","receipt"}:raise ValueError("event wrapper")
                e=v["event"];d=raw_digest(e);batch_digests.append(d)
                if (rev,i,bd,nd)!=(e["revision"],intent(e),e["baseDigest"],e["nextDigest"]):raise ValueError("event columns")
                current=reconstruct(current,e,expected_event_digest=d)
                if idx==len(es)-1:
                    if v["receipt"]!=receipt or batch_digests!=receipt["eventDigests"]:raise ValueError("batch receipt")
                elif v["receipt"] is not None:raise ValueError("early receipt")
            if h!=(current["revision"],0,raw_digest(current)):raise ValueError("head")
            return current
        def insert(i,e,payload):
            db.execute("INSERT INTO "+SCHEMA+".event(account_id,revision,intent,base_digest,next_digest,fingerprint,body) VALUES (%s,%s,%s,%s,%s,%s,%s)",(X,e["revision"],i,e["baseDigest"],e["nextDigest"],raw_digest(payload),Jsonb(wrap(payload))))
        def commit(fail=False):
            with db.transaction():
                db.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s,58241029))",(X,))
                if read()==target:return "exact-retry"
                if head()!=(1,0,legacy["digest"]):raise ValueError("legacy head changed")
                insert("fixture-format-transition",transition,transition)
                for idx,e in enumerate(items):
                    insert(intent(e),e,dict(event=e,receipt=receipt if idx==len(items)-1 else None))
                    if fail and idx==2:raise RuntimeError("interrupted port")
                if db.execute("UPDATE "+SCHEMA+".head SET revision=%s,digest=%s WHERE account_id=%s AND generation=0 AND revision=1 AND digest=%s",(target["revision"],raw_digest(target),X,legacy["digest"])).rowcount!=1:raise ValueError("CAS")
                if read()!=target:raise ValueError("readback")
                return "committed"
        db.execute("SET LOCAL ROLE bfit_training_writer")
        db.execute("SELECT set_config('bfit.training_subject',%s,true),set_config('bfit.training_account',%s,true)",(A,X))
        assert head(Y) is None and read() is None
        try:commit(True)
        except RuntimeError:pass
        else:raise AssertionError("interruption")
        assert head()==(1,0,legacy["digest"]) and read() is None
        assert commit()=="committed" and commit()=="exact-retry" and read()==target
        assert head(Y) is None
        db.execute("RESET ROLE")
        assert head(Y)==(1,0,legacy["digest"])
        assert db.execute("SELECT count(*) FROM "+SCHEMA+".event WHERE account_id=%s",(X,)).fetchone()[0]==len(items)+1
        # Tampering with a wrapper cannot survive the stored byte fingerprint.
        with db.transaction(force_rollback=True):
            db.execute("UPDATE "+SCHEMA+".event SET body=jsonb_set(body,'{raw}',to_jsonb('tampered'::text)) WHERE account_id=%s AND revision=3",(X,))
            try:read()
            except ValueError:pass
            else:raise AssertionError("tampered bytes")
        assert read()==target
    print("Provider table port: legacy anchor preserved, mixed transition and 11 exact events, embedded receipt, rollback, exact retry, RLS rival denied, tamper held; synthetic only")
