"""Dedicated isolated PostgreSQL fixture, actual browser source/worker.
Never run against a hosted database. Committed synthetic rows stay inside the
ephemeral CI service; no cleanup of any external database or credentials.
"""
import os,secrets,json,sys,sqlite3,tempfile
from uuid import uuid4
import psycopg
from psycopg import sql
from psycopg.rows import dict_row
from .store import connect
from .test_provider_enrollment_session_candidate import A,B,S,ROOT
from .customer_control_executor import HOLD,GUC,execute_customer_control
from .customer_native_review_worker import create_fixture_worker
from .customer_service_candidate import create_customer_service
from .customer_confirmation_store import ConfirmationStore
from .customer_initial_link_review import raw
from .customer_native_replay_review import sha
from .customer_history_executor import execute_customer_history
from .customer_receipt_executor import execute_customer_receipt

def main():
    assert os.environ.get("CI")=="true" and os.environ.get("BFIT_CUSTOMER_SUBSET_SQL")=="1"
    assert os.environ.get("BFIT_SYNTHETIC_DSN")=="postgresql://bfit_fixture:local_fixture_only@127.0.0.1:5432/bfit_synthetic"
    packet=json.loads(sys.stdin.buffer.read(9000000))
    assert "increment" in packet and packet["proof"]["subject"]==A
    roles={"control":"bfit_customer_control_gateway","writer":"bfit_customer_native_write_gateway","history":"bfit_customer_history_gateway","receipt":"bfit_customer_receipt_gateway"}
    passwords={k:secrets.token_hex(32) for k in roles}
    with connect() as db:
        assert db.execute("SELECT current_database() AS name").fetchone()["name"]=="bfit_synthetic"
        assert db.execute("SELECT to_regnamespace('bfit_account') IS NULL AS empty").fetchone()["empty"]
        with db.transaction():
            db.execute("CREATE ROLE anon NOLOGIN")
            db.execute("CREATE ROLE authenticated NOLOGIN")
            # Model the existing Supabase API role in this disposable database;
            # dormant state SQL explicitly revokes it and checks its privileges.
            db.execute("CREATE ROLE authenticator NOLOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB NOREPLICATION")
            db.execute("CREATE ROLE service_role NOLOGIN BYPASSRLS")
            db.execute("CREATE SCHEMA auth")
            db.execute("""CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE
              AS $test$ SELECT coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $test$""")
            db.execute("""CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
              AS $test$ SELECT (auth.jwt()->>'sub')::uuid $test$""")
            db.execute("CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,role text,email_confirmed_at timestamptz,is_anonymous boolean,deleted_at timestamptz,banned_until timestamptz)")
            db.execute("CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES auth.users(id),not_after timestamptz)")
            db.execute((ROOT/"20261208000100_account_identity.sql").read_text())
            db.execute("CREATE TABLE bfit_account.qa_native_subject(subject uuid PRIMARY KEY)")
            db.execute("INSERT INTO auth.users VALUES (%s,'fixture-customer@example.invalid','authenticated',now(),false,NULL,NULL),(%s,'bfit-qa-test@example.com','authenticated',now(),false,NULL,NULL)",(A,B))
            db.execute("INSERT INTO auth.sessions VALUES (%s,%s,NULL)",(S,A))
            db.execute((ROOT/"20261208000200_account_enrollment.sql").read_text())
            db.execute("CREATE ROLE bfit_training_controller NOLOGIN NOINHERIT NOBYPASSRLS")
            db.execute("CREATE SCHEMA bfit_training_candidate")
            db.execute("CREATE TABLE bfit_training_candidate.consent(account_id uuid PRIMARY KEY REFERENCES bfit_account.identity,enabled boolean NOT NULL DEFAULT false,revision bigint NOT NULL,epoch bigint NOT NULL)")
            db.execute("ALTER TABLE bfit_training_candidate.consent ENABLE ROW LEVEL SECURITY")
            db.execute("ALTER TABLE bfit_training_candidate.consent FORCE ROW LEVEL SECURITY")
            db.execute("REVOKE ALL ON bfit_training_candidate.consent FROM PUBLIC,anon,authenticated,service_role")
            db.execute("GRANT USAGE ON SCHEMA bfit_account,bfit_training_candidate TO bfit_training_controller")
            db.execute("GRANT SELECT(account_id,auth_subject,lifecycle,revision),UPDATE(lifecycle,revision) ON bfit_account.identity TO bfit_training_controller")
            db.execute("GRANT SELECT,INSERT(account_id,enabled,revision,epoch),UPDATE(enabled,revision,epoch) ON bfit_training_candidate.consent TO bfit_training_controller")
            identity_pred="auth_subject=nullif(current_setting('bfit.training_subject',true),'')::uuid AND account_id=nullif(current_setting('bfit.training_account',true),'')::uuid"
            db.execute("CREATE POLICY controller_identity_read ON bfit_account.identity FOR SELECT TO bfit_training_controller USING ("+identity_pred+")")
            db.execute("CREATE POLICY controller_identity_update ON bfit_account.identity FOR UPDATE TO bfit_training_controller USING ("+identity_pred+") WITH CHECK ("+identity_pred+")")
            consent_pred="account_id=nullif(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=consent.account_id AND i.auth_subject=nullif(current_setting('bfit.training_subject',true),'')::uuid)"
            db.execute("CREATE POLICY controller_consent_read ON bfit_training_candidate.consent FOR SELECT TO bfit_training_controller USING ("+consent_pred+")")
            db.execute("CREATE POLICY controller_consent_update ON bfit_training_candidate.consent FOR UPDATE TO bfit_training_controller USING ("+consent_pred+") WITH CHECK ("+consent_pred+")")
            db.execute("CREATE POLICY controller_consent_initialize ON bfit_training_candidate.consent FOR INSERT TO bfit_training_controller WITH CHECK ("+consent_pred+" AND enabled IS FALSE AND revision=0 AND epoch=1 AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=consent.account_id AND i.lifecycle='active' AND i.revision=1))")
            db.execute("CREATE ROLE bfit_training_linker NOLOGIN NOINHERIT NOBYPASSRLS")
            db.execute("GRANT USAGE ON SCHEMA bfit_account,bfit_training_candidate TO bfit_training_linker")
            db.execute("GRANT SELECT(account_id,auth_subject,lifecycle,revision) ON bfit_account.identity TO bfit_training_linker")
            db.execute("CREATE POLICY linker_identity_read ON bfit_account.identity FOR SELECT TO bfit_training_linker USING ("+identity_pred+")")
            db.execute("GRANT SELECT ON bfit_training_candidate.consent TO bfit_training_linker")
            db.execute("CREATE POLICY linker_consent_read ON bfit_training_candidate.consent FOR SELECT TO bfit_training_linker USING ("+consent_pred+")")
            db.execute("CREATE TABLE bfit_training_candidate.head(account_id uuid PRIMARY KEY REFERENCES bfit_account.identity,revision bigint NOT NULL CHECK(revision>=1),generation bigint NOT NULL DEFAULT 0 CHECK(generation>=0),digest text NOT NULL)")
            db.execute("CREATE TABLE bfit_training_candidate.anchor(account_id uuid REFERENCES bfit_training_candidate.head,revision bigint NOT NULL,digest text NOT NULL,body jsonb NOT NULL,event_revision bigint,PRIMARY KEY(account_id,revision))")
            db.execute("CREATE TABLE bfit_training_candidate.initial_receipt(account_id uuid PRIMARY KEY REFERENCES bfit_training_candidate.head,revision bigint NOT NULL DEFAULT 1 CHECK(revision=1),intent text NOT NULL,fingerprint text NOT NULL,digest text NOT NULL,FOREIGN KEY(account_id,revision) REFERENCES bfit_training_candidate.anchor)")
            for table in ("head","anchor","initial_receipt"):
                name="bfit_training_candidate."+table
                db.execute("ALTER TABLE "+name+" ENABLE ROW LEVEL SECURITY")
                db.execute("ALTER TABLE "+name+" FORCE ROW LEVEL SECURITY")
                db.execute("REVOKE ALL ON "+name+" FROM PUBLIC,anon,authenticated,service_role")
                db.execute("GRANT SELECT,INSERT ON "+name+" TO bfit_training_linker")
                pred=consent_pred.replace("consent.account_id",table+".account_id")
                db.execute("CREATE POLICY linker_read ON "+name+" FOR SELECT TO bfit_training_linker USING ("+pred+(" AND revision=1" if table=="anchor" else "")+")")
                db.execute("CREATE POLICY linker_insert ON "+name+" FOR INSERT TO bfit_training_linker WITH CHECK ("+pred+" AND revision=1"+(" AND generation=0" if table=="head" else "")+")")
            db.execute("CREATE ROLE bfit_training_writer NOLOGIN NOINHERIT NOBYPASSRLS")
            db.execute("GRANT USAGE ON SCHEMA bfit_account,bfit_training_candidate TO bfit_training_writer")
            db.execute("GRANT SELECT(account_id,auth_subject,lifecycle,revision) ON bfit_account.identity TO bfit_training_writer")
            db.execute("CREATE POLICY writer_identity_read ON bfit_account.identity FOR SELECT TO bfit_training_writer USING ("+identity_pred+")")
            db.execute("CREATE TABLE bfit_training_candidate.event(account_id uuid REFERENCES bfit_training_candidate.head,revision bigint NOT NULL CHECK(revision>=2),intent text NOT NULL,base_digest text NOT NULL,next_digest text NOT NULL,fingerprint text NOT NULL,body jsonb NOT NULL,PRIMARY KEY(account_id,revision),UNIQUE(account_id,intent))")
            db.execute("ALTER TABLE bfit_training_candidate.event ADD UNIQUE(account_id,revision,next_digest)")
            db.execute("ALTER TABLE bfit_training_candidate.anchor ADD FOREIGN KEY(account_id,event_revision,digest) REFERENCES bfit_training_candidate.event(account_id,revision,next_digest)")
            db.execute("ALTER TABLE bfit_training_candidate.event ENABLE ROW LEVEL SECURITY")
            db.execute("ALTER TABLE bfit_training_candidate.event FORCE ROW LEVEL SECURITY")
            db.execute("REVOKE ALL ON bfit_training_candidate.event FROM PUBLIC,anon,authenticated,service_role")
            db.execute("GRANT SELECT ON bfit_training_candidate.consent,bfit_training_candidate.head,bfit_training_candidate.anchor,bfit_training_candidate.event TO bfit_training_writer")
            db.execute("GRANT INSERT ON bfit_training_candidate.event,bfit_training_candidate.anchor TO bfit_training_writer")
            db.execute("GRANT UPDATE(revision,digest) ON bfit_training_candidate.head TO bfit_training_writer")
            for table in ("consent","head","anchor","event"):
                name="bfit_training_candidate."+table
                pred=consent_pred.replace("consent.account_id",table+".account_id")
                db.execute("CREATE POLICY writer_read ON "+name+" FOR SELECT TO bfit_training_writer USING ("+pred+")")
                if table in ("anchor","event"):db.execute("CREATE POLICY writer_insert ON "+name+" FOR INSERT TO bfit_training_writer WITH CHECK ("+pred+")")
                if table=="head":db.execute("CREATE POLICY writer_update ON "+name+" FOR UPDATE TO bfit_training_writer USING ("+pred+") WITH CHECK ("+pred+")")
            import runpy
            bundle=runpy.run_path(str(ROOT.parents[1]/"build-customer-disabled-deployment.py"))["build"]()
            db.execute(bundle)
            assert db.execute("SELECT enabled FROM bfit_account.customer_release_gate WHERE singleton").fetchone()["enabled"] is False
            print("BFIT_CUSTOMER_DISABLED_DEPLOYMENT_BUNDLE_PASS; customer_gate=false; hosted_shape_fk=true; no_api_grants=true")
            # Use the exact installed private storage schema for the Deno service.
            if os.environ.get("BFIT_DIRECT_EDGE_SERVICE_RUNTIME")=="deno":
                state_sql=(ROOT.parents[1]/"customer-hosted-state-dormant-candidate.sql").read_text()
                db.execute(state_sql.replace("BEGIN;", "", 1).rsplit("COMMIT;",1)[0])
                roles["state"]="bfit_customer_state_gateway"
                passwords["state"]=secrets.token_hex(32)
            for k,role in roles.items():
                login="bfit_customer_state_login" if k=="state" else "bfit_lane_fixture_"+k
                db.execute(sql.SQL("CREATE ROLE {} LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD {}").format(sql.Identifier(login),sql.Literal(passwords[k])))
                db.execute(sql.SQL("GRANT {} TO {} WITH INHERIT FALSE, SET TRUE").format(sql.Identifier(role),sql.Identifier(login)))
        def connection(k):
            assert k in roles
            login="bfit_customer_state_login" if k=="state" else "bfit_lane_fixture_"+k
            con=psycopg.connect(host="127.0.0.1",hostaddr="127.0.0.1",port=5432,dbname="bfit_synthetic",user=login,password=passwords[k],row_factory=dict_row,autocommit=True)
            if con.execute("SELECT session_user=%s AS ok",(login,)).fetchone()["ok"] is not True:
                con.close();raise AssertionError("fixture login mismatch")
            return con
        t=db.execute("SELECT floor(extract(epoch FROM clock_timestamp()))::bigint AS n").fetchone()["n"]
        c=dict(sub=A,session_id=S,iss="https://plymigufepnnlzgybpuh.supabase.co/auth/v1",aud="authenticated",role="authenticated",is_anonymous=False,iat=t-1,exp=t+240)
        ref="a"*64
        account=None
        store_dir=tempfile.TemporaryDirectory(prefix="bfit-confirmation-fixture-")
        confirmation_db=sqlite3.connect(os.path.join(store_dir.name,"confirmations.sqlite"),isolation_level=None)
        confirmations=ConfirmationStore(confirmation_db)
        opened=[]
        def resolve(token):
            return {"account":account,"claims":c} if token==ref else None
        def consume(ticket,binding):
            return confirmations.consume(ticket,binding)
        def open_lane(k):
            con=connection(k);opened.append(con);return con
        def make_service(clock):
            native,transition=create_fixture_worker(clock)
            return create_customer_service(enabled=True,resolve_session=resolve,consume_confirmation=consume,connect_lane=open_lane,review_native=native,review_transition=transition)
        def confirmed(payload):
            ticket=confirmations.issue({"sessionRef":ref,"subject":A,"session":S,"account":account,"operation":payload["operation"],"requestDigest":sha(raw(payload))},explicit=True)
            return dict(payload,confirmation=ticket)
        def call(service,payload):
            return service(ref,raw(payload))
        service=make_service(packet["fixtureClock"])
        assert call(service,confirmed({"operation":"enroll","explicit":True}))==HOLD
        db.execute("UPDATE bfit_account.customer_release_gate SET enabled=true")
        enrolled=call(service,confirmed({"operation":"enroll","explicit":True}))
        assert enrolled["status"]=="account-ready"
        account=enrolled["accountId"];state=enrolled["consent"]
        enabled=call(service,confirmed(dict(operation="enable-sync",account=account,identityRevision=state["identityRevision"],consentRevision=state["consentRevision"],epoch=state["epoch"],explicit=True)))
        assert enabled["enabled"] is True
        def request(source,proof,operation,**extra):
            return dict(operation=operation,account=account,request=str(uuid4()),identityRevision=enabled["identityRevision"],consentRevision=enabled["consentRevision"],epoch=enabled["epoch"],sourceRevision=proof["sourceRevision"],sourceDigest=proof["sourceDigest"],nextDigest=proof["nextDigest"],explicit=True,source=raw(source),**extra)
        proof=packet["proof"]
        first=request(packet["snapshot"],proof,"initial-link")
        receipt=dict(operation="initial-receipt",account=account,request=first["request"],nextDigest=proof["nextDigest"])
        assert call(service,receipt)==HOLD
        confirmed_first=confirmed(first)
        committed=call(service,confirmed_first)
        assert committed==dict(status="committed",revision=1,digest=proof["nextDigest"],releaseAdmission=False)
        assert call(service,confirmed_first)==HOLD
        assert call(service,receipt)==dict(committed,status="receipt-verified")
        following=packet["increment"];next_proof=following["proof"]
        svc2=make_service(following["fixtureClock"])
        inc=request(following["snapshot"],next_proof,"increment",baseRevision=1,baseDigest=proof["nextDigest"])
        inc_receipt=dict(operation="increment-receipt",account=account,request=inc["request"],baseRevision=1,baseDigest=proof["nextDigest"],nextDigest=next_proof["nextDigest"],sourceDigest=next_proof["sourceDigest"])
        assert call(svc2,inc_receipt)==HOLD
        done=call(svc2,confirmed(inc))
        assert done==dict(status="committed",revision=2,digest=next_proof["nextDigest"],releaseAdmission=False)
        assert call(svc2,inc_receipt)==dict(done,status="receipt-verified")
        history_cmd={"claims":c,"account":account}
        with connection("history") as h,connection("receipt") as rr:
            recovered=execute_customer_history(h,history_cmd)
            assert recovered["rows"]==json.loads(next_proof["nextRaw"]) and recovered["revision"]==2
            assert execute_customer_history(rr,history_cmd)==HOLD
            assert execute_customer_receipt(h,{"claims":c,"name":"initial-receipt","args":[account,first["request"],proof["nextDigest"]]})==HOLD
            for conn in (h,rr):
                assert all(not conn.execute("SELECT current_setting(%s,true) AS v",(k,)).fetchone()["v"] for k in GUC)
        for k in roles:
            with connection(k) as con:
                assert con.execute("SELECT current_user=session_user AS ok").fetchone()["ok"]
                for name in ("bfit_training_candidate.head","bfit_training_candidate.event","bfit_account.identity"):
                    oid=db.execute("SELECT %s::regclass::oid AS oid",(name,)).fetchone()["oid"]
                    assert not con.execute("SELECT has_table_privilege(current_user,%s::oid,'SELECT,INSERT,UPDATE,DELETE') AS allowed",(oid,)).fetchone()["allowed"]
                    assert not con.execute("SELECT has_any_column_privilege(current_user,%s::oid,'SELECT,INSERT,UPDATE,REFERENCES') AS allowed",(oid,)).fetchone()["allowed"]
                    try:con.execute(sql.SQL("SELECT * FROM {}.{}").format(*map(sql.Identifier,name.split("."))))
                    except psycopg.errors.InsufficientPrivilege:pass
                    else:raise AssertionError("direct access unexpectedly allowed")
        assert all(con.closed for con in opened)
        assert db.execute("SELECT count(*) n FROM bfit_training_candidate.event").fetchone()["n"]==1
        assert call(service,receipt)["status"]=="receipt-verified"
        # Edge-compatible JS transaction layer, parity with actual dedicated
        # PG17 lanes. CI subprocess only; direct edge driver unqualified.
        import subprocess,select,shutil,re
        from pathlib import Path
        node=shutil.which("node");assert node
        def edge(lane,command,login=None,review=None,expect_open=True):
            with connection(login or lane) as con:
                worker=Path(__file__).with_name("customer_edge_transaction_bridge.fixture.mjs")
                with subprocess.Popen([node,str(worker)],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,env={"BFIT_EDGE_TRANSACTION_FIXTURE":"1"}) as child:
                    def send(v):
                        child.stdin.write((json.dumps(v,separators=(",",":"))+chr(10)).encode());child.stdin.flush()
                    def receive():
                        assert select.select([child.stdout],[],[],15)[0],"edge bridge deadline"
                        line=child.stdout.readline(20000000)
                        assert line and len(line)<20000000
                        return json.loads(line)
                    try:
                        send({"lane":lane,"command":command,"review":review})
                        count=0
                        while True:
                            q=receive()
                            if q["kind"]=="result":
                                assert q["closed"]==int(expect_open)
                                child.stdin.close();assert child.wait(timeout=5)==0
                                assert all(not con.execute("SELECT current_setting(%s,true) AS v",(k,)).fetchone()["v"] for k in GUC)
                                assert con.execute("SELECT current_user=session_user AS clean").fetchone()["clean"]
                                return q["result"]
                            assert q["kind"]=="query" and count<40
                            count+=1
                            order=[]
                            def param(match):
                                order.append(q["params"][int(match.group(1))-1]);return "%s"
                            statement=re.sub(r"\$([1-9][0-9]*)",param,q["sql"])
                            try:
                                cur=con.execute(statement,order or None)
                                send({"ok":True,"rows":cur.fetchall() if cur.description else []})
                            except psycopg.Error:send({"ok":False})
                    finally:
                        if child.poll() is None:child.kill();child.wait(timeout=5)
        control_cmd={"claims":c,"name":"control","args":[account,"inspect",None,None,None,False]}
        receipt_cmd={"claims":c,"name":"initial-receipt","args":[account,first["request"],proof["nextDigest"]]}
        assert edge("control",control_cmd)==call(service,{"operation":"inspect","account":account})
        lookup={"claims":c,"name":"own-account","args":[]}
        assert edge("control",lookup)=={"status":"own-account-verified","accountId":account,"releaseAdmission":False}
        assert edge("control",dict(lookup,args=[account]),expect_open=False)==HOLD
        assert edge("control",lookup,login="receipt")==HOLD
        assert edge("control",dict(lookup,claims=dict(c,sub=B)))==HOLD
        assert edge("receipt",receipt_cmd)==dict(committed,status="receipt-verified")
        assert edge("receipt",receipt_cmd,login="control")==HOLD
        assert edge("control",control_cmd,login="writer")==HOLD
        assert edge("receipt",dict(receipt_cmd,args=[B,first["request"],proof["nextDigest"]]))==HOLD
        assert edge("receipt",dict(receipt_cmd,args=[account,first["request"],"0"*64]))==HOLD
        assert edge("history",history_cmd)==recovered
        assert edge("history",history_cmd,login="receipt")==HOLD
        assert edge("history",dict(history_cmd,account=B))==HOLD
        # Actual browser-origin additional program, independently re-reviewed
        # source; transition proof remains a trusted observed CI fixture.
        from .customer_increment_review import prepare_increment
        added=packet["addition"];added_proof=added["proof"]
        source_worker,_=create_fixture_worker(added["fixtureClock"])
        payload=request(added["snapshot"],added_proof,"add-family",baseRevision=2,baseDigest=next_proof["nextDigest"])
        consent={k:v for k,v in payload.items() if k!="source"}
        consent.update(subject=A,session=S)
        def read_current(cmd):
            return edge("history",cmd)
        def review_add(evidence,source):
            return json.loads(evidence)==dict(added["transition"],subject=A,session=S,account=account,operation="add-family",baseRevision=2,baseDigest=next_proof["nextDigest"],nextDigest=added_proof["nextDigest"]) and source==raw(added["snapshot"])
        edge_cmd,exact_review=prepare_increment(claims=c,consent=consent,source_json=payload["source"],read_history=read_current,review_native=source_worker,review_transition=review_add)
        evidence=raw({"subject":A,"session":S,"review":edge_cmd["review"]})
        assert exact_review(evidence)
        assert edge("writer",edge_cmd,review=None,expect_open=False)==HOLD
        assert edge("writer",edge_cmd,login="history",review=evidence)==HOLD
        assert edge("writer",edge_cmd,review=evidence)==dict(status="committed",revision=3,digest=added_proof["nextDigest"],releaseAdmission=False)
        assert edge("writer",edge_cmd,review=evidence)["status"]=="replay-noop"
        with connection("history") as h:
            expected=execute_customer_history(h,history_cmd)
        assert expected["revision"]==3 and expected["rows"]==json.loads(added_proof["nextRaw"])
        assert edge("history",history_cmd)==expected
        assert edge("receipt",{"claims":c,"name":"increment-receipt","args":[account,payload["request"],2,next_proof["nextDigest"],added_proof["nextDigest"],added_proof["sourceDigest"]]})==dict(status="receipt-verified",revision=3,digest=added_proof["nextDigest"],releaseAdmission=False)
        print("BFIT_CUSTOMER_EDGE_NATIVE_SQL_PARITY_PASS; actual_postgres=true; committed_addition=true; independent_history=true; transition=observed_fixture; hosted=false")
        # Separate fictional account exercises every edge service lane using
        # the locked driver directly, no SQL forwarding IPC. Existing browser
        # source is replayed for a fresh synthetic owner only.
        if os.environ.get("BFIT_DIRECT_EDGE_SERVICE_FIXTURE")=="1":
            subject2,session2=str(uuid4()),str(uuid4())
            db.execute("INSERT INTO auth.users VALUES (%s,'direct-edge-fixture@example.invalid','authenticated',now(),false,NULL,NULL)",(subject2,))
            db.execute("INSERT INTO auth.sessions VALUES (%s,%s,NULL)",(session2,subject2))
            t2=db.execute("SELECT floor(extract(epoch FROM clock_timestamp()))::bigint AS n").fetchone()["n"]
            c2=dict(c,sub=subject2,session_id=session2,iat=t2-1,exp=t2+240)
            worker=Path(__file__).resolve().parents[1]/"provider-sandbox/customer-edge-driver-lock/check-edge-service.fixture.mjs"
            runtime=os.environ.get("BFIT_DIRECT_EDGE_SERVICE_RUNTIME","node")
            env={"CI":"true","BFIT_SERVER_NATIVE_REVIEW":"1","BFIT_CUSTOMER_SUBSET_SOURCE":"1","BFIT_CUSTOMER_SUBSET_SQL":"1","RUNNER_TEMP":os.environ["RUNNER_TEMP"],"TZ":os.environ.get("TZ","UTC")}
            command=[node,str(worker)]
            marker=b"BFIT_CUSTOMER_EDGE_DIRECT_SERVICE_PASS;"
            if runtime=="deno":
                session3=str(uuid4())
                db.execute("INSERT INTO auth.sessions VALUES (%s,%s,NULL)",(session3,subject2))
                packet={**packet,"recoverySession":session3}
                deno=shutil.which("deno");assert deno
                worker=Path(env["RUNNER_TEMP"])/"bfit-native-service-source/technical/provider-sandbox/check-deno-edge-service.fixture.mjs"
                lock=worker.with_name("customer-deno-service.lock")
                env["DENO_DIR"]=os.environ["DENO_DIR"]
                # Explicit synthetic evidence opt-in must cross the narrow
                # subprocess environment allowlist; no other env is inherited.
                if os.environ.get("BFIT_BROWSER_RECEIPT_EVIDENCE")=="1":
                    env["BFIT_BROWSER_RECEIPT_EVIDENCE"]="1"
                network="bfit-db-fixture.test:5432"
                extra_permissions=[]
                if os.environ.get("BFIT_BROWSER_RECEIPT_LIVE_FIXTURE")=="1":
                    # Disposable loopback only; exact executable, script and
                    # synthetic CI scope. No production transport is enabled.
                    assert os.environ.get("BFIT_BROWSER_RECEIPT_EVIDENCE")=="1"
                    env.update(BFIT_BROWSER_RECEIPT_LIVE_FIXTURE="1",BFIT_BROWSER_NODE=node,
                        BFIT_BROWSER_SCRIPT=str(Path(__file__).resolve().parents[1]/"provider-sandbox/check-customer-browser-live-recovery.fixture.mjs"),
                        BFIT_BROWSER_HOME=os.environ["HOME"])
                    network+=",127.0.0.1"
                    extra_permissions=["--allow-run="+node]
                command=[deno,"run","--no-prompt","--cached-only","--lock="+str(lock),"--frozen","--allow-env","--allow-read="+env["RUNNER_TEMP"],"--allow-write="+env["RUNNER_TEMP"],"--allow-net="+network,*extra_permissions,str(worker)]
                marker=b"BFIT_CUSTOMER_DENO_EDGE_SERVICE_PASS;"
            # Bound the full multi-connection TLS rehearsal within the original
            # 240-second synthetic JWT. Do not extend token or SQL timeouts.
            try:
                result=subprocess.run(command,input=json.dumps({"packet":packet,"claims":c2,"passwords":passwords},separators=(",",":")).encode(),stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=165,env=env,cwd=worker.parent if runtime=="deno" else None)
            except subprocess.TimeoutExpired as exc:
                stages=[s for s in (exc.stderr or b"").decode(errors="ignore").splitlines()
                        if s in {"fixture-stage="+v for v in ("start","signin","consent","write","increment","browser-write","peer","browser-read","history","retire")}]
                raise AssertionError("Timed out at "+(stages[-1] if stages else "driver startup")) from None
            if result.returncode:
                # Never dump raw driver error text or input credentials.
                # Allow only fixed diagnostic labels and numeric exit status;
                # never print arbitrary subprocess output or input material.
                streams=result.stdout+b"\n"+result.stderr
                stages=[v for v in ("start","signin","consent","write","increment","browser-write","peer","browser-read","history","retire")
                        if ("fixture-stage="+v).encode() in streams]
                markers=[v for v in ("BFIT_LIVE_BROWSER_WRITE_LOST_PASS;","BFIT_LIVE_BROWSER_PEER_RECOVERY_PASS;","BFIT_RECOVERY_INTENT_BINDING_PASS;","BFIT_SECOND_SESSION_RECOVERY_PASS;")
                         if v.encode() in streams]
                categories=[v for v in ("disposable browser phase write failed","disposable browser phase recover failed","AssertionError","PermissionDenied","Timeout","TypeError","NotFound","Uncaught")
                            if v.encode() in streams]
                raise AssertionError(("direct service fixture failed",result.returncode,stages,markers,categories))
            assert marker in result.stdout
            print(result.stdout.decode("utf-8").strip())
            assert db.execute("SELECT count(*) n FROM bfit_training_candidate.head").fetchone()["n"]==2
            assert db.execute("SELECT count(*) n FROM bfit_training_candidate.event").fetchone()["n"]==3
            if runtime=="deno":
                assert db.execute("SELECT count(*) n FROM bfit_customer_state.credential WHERE state='retired' AND nonce IS NULL AND ciphertext IS NULL").fetchone()["n"]==2
                assert db.execute("SELECT count(*) n FROM bfit_customer_state.confirmation").fetchone()["n"]==0
                assert db.execute("SELECT count(*) n FROM bfit_customer_state.pkce_flow").fetchone()["n"]==0
                assert b"BFIT_SECOND_SESSION_RECOVERY_PASS;" in result.stdout
                db.execute("DELETE FROM auth.sessions WHERE id=%s",(session3,))
            db.execute("DELETE FROM auth.sessions WHERE id=%s",(session2,))
        db.execute("DELETE FROM auth.sessions WHERE id=%s",(S,))
        assert call(svc2,inc_receipt)==HOLD
        assert edge("control",control_cmd)==HOLD
        assert edge("control",lookup)==HOLD
        print("BFIT_CUSTOMER_OWN_ACCOUNT_LOOKUP_PASS; actual_postgres=true; no_identity_mutation=true; hosted=false")
        assert edge("receipt",receipt_cmd)==HOLD
        assert edge("history",history_cmd)==HOLD
        print("BFIT_CUSTOMER_EDGE_TRANSACTION_SQL_PARITY_PASS; actual_postgres=true; control_receipt=true; direct_edge_driver=false; hosted=false")
        with connection("history") as h:assert execute_customer_history(h,history_cmd)==HOLD
        db.execute("UPDATE bfit_account.customer_release_gate SET enabled=false")
        assert db.execute("SELECT count(*) n FROM bfit_training_candidate.head").fetchone()["n"]==(2 if os.environ.get("BFIT_DIRECT_EDGE_SERVICE_FIXTURE")=="1" else 1)
        confirmation_db.close()
        store_dir.cleanup()
        print("BFIT_CUSTOMER_SERVICE_DEDICATED_LANES_PASS; durable_confirmation=true; committed_fictional_rows=true; separate_logins=4; independent_native_worker=true; hosted=false; releaseAdmission=false")
if __name__=="__main__":main()
