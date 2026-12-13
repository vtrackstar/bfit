"""Exact archived runtime control rehearsal on the existing rollback-only PG17 fixture.

The child has no network transport; its SQL connection adapter maps sequential
transactions to savepoints in this one disposable fixture connection. This is
not a test of independent TLS connections or live provider authentication.
"""
import hashlib,json,os,re,subprocess,zipfile
from pathlib import Path
from psycopg import sql
from .check_current_mixed_initial_sql import one
LANES={"control":"bfit_customer_control_login","writer":"bfit_customer_native_write_login","history":"bfit_customer_history_login","receipt":"bfit_customer_receipt_login","state":"bfit_customer_state_login"}
def exercise(db,account,subject,session,invoke,*,browser_case=False):
    from uuid import uuid4
    assert os.environ.get("CI")=="true" and os.environ.get("GITHUB_ACTIONS")=="true"
    assert os.environ.get("BFIT_SYNTHETIC_DSN")=="postgresql://bfit_fixture:local_fixture_only@127.0.0.1:5432/bfit_synthetic"
    assert one(db,"SELECT current_database()='bfit_synthetic' AND session_user='bfit_fixture' AS result")
    root=Path(os.environ["RUNNER_TEMP"])/("sealed-browser-sql" if browser_case else "sealed-runtime-sql")
    root.mkdir()
    src=Path(os.environ["RUNNER_TEMP"])/"sealed-connected-review"
    for filename,dirname,digest,count in (
        ("qualified-private-host.zip","host","913ab58b83f2235b9e1ef382684568be4a8441eebce62fb8be5e037eb2d56924",217),
        ("qualified-runtime.zip","runtime","77a0c6775af5a8aa728b80c238b919a569b166c02cdf49ca2331c91f94218576",77)):
        data=(src/filename).read_bytes()
        assert hashlib.sha256(data).hexdigest()==digest
        with zipfile.ZipFile(src/filename) as z:
            assert len(z.namelist())==len(set(z.namelist()))==count
            for name in z.namelist():
                p=Path(name);assert not p.is_absolute() and ".." not in p.parts
                dest=root/dirname/p;dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(z.read(name))
    assert one(db,"SELECT NOT enabled AND NOT owner_pilot_enabled AND restricted_trial_enabled AS result FROM bfit_account.customer_release_gate WHERE singleton")
    initial=one(db,"SELECT jsonb_build_array(i.revision,c.revision,c.epoch) AS result FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id) WHERE account_id=%s",(account,))
    with db.transaction(force_rollback=True):
        # Structural fictional mixed history for the journal prerequisite.
        # Use the restricted writer and the real SQL functions, never table inserts.
        def encode(v):return json.dumps(v,separators=(",",":"))
        def digest(s):return hashlib.sha256(s.encode()).hexdigest()
        def rows(entries):
            diary=dict(schema=1,revision=len(entries),showNumbers=False,entries=entries,savedMeals=[])
            bundle=dict(schema=1,owner=subject,revision=len(entries),nutrition=dict(schema=1,owner=subject,diary=diary,customFoods=[],recipes=[]),habits=dict(schema=1,revision=0,habits=[],records=[]))
            return encode([["bfit-first-pushup-v1","{}"],["bfit-nutrition-v1:"+subject,encode(bundle)]])
        before=rows([])
        after=rows([dict(id="fixture-breakfast",date="2027-09-01",meal="Breakfast",item=dict(kind="note",text="Banana",portionNote="one"))])
        prior,head=digest(before),digest(after)
        if not browser_case:
            first=invoke("writer","SELECT bfit_account.customer_link_reviewed_mixed_initial(%s::uuid,%s::uuid,%s,%s,%s,%s,%s,%s,%s,%s) AS result",
                         (account,str(uuid4()),*initial,digest("fixture-source-1"),before,prior,True,True))
            assert first==dict(status="committed",revision=1,digest=prior,releaseAdmission=False),"mixed origin"
            second=invoke("writer","SELECT bfit_account.customer_append_reviewed_mixed_diary(%s::uuid,%s::uuid,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) AS result",
                          (account,str(uuid4()),*initial,1,prior,before,after,digest("fixture-source-2"),head,True,True))
            assert second==dict(status="committed",revision=2,digest=head,releaseAdmission=False),"mixed diary"
        def replay_path(package):
            paths=list((root/package).rglob("durable-workspace-replay.fixture.mjs"))
            assert len(paths)==1,(package,len(paths))
            return str(paths[0])
        server=replay_path("runtime")
        browser=replay_path("host")
        db.execute("CREATE ROLE bfit_customer_state_login LOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION")
        db.execute("GRANT bfit_customer_state_gateway TO bfit_customer_state_login WITH INHERIT FALSE, SET TRUE")
        db.execute("SELECT set_config('request.jwt.claims','',true)")
        proc=subprocess.Popen(["node",str(Path(__file__).resolve().parents[1]/"provider-sandbox/check-sealed-restricted-runtime-sql.mjs")],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,bufsize=1,env={"CI":"true","BFIT_SERVER_NATIVE_REVIEW":"1","PATH":os.environ["PATH"],"HOME":os.environ["HOME"]})
        def reply(v):
            proc.stdin.write(json.dumps(v,separators=(",",":"))+"\n");proc.stdin.flush()
        reply(dict(root=str(root),account=account,subject=subject,session=session,server=server,browser=browser,browserCase=browser_case,head=head))
        current=None;tx=None;done=None;queries=0;failures=[];last_kind=None;last_lane=None
        try:
            for line in proc.stdout:
                request=json.loads(line)
                if request.get("kind")=="done":done=request;break
                ident=request["id"];kind=request["kind"];rows=[];last_kind=kind
                try:
                    if kind=="open":
                        assert current is None and tx is None and request["lane"] in LANES
                        current=LANES[request["lane"]];last_lane=request["lane"]
                    elif kind=="close":
                        assert current is not None and tx is None
                        current=None
                    elif kind=="query":
                        assert current is not None
                        statement=request["statement"];args=request["args"]
                        assert isinstance(statement,str) and len(statement)<4096 and isinstance(args,list) and len(args)<20
                        queries+=1;assert queries<(35000 if browser_case else 12000)
                        if statement=="BEGIN":
                            assert tx is None
                            tx=db.transaction();tx.__enter__()
                            # A new physical lane starts with no request-local
                            # GUCs; reproduce that boundary in the savepoint adapter.
                            for setting in ("request.jwt.claims","bfit.training_subject","bfit.training_account","bfit.enrollment_subject","bfit.deletion_job_account","bfit.deletion_job_subject","bfit.deletion_worker_job","bfit.restricted_trial_approval"):
                                db.execute("SELECT set_config(%s,'',true)",(setting,))
                            db.execute(sql.SQL("SET SESSION AUTHORIZATION {}").format(sql.Identifier(current)))
                        elif statement in ("COMMIT","ROLLBACK"):
                            assert tx is not None
                            if statement=="COMMIT":
                                db.execute("RESET ROLE");db.execute("RESET SESSION AUTHORIZATION")
                                tx.__exit__(None,None,None)
                            else:
                                error=RuntimeError("fixture transaction rollback")
                                tx.__exit__(RuntimeError,error,None)
                            tx=None
                        else:
                            assert tx is not None
                            # The only caller is the exact digest-checked runtime
                            # and state adapter in a local child. No user SQL.
                            assert statement.startswith(("SELECT ","SET LOCAL ","RESET ROLE","INSERT INTO bfit_customer_state.","UPDATE bfit_customer_state.","DELETE FROM bfit_customer_state."))
                            assert ";" not in statement
                            ordered=[]
                            def parameter(m):ordered.append(args[int(m.group(1))-1]);return "%s"
                            rewritten=re.sub(r"\$(\d+)",parameter,statement.replace("%","%%"))
                            cursor=db.execute(rewritten,ordered)
                            if cursor.description:rows=cursor.fetchall()
                    else:raise AssertionError("unexpected fixture request")
                    reply(dict(id=ident,ok=True,rows=rows))
                except Exception as exc:
                    failures.append((queries,last_lane,kind,type(exc).__name__,getattr(exc,"sqlstate",None)))
                    reply(dict(id=ident,ok=False,rows=[]))
            proc.stdin.close()
            code=proc.wait(timeout=20)
            err=proc.stderr.read()
            if code!=0 or done is None:
                # No raw exception text, SQL, parameters or credentials in logs.
                locations=re.findall(r"check-(sealed-restricted-runtime-sql|connected-offline-host-browser)[.]mjs:(\d+):(\d+)",err)
                categories=re.findall(r"\b(?:AssertionError|TypeError|ReferenceError|ERR_MODULE_NOT_FOUND|SyntaxError|RangeError)\b",err)
                raise AssertionError(("sealed runtime fixture",code,locations[:4],categories[:4],re.findall(r"mixed-check=([a-z-]+-[0-9]{3})",err)[-15:],queries,last_lane,last_kind,failures[:8]))
            assert done["marker"]=="BFIT_EXACT_RESTRICTED_RUNTIME_SQL_CONTROL_PASS"
            assert current is None and tx is None and not failures
            if browser_case:
                head=one(db,"SELECT digest AS result FROM bfit_training_candidate.head WHERE account_id=%s AND revision=2",(account,))
                assert head==done["head"] and one(db,"SELECT count(*)=1 AS result FROM bfit_training_candidate.event WHERE account_id=%s",(account,))
            saved=db.execute("SELECT version,command_raw,mixed_revision,mixed_digest FROM bfit_training_candidate.customer_journal WHERE account_id=%s ORDER BY version",(account,)).fetchall()
            assert len(saved)==len(done["commands"])==(15 if browser_case else 6)
            for v,row in enumerate(saved,1):
                assert row["version"]==v and row["mixed_revision"]==2 and row["mixed_digest"]==head
                assert row["command_raw"]==encode(done["commands"][v-1])
            if browser_case:
                # Synthetic journal fingerprints only. No command bodies or identities.
                journal_hash=lambda n: hashlib.sha256(encode(done["commands"][:n]).encode()).hexdigest()
                print("BFIT_JOURNAL_TRANSITION",4,journal_hash(4),len(saved),journal_hash(len(saved)))
            assert one(db,"SELECT revision=2 AND digest=%s AS result FROM bfit_training_candidate.head WHERE account_id=%s",(head,account))
            print("Sealed control fixture SQL statements:",queries)
            actual=one(db,"SELECT jsonb_build_array(i.revision,c.revision,c.epoch) AS result FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id) WHERE account_id=%s",(account,))
            assert actual==[v+3 for v in initial]==[done["identityRevision"],done["consentRevision"],done["epoch"]]
            assert one(db,"SELECT count(*)=1 AS result FROM bfit_customer_state.credential WHERE account=%s",(account,))
            assert one(db,"SELECT NOT enabled AND NOT owner_pilot_enabled AND restricted_trial_enabled AS result FROM bfit_account.customer_release_gate WHERE singleton")
        finally:
            if proc.poll() is None:proc.kill();proc.wait()
            if tx is not None:
                error=RuntimeError("fixture cleanup");tx.__exit__(RuntimeError,error,None)
    assert one(db,"SELECT jsonb_build_array(i.revision,c.revision,c.epoch) AS result FROM bfit_account.identity i JOIN bfit_training_candidate.consent c USING(account_id) WHERE account_id=%s",(account,))==initial
    assert one(db,"SELECT count(*)=0 AS result FROM bfit_customer_state.credential WHERE account=%s",(account,))
    assert one(db,"SELECT count(*)=0 AS result FROM bfit_training_candidate.head WHERE account_id=%s",(account,))
    if browser_case:
        print("BFIT_SEALED_BROWSER_JOURNAL_PG_PASS; exact sealed Worker and runtime, Chromium offline restart, interrupted update and repair, admission hold, lost response, real guest cancellation, initial link and diary increment, eleven new commands including hill/sled/flat and measured hold on linked head, PG17 verified rollback")
        return
    print("BFIT_EXACT_RESTRICTED_JOURNAL_SQL_PASS; sealed host and runtime, six ordered commands on mixed revision two, replay without duplicate, independently verified SQL binding and rollback")
    print("BFIT_EXACT_RESTRICTED_RUNTIME_SQL_CONTROL_PASS; exact archived Worker/runtime and client; actual PG17 scope, encrypted state and control confirmations, wrong digest and revoked admission held; savepoint adapter and synthetic provider; all fixture changes rolled back")
