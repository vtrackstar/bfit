"""Disposable CI database only. Committed synthetic rows across real login
connections; separate ephemeral PostgreSQL service, never hosted or customer.
"""
import os,secrets
from pathlib import Path
import psycopg
from psycopg import sql
from psycopg.rows import dict_row
from .store import connect
from .test_provider_enrollment_session_candidate import A,B,S,ROOT
from .customer_control_executor import execute_customer_control,HOLD,GUC,ROLE,verify_customer_renewal_eligibility

def main():
    assert os.environ.get("CI")=="true" and os.environ.get("BFIT_CONTROL_LOGIN_FIXTURE")=="1"
    assert os.environ.get("BFIT_SYNTHETIC_DSN")=="postgresql://bfit_fixture:local_fixture_only@127.0.0.1:5432/bfit_synthetic"
    password=secrets.token_hex(32)
    owner_pilot=os.environ.get("BFIT_OWNER_PILOT_SQL_FIXTURE")=="1"
    login="bfit_customer_control_login" if owner_pilot else "bfit_control_fixture_login"
    with connect() as db:
        assert db.execute("SELECT current_database() AS name").fetchone()["name"]=="bfit_synthetic"
        assert db.execute("SELECT to_regnamespace('bfit_account') IS NULL AS empty").fetchone()["empty"]
        with db.transaction():
            db.execute("CREATE ROLE anon NOLOGIN")
            db.execute("CREATE ROLE authenticated NOLOGIN")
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
            db.execute((ROOT.parents[1]/"customer-account-session-candidate.sql").read_text())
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
            db.execute((ROOT.parents[1]/"customer-account-control-candidate.sql").read_text())
            db.execute((ROOT.parents[1]/"customer-account-gateway-role-candidate.sql").read_text())
            db.execute(sql.SQL("CREATE ROLE {} LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD {}").format(sql.Identifier(login),sql.Literal(password)))
            db.execute(sql.SQL("GRANT bfit_customer_control_gateway TO {} WITH INHERIT FALSE, SET TRUE").format(sql.Identifier(login)))
            # Second fictional customer, separate session, no QA subject.
            from uuid import uuid4
            other,second=str(uuid4()),str(uuid4())
            assert len({A,B,S,other,second})==5
            db.execute("INSERT INTO auth.users VALUES (%s,'second@example.invalid','authenticated',now(),false,NULL,NULL)",(other,))
            db.execute("INSERT INTO auth.sessions VALUES (%s,%s,NULL)",(second,other))
        def connection():
            return psycopg.connect(host="127.0.0.1",hostaddr="127.0.0.1",port=5432,dbname="bfit_synthetic",user=login,password=password,row_factory=dict_row,autocommit=True)
        def claims(sub=A,sid=S,**extra):
            t=db.execute("SELECT floor(extract(epoch FROM clock_timestamp()))::bigint n").fetchone()["n"]
            return dict(dict(sub=sub,session_id=sid,iss="https://plymigufepnnlzgybpuh.supabase.co/auth/v1",aud="authenticated",role="authenticated",is_anonymous=False,iat=t-1,exp=t+240),**extra)
        def invoke(conn,args,name="control",c=None):
            return execute_customer_control(conn,{"claims":c or claims(),"name":name,"args":args})
        def inspect(conn,aid,c=None):
            return invoke(conn,[aid,"inspect",None,None,None,False],c=c)
        def clean(conn):
            assert conn.execute("SELECT current_user=session_user AS ok").fetchone()["ok"]
            assert all(not conn.execute("SELECT current_setting(%s,true) AS v",(k,)).fetchone()["v"] for k in GUC)
        if owner_pilot:
            # Run the actual proposed patch against this disposable database.
            # Only the administrator name and fixture fingerprints differ;
            # hosted migration preflight remains byte-for-byte unchanged.
            patch=(ROOT.parents[1]/"customer-owner-pilot-gate-review.sql").read_text()
            assert patch.count("current_user<>'postgres' OR session_user<>'postgres'")==1
            patch=patch.replace("current_user<>'postgres' OR session_user<>'postgres'","current_user<>'bfit_fixture' OR session_user<>'bfit_fixture'")
            for signature,expected in (("customer_session_subject()","bb51698c4897d21ef6c84db024184079"),("customer_consent_control(uuid,text,bigint,bigint,bigint,boolean)","7488fa4e796d829a2d1ddd91488f88d8")):
                actual=db.execute("SELECT md5(pg_get_functiondef(%s::regprocedure)) AS digest",("bfit_account."+signature,)).fetchone()["digest"]
                assert patch.count(expected)==1
                patch=patch.replace(expected,actual)
            db.execute(patch)
            gate=lambda: db.execute("SELECT enabled,owner_pilot_enabled,owner_pilot_subject FROM bfit_account.customer_release_gate").fetchone()
            assert gate()==dict(enabled=False,owner_pilot_enabled=False,owner_pilot_subject=None)
            with connection() as first,connection() as again:
                assert invoke(first,[True],"enroll")==HOLD
                assert invoke(again,[True],"enroll",claims(other,second))==HOLD
                db.execute("UPDATE bfit_account.customer_release_gate SET owner_pilot_subject=%s,owner_pilot_enabled=true WHERE singleton",(A,))
                assert invoke(again,[True],"enroll",claims(other,second))==HOLD
                one=invoke(first,[True],"enroll")
                assert one["status"]=="account-ready" and one["consent"]["enabled"] is False
                a=one["accountId"];state=one["consent"]
                assert inspect(again,a)==state
                assert inspect(again,a,claims(other,second))==HOLD
                assert inspect(first,a,claims(sid=second))==HOLD
                revs=[state[k] for k in ("identityRevision","consentRevision","epoch")]
                for op in ("enable-sync","pause","resume","request-deletion"):
                    assert invoke(first,[a,op,*revs,True])==HOLD
                assert inspect(first,a)==state
                assert gate()["enabled"] is False
                db.execute("UPDATE bfit_account.customer_release_gate SET owner_pilot_enabled=false WHERE singleton")
                assert inspect(first,a)==HOLD
                assert invoke(first,[True],"enroll")==HOLD
                assert db.execute("SELECT count(*) n FROM bfit_account.identity").fetchone()["n"]==1
                assert db.execute("SELECT count(*) n FROM bfit_training_candidate.consent WHERE enabled").fetchone()["n"]==0
                clean(first);clean(again)
            print("BFIT_OWNER_PILOT_SQL_PASS; dedicated_control_login=true; owner_only=true; sync_disabled=true; public_gate=false; revoked_gate_denied=true; hosted=false")
            return
        assert invoke(db,[True],"enroll")==HOLD  # elevated login refused
        with connection() as first,connection() as again:
            assert invoke(first,[True],"enroll")==HOLD # release gate initially off
            db.execute("UPDATE bfit_account.customer_release_gate SET enabled=true")
            one=invoke(first,[True],"enroll")
            assert one["status"]=="account-ready" and one["consent"]["enabled"] is False
            a=one["accountId"]
            assert inspect(again,a)==one["consent"] # committed across connections
            two=invoke(again,[True],"enroll",claims(other,second))
            assert two["status"]=="account-ready" and two["accountId"]!=a
            assert inspect(again,a,claims(other,second))==HOLD
            assert inspect(first,two["accountId"])==HOLD
            assert inspect(first,a,claims(sid=second))==HOLD
            # Existing private inspect path doubles as the renewal live fence.
            fresh=claims()
            binding=dict(ref="a"*64,account=a,subject=A,session=S,generation=0,issuedAt=fresh["iat"]-250,expiresAt=fresh["iat"]+300,localUntil=fresh["iat"]+600)
            assert verify_customer_renewal_eligibility(first,binding,fresh)
            assert not verify_customer_renewal_eligibility(again,dict(binding,account=two["accountId"]),fresh)
            assert not verify_customer_renewal_eligibility(first,binding,claims(other,second))
            assert not verify_customer_renewal_eligibility(first,binding,claims(sid=second))
            assert not verify_customer_renewal_eligibility(first,dict(binding,issuedAt=fresh["iat"]),fresh)
            assert not verify_customer_renewal_eligibility(first,dict(binding,localUntil=fresh["iat"]),fresh)
            assert not verify_customer_renewal_eligibility(db,binding,fresh)
            assert inspect(first,a)==one["consent"]
            import subprocess,select,shutil,json
            node=shutil.which("node")
            assert node
            def renewal_bridge(conn,b,c):
                path=Path(__file__).with_name("customer_renewal_sql_bridge.fixture.mjs")
                with subprocess.Popen([node,"--experimental-sqlite",str(path)],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,env={"BFIT_RENEWAL_BRIDGE_FIXTURE":"1"}) as child:
                    def send(v):
                        child.stdin.write((json.dumps(v,separators=(",",":"))+chr(10)).encode())
                        child.stdin.flush()
                    def receive():
                        assert select.select([child.stdout],[],[],15)[0],"bridge deadline"
                        raw=child.stdout.readline(16384)
                        assert raw and len(raw)<16384
                        return json.loads(raw)
                    try:
                        send({"binding":b,"claims":c})
                        request=receive()
                        assert request["kind"]=="verify" and request["binding"]==b
                        assert request["claims"]==c
                        send({"eligible":verify_customer_renewal_eligibility(conn,request["binding"],request["claims"])})
                        result=receive()
                        child.stdin.close()
                        assert child.wait(timeout=10)==0
                        assert result["kind"]=="result" and result["calls"]==result["checks"]==1
                        assert result["result"]["releaseAdmission"] is False and result["result"]["trainingAuthorized"] is False
                        return result
                    finally:
                        if child.poll() is None:child.kill();child.wait(timeout=5)
            from .customer_control_executor import verify_customer_session_eligibility
            established=dict(binding,issuedAt=fresh["iat"],expiresAt=fresh["exp"])
            def session_bridge(conn,b,c):
                path=Path(__file__).with_name("customer_session_sql_bridge.fixture.mjs")
                with subprocess.Popen([node,"--experimental-sqlite",str(path)],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,env={"BFIT_SESSION_BRIDGE_FIXTURE":"1"}) as child:
                    def send(v):
                        child.stdin.write((json.dumps(v,separators=(",",":"))+chr(10)).encode())
                        child.stdin.flush()
                    def receive():
                        assert select.select([child.stdout],[],[],15)[0],"session bridge deadline"
                        line=child.stdout.readline(16384)
                        assert line and len(line)<16384
                        return json.loads(line)
                    try:
                        send({"binding":b,"claims":c})
                        q=receive()
                        assert q["kind"]=="verify" and q["binding"]==b and q["claims"]==c
                        send({"eligible":verify_customer_session_eligibility(conn,q["binding"],q["claims"])})
                        result=receive()
                        child.stdin.close()
                        assert child.wait(timeout=10)==0
                        assert result["kind"]=="result" and result["calls"]==result["checks"]==1
                        return result["context"]
                    finally:
                        if child.poll() is None:child.kill();child.wait(timeout=5)
            assert session_bridge(first,established,fresh)=={"account":a,"claims":fresh}
            assert session_bridge(again,dict(established,account=two["accountId"]),fresh) is None
            assert not verify_customer_session_eligibility(first,dict(established,issuedAt=fresh["iat"]-1),fresh)
            assert not verify_customer_session_eligibility(first,dict(established,localUntil=fresh["iat"]),fresh)
            assert not verify_customer_session_eligibility(db,established,fresh)
            result=renewal_bridge(first,binding,fresh)
            assert (result["result"]["status"],result["state"],result["generation"])==("renewed","ready",1)
            result=renewal_bridge(again,dict(binding,account=two["accountId"]),fresh)
            assert (result["result"]["status"],result["state"],result["generation"])==("review-required","retired",0)
            state=one["consent"]
            args=[a,"enable-sync",state["identityRevision"],state["consentRevision"],state["epoch"],True]
            enabled=invoke(first,args)
            assert enabled["status"]=="control-applied" and enabled["enabled"] is True
            assert invoke(again,args)==HOLD
            assert inspect(again,a)["enabled"] is True
            # Assemble the private service with an actual dedicated control
            # connection. Session/ticket resolver is an in-memory CI fixture,
            # not a hosted authentication or durable confirmation adapter.
            from .customer_service_candidate import create_customer_service
            from .customer_initial_link_review import raw
            from .customer_native_replay_review import sha
            ref="a"*64;ticket="b"*64
            current_claims=claims()
            service_binding=dict(established,issuedAt=current_claims["iat"],expiresAt=current_claims["exp"])
            tickets={};opened=[]
            def connect_lane(name):
                assert name=="control"
                conn=connection();opened.append(conn);return conn
            def resolve(token):
                if token!=ref:return None
                with connection() as conn:
                    return session_bridge(conn,service_binding,current_claims)
            def consume(token,binding):
                return tickets.pop(token,None)==binding
            def unexpected(*_):
                raise AssertionError("unexpected native review")
            disabled=create_customer_service()
            assert disabled(ref,"{}")==HOLD
            service=create_customer_service(enabled=True,resolve_session=resolve,consume_confirmation=consume,connect_lane=connect_lane,review_native=unexpected,review_transition=unexpected)
            def call(payload):
                return service(ref,raw(payload))
            def bind(payload):
                tickets[ticket]={"sessionRef":ref,"subject":current_claims["sub"],"session":current_claims["session_id"],"account":a,"operation":payload["operation"],"requestDigest":sha(raw(payload))}
                return dict(payload,confirmation=ticket)
            assert call({"operation":"inspect","account":a})==inspect(first,a)
            before=len(opened)
            assert call({"operation":"inspect","account":two["accountId"]})==HOLD
            assert call({"operation":"inspect","account":a,"claims":current_claims})==HOLD
            assert service(ref,'{"operation":"inspect","operation":"inspect","account":"'+a+'"}')==HOLD
            assert len(opened)==before
            pause={"operation":"pause","account":a,"identityRevision":enabled["identityRevision"],"consentRevision":enabled["consentRevision"],"epoch":enabled["epoch"],"explicit":True}
            assert call(dict(pause,confirmation=ticket))==HOLD
            attempt=bind(pause)
            assert call(dict(attempt,epoch=pause["epoch"]+1))==HOLD
            assert call(attempt)==HOLD # wrong binding consumed the fixture ticket
            paused=call(bind(pause))
            assert paused["status"]=="control-applied" and paused["lifecycle"]=="paused"
            assert call(dict(pause,confirmation=ticket))==HOLD
            resume={"operation":"resume","account":a,"identityRevision":paused["identityRevision"],"consentRevision":paused["consentRevision"],"epoch":paused["epoch"],"explicit":True}
            resumed=call(bind(resume))
            assert resumed["status"]=="control-applied" and resumed["lifecycle"]=="active" and resumed["enabled"] is False
            reenable={"operation":"enable-sync","account":a,"identityRevision":resumed["identityRevision"],"consentRevision":resumed["consentRevision"],"epoch":resumed["epoch"],"explicit":True}
            assert call(bind(reenable))["enabled"] is True
            assert all(x.closed for x in opened)
            print("BFIT_CUSTOMER_SERVICE_CONTROL_PASS; actual_postgres=true; dedicated_login=true; encrypted_session_bridge=true; confirmation=simulated; hosted=false")
            clean(first);clean(again)
            for relation in ("bfit_account.identity","bfit_account.customer_release_gate","bfit_training_candidate.consent","auth.users"):
                try: first.execute(sql.SQL("SELECT * FROM {}.{}").format(*map(sql.Identifier,relation.split("."))))
                except psycopg.errors.InsufficientPrivilege:pass
                else:raise AssertionError("direct read unexpectedly allowed")
            first.execute("SELECT set_config('request.jwt.claims','{}',false)")
            assert inspect(first,a)==HOLD
            first.execute("RESET request.jwt.claims")
            clean(first)
            # Extra membership is rejected before command dispatch.
            db.execute("CREATE ROLE bfit_fixture_extra NOLOGIN")
            db.execute(sql.SQL("GRANT bfit_fixture_extra TO {}").format(sql.Identifier(login)))
            assert inspect(first,a)==HOLD
            db.execute(sql.SQL("REVOKE bfit_fixture_extra FROM {}").format(sql.Identifier(login)))
            assert inspect(first,a)["enabled"] is True
            db.execute("DELETE FROM auth.sessions WHERE id=%s",(S,))
            assert inspect(first,a)==HOLD
            assert not verify_customer_renewal_eligibility(first,binding,claims())
            assert session_bridge(first,established,fresh) is None
            print("BFIT_CUSTOMER_SESSION_SQL_BRIDGE_PASS; simulated_provider=true; encrypted_vault=true; dedicated_postgres=true; revoked_session_denied=true; hosted=false")
            result=renewal_bridge(first,binding,fresh)
            assert (result["result"]["status"],result["state"],result["generation"])==("review-required","retired",0)
            print("BFIT_CUSTOMER_RENEWAL_SQL_BRIDGE_PASS; simulated_provider=true; sqlite=true; postgres=true; hosted=false")
            assert inspect(again,two["accountId"],claims(other,second))["enabled"] is False
            db.execute("UPDATE bfit_account.customer_release_gate SET enabled=false")
            assert inspect(again,two["accountId"],claims(other,second))==HOLD
            second_claims=claims(other,second)
            second_binding=dict(binding,ref="b"*64,account=two["accountId"],subject=other,session=second,issuedAt=second_claims["iat"]-250,expiresAt=second_claims["iat"]+300,localUntil=second_claims["iat"]+600)
            assert not verify_customer_renewal_eligibility(again,second_binding,second_claims)
            assert session_bridge(again,dict(second_binding,issuedAt=second_claims["iat"],expiresAt=second_claims["exp"]),second_claims) is None
            clean(first);clean(again)
        print("BFIT_CUSTOMER_RENEWAL_ELIGIBILITY_PASS; actual_postgres=true; owner_bound=true; hosted=false")
        assert db.execute("SELECT count(*) n FROM bfit_account.identity").fetchone()["n"]==2
        print("BFIT_CUSTOMER_CONTROL_DEDICATED_LOGIN_PASS; actual_postgres=true; committed_fictional_rows=true; separate_connections=true; hosted=false; releaseAdmission=false")

if __name__=="__main__":main()
