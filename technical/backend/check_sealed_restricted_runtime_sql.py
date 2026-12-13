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
def exercise(db,account,subject,session):
    assert os.environ.get("CI")=="true" and os.environ.get("GITHUB_ACTIONS")=="true"
    assert os.environ.get("BFIT_SYNTHETIC_DSN")=="postgresql://bfit_fixture:local_fixture_only@127.0.0.1:5432/bfit_synthetic"
    assert one(db,"SELECT current_database()='bfit_synthetic' AND session_user='bfit_fixture' AS result")
    root=Path(os.environ["RUNNER_TEMP"])/"sealed-runtime-sql"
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
        db.execute("CREATE ROLE bfit_customer_state_login LOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION")
        db.execute("GRANT bfit_customer_state_gateway TO bfit_customer_state_login WITH INHERIT FALSE, SET TRUE")
        db.execute("SELECT set_config('request.jwt.claims','',true)")
        proc=subprocess.Popen(["node",str(Path(__file__).resolve().parents[1]/"provider-sandbox/check-sealed-restricted-runtime-sql.mjs")],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,bufsize=1,env={"CI":"true","PATH":os.environ["PATH"]})
        def reply(v):
            proc.stdin.write(json.dumps(v,separators=(",",":"))+"\n");proc.stdin.flush()
        reply(dict(root=str(root),account=account,subject=subject,session=session))
        current=None;tx=None;done=None;queries=0
        try:
            for line in proc.stdout:
                request=json.loads(line)
                if request.get("kind")=="done":done=request;break
                ident=request["id"];kind=request["kind"];rows=[]
                try:
                    if kind=="open":
                        assert current is None and tx is None and request["lane"] in LANES
                        current=LANES[request["lane"]]
                    elif kind=="close":
                        assert current is not None and tx is None
                        current=None
                    elif kind=="query":
                        assert current is not None
                        statement=request["statement"];args=request["args"]
                        assert isinstance(statement,str) and len(statement)<4096 and isinstance(args,list) and len(args)<20
                        queries+=1;assert queries<2000
                        if statement=="BEGIN":
                            assert tx is None
                            tx=db.transaction();tx.__enter__()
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
                except Exception:
                    reply(dict(id=ident,ok=False,rows=[]))
            proc.stdin.close()
            code=proc.wait(timeout=20)
            assert code==0 and done is not None and done["marker"]=="BFIT_EXACT_RESTRICTED_RUNTIME_SQL_CONTROL_PASS", "exact runtime control rehearsal failed"
            assert current is None and tx is None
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
    print("BFIT_EXACT_RESTRICTED_RUNTIME_SQL_CONTROL_PASS; exact archived Worker/runtime and client; actual PG17 scope, encrypted state and control confirmations, wrong digest and revoked admission held; savepoint adapter and synthetic provider; all fixture changes rolled back")
