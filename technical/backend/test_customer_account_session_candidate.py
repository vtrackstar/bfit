"""Rollback-only test of candidate SQL, actual PostgreSQL, simulated JWT claims."""
import json,os,unittest
from pathlib import Path
from .store import connect
from .test_provider_enrollment_session_candidate import A,B,S,ROOT

_native_browser_packet=None  # only set by CI-only subprocess runner

@unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN"),"isolated PostgreSQL required")
class CustomerSessionCandidateTests(unittest.TestCase):
    def test_customer_admission_is_private_and_disabled(self):
        with connect() as db,db.transaction(force_rollback=True):
            db.execute("CREATE ROLE anon NOLOGIN")
            db.execute("CREATE ROLE authenticated NOLOGIN")
            db.execute("CREATE ROLE service_role NOLOGIN BYPASSRLS")
            db.execute("CREATE SCHEMA auth")
            db.execute("""CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE
              AS $test$ SELECT coalesce(nullif(current_setting('fixture.jwt',true),''),'{}')::jsonb $test$""")
            db.execute("""CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
              AS $test$ SELECT nullif(current_setting('fixture.uid',true),'')::uuid $test$""")
            db.execute("CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,role text,email_confirmed_at timestamptz,is_anonymous boolean,deleted_at timestamptz,banned_until timestamptz)")
            db.execute("CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES auth.users(id),not_after timestamptz)")
            db.execute((ROOT/"20261208000100_account_identity.sql").read_text())
            db.execute("CREATE TABLE bfit_account.qa_native_subject(subject uuid PRIMARY KEY)")
            db.execute((ROOT.parents[1]/"customer-account-session-candidate.sql").read_text())
            db.execute("INSERT INTO auth.users VALUES (%s,'fixture-customer@example.invalid','authenticated',now(),false,NULL,NULL),(%s,'bfit-qa-test@example.com','authenticated',now(),false,NULL,NULL)",(A,B))
            db.execute("INSERT INTO auth.sessions VALUES (%s,%s,NULL)",(S,A))
            t=db.execute("SELECT floor(extract(epoch FROM clock_timestamp()))::bigint AS n").fetchone()["n"]
            claims=dict(sub=A,role="authenticated",aud="authenticated",iss="https://plymigufepnnlzgybpuh.supabase.co/auth/v1",is_anonymous=False,session_id=S,iat=t-1,exp=t+240)
            def check(value=None,uid=A,**patch):
                db.execute("SELECT set_config('fixture.jwt',%s,true)",(json.dumps(dict(claims,**patch)),))
                db.execute("SELECT set_config('fixture.uid',%s,true)",(uid,))
                got=db.execute("SELECT bfit_account.customer_session_subject()::text AS subject").fetchone()["subject"]
                self.assertEqual(got,value)
            for role in ("anon","authenticated","service_role"):
                self.assertFalse(db.execute("SELECT has_function_privilege(%s,'bfit_account.customer_session_subject()','EXECUTE') AS allowed",(role,)).fetchone()["allowed"])
                self.assertFalse(db.execute("SELECT has_table_privilege(%s,'bfit_account.customer_release_gate','SELECT,INSERT,UPDATE,DELETE') AS allowed",(role,)).fetchone()["allowed"])
            self.assertEqual(db.execute("SELECT enabled FROM bfit_account.customer_release_gate").fetchone()["enabled"],False)
            check()
            # Explicit activation only inside this outer rollback-only test.
            db.execute("UPDATE bfit_account.customer_release_gate SET enabled=true")
            check(A)
            for patch in (dict(sub=B),dict(iss="https://foreign.example/auth/v1"),dict(role="service_role"),dict(aud="anon"),dict(is_anonymous="false"),dict(is_anonymous=True),dict(iat=t-301),dict(iat=t+60),dict(exp=t-1),dict(exp=t+4000),dict(exp=str(t+100)),dict(session_id=B),dict(session_id="invalid")):
                check(**patch)
            check(uid=B)
            for query in (
                "UPDATE auth.users SET email_confirmed_at=NULL WHERE id=%s",
                "UPDATE auth.users SET is_anonymous=true WHERE id=%s",
                "UPDATE auth.users SET deleted_at=now() WHERE id=%s",
                "UPDATE auth.users SET banned_until=now()+interval '1 hour' WHERE id=%s",
                "UPDATE auth.users SET role='service_role' WHERE id=%s",
                "UPDATE auth.users SET email='bfit-qa-test@example.com' WHERE id=%s",
                "UPDATE auth.sessions SET not_after=now()-interval '1 minute' WHERE user_id=%s",
                "DELETE FROM auth.sessions WHERE user_id=%s",
                "INSERT INTO bfit_account.qa_native_subject VALUES (%s)",
            ):
                with db.transaction(force_rollback=True):
                    db.execute(query,(A,))
                    check()
            check(A)
            db.execute("UPDATE bfit_account.customer_release_gate SET enabled=false")
            check()
            print("BFIT_CUSTOMER_SESSION_SQL_PASS; real_postgres=true; rollback_only=true; hosted=false")
            # Reuse the actual identity/enrollment migration and reproduce the
            # current hosted controller's restricted row/column policy contract.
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
            def enroll(explicit=True):
                return db.execute("SELECT bfit_account.customer_enroll(%s) AS result",(explicit,)).fetchone()["result"]
            def control(aid,operation,prior=None,explicit=False):
                revs=(None,None,None) if prior is None else tuple(prior[k] for k in ("identityRevision","consentRevision","epoch"))
                return db.execute("SELECT bfit_account.customer_consent_control(%s::uuid,%s,%s,%s,%s,%s) AS result",(aid,operation,*revs,explicit)).fetchone()["result"]
            for role in ("anon","authenticated","service_role"):
                for signature in ("customer_enroll(boolean)","customer_consent_control(uuid,text,bigint,bigint,bigint,boolean)"):
                    self.assertFalse(db.execute("SELECT has_function_privilege(%s,%s,'EXECUTE') AS allowed",(role,"bfit_account."+signature)).fetchone()["allowed"])
            held={"status":"review-required","releaseAdmission":False}
            self.assertEqual(enroll(),held)
            db.execute("UPDATE bfit_account.customer_release_gate SET enabled=true")
            check(A)
            self.assertEqual(enroll(False),held)
            first=enroll()
            self.assertEqual(first["status"],"account-ready")
            self.assertEqual(enroll(),first)
            aid=first["accountId"];initial=first["consent"]
            self.assertFalse(initial["enabled"])
            self.assertEqual(initial["consentRevision"],0)
            self.assertEqual(control(aid,"inspect"),initial)
            self.assertEqual(control(B,"inspect"),held)
            self.assertEqual(control(aid,"enable-sync",initial),held)
            enabled=control(aid,"enable-sync",initial,True)
            self.assertEqual(enabled["status"],"control-applied")
            self.assertTrue(enabled["enabled"])
            self.assertFalse(enabled["uploadAuthorized"])
            # Current hosted first-link table shapes and scoped linker role.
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
            db.execute((ROOT.parents[1]/"customer-native-first-link-candidate.sql").read_text())
            import hashlib
            from uuid import uuid4
            raw=json.dumps([["bfit-first-pushup-v1",'{"history":[]}']],separators=(",",":"))
            digest=hashlib.sha256(raw.encode()).hexdigest()
            request_id=str(uuid4())
            def link(state=enabled,account=aid,request=request_id,rows=raw,expected=digest,source="a"*64,explicit=True):
                db.execute("SELECT set_config('request.jwt.claims',current_setting('fixture.jwt',true),true)")
                args=(account,request,state["identityRevision"],state["consentRevision"],state["epoch"],source,rows,expected,explicit)
                return db.execute("SELECT bfit_account.customer_link_reviewed_native(%s::uuid,%s::uuid,%s,%s,%s,%s,%s,%s,%s) AS result",args).fetchone()["result"]
            for role in ("anon","authenticated","service_role"):
                self.assertFalse(db.execute("SELECT has_function_privilege(%s,'bfit_account.customer_link_reviewed_native(uuid,uuid,bigint,bigint,bigint,text,text,text,boolean)','EXECUTE') AS allowed",(role,)).fetchone()["allowed"])
            self.assertEqual(link(state=initial),held)
            self.assertEqual(link(account=B),held)
            self.assertEqual(link(explicit=False),held)
            self.assertEqual(link(expected="b"*64),held)
            for bad in ("[]",'[["unmapped","{}"]]', '[["bfit-first-pushup-v1","{\\"x\\":1,\\"x\\":2}"]]',raw+" "):
                self.assertEqual(link(rows=bad,expected=hashlib.sha256(bad.encode()).hexdigest()),held)
            self.assertEqual(link()["status"],"committed")
            self.assertEqual(link()["status"],"replay-noop")
            self.assertEqual(link(request=str(uuid4())),held)
            self.assertEqual(link(source="c"*64),held)
            self.assertEqual(db.execute("SELECT body FROM bfit_training_candidate.anchor").fetchone()["body"]["rows"],json.loads(raw))
            print("BFIT_CUSTOMER_NATIVE_FIRST_LINK_PASS; real_postgres=true; rollback_only=true; hosted=false")
            # Recurring writer uses the existing hosted role and event shape.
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
            db.execute((ROOT.parents[1]/"customer-native-increment-candidate.sql").read_text())
            def record(n):
                return json.dumps([["bfit-first-pushup-v1",json.dumps({"history":list(range(n))},separators=(",",":"))]],separators=(",",":"))
            def sha(raw):return hashlib.sha256(raw.encode()).hexdigest()
            intent=str(uuid4())
            def append(state=enabled,account=aid,request=intent,revision=1,prior=raw,next_rows=record(1),source="b"*64,explicit=True,base_digest=None):
                args=(account,request,state["identityRevision"],state["consentRevision"],state["epoch"],revision,base_digest or sha(prior),prior,next_rows,source,sha(next_rows),explicit)
                return db.execute("SELECT bfit_account.customer_append_reviewed_native(%s::uuid,%s::uuid,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) AS result",args).fetchone()["result"]
            def receipt(account=aid,request=intent,source="b"*64):
                return db.execute("SELECT bfit_account.customer_native_receipt(%s::uuid,%s::uuid,1::bigint,%s,%s,%s) AS result",(account,request,sha(raw),sha(record(1)),source)).fetchone()["result"]
            for role in ("anon","authenticated","service_role"):
                for sig in ("customer_append_reviewed_native(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,boolean)","customer_native_receipt(uuid,uuid,bigint,text,text,text)"):
                    self.assertFalse(db.execute("SELECT has_function_privilege(%s,%s,'EXECUTE') AS allowed",(role,"bfit_account."+sig)).fetchone()["allowed"])
            # Separate writer lane, never granted to receipt/history/control or API roles.
            db.execute((ROOT.parents[1]/"customer-native-write-gateway-candidate.sql").read_text())
            native_gateway="bfit_customer_native_write_gateway"
            for table in ("bfit_account.identity","bfit_account.customer_release_gate","bfit_training_candidate.consent","bfit_training_candidate.head","bfit_training_candidate.anchor","bfit_training_candidate.event","bfit_training_candidate.initial_receipt"):
                self.assertFalse(db.execute("SELECT has_table_privilege(%s,%s,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER') AS allowed",(native_gateway,table)).fetchone()["allowed"])
                self.assertFalse(db.execute("SELECT has_any_column_privilege(%s,%s,'SELECT,INSERT,UPDATE,REFERENCES') AS allowed",(native_gateway,table)).fetchone()["allowed"])
            for sig in ("customer_enroll(boolean)","customer_consent_control(uuid,text,bigint,bigint,bigint,boolean)","customer_native_receipt(uuid,uuid,bigint,text,text,text)","customer_session_subject()"):
                self.assertFalse(db.execute("SELECT has_function_privilege(%s,%s,'EXECUTE') AS allowed",(native_gateway,"bfit_account."+sig)).fetchone()["allowed"])
            from technical.backend.customer_native_write_executor import _execute_write_locked,create_customer_native_writer
            from technical.backend.customer_control_executor import ControlHold
            with db.transaction(force_rollback=True):
                verified=db.execute("SELECT current_setting('fixture.jwt',true)::jsonb AS claims").fetchone()["claims"]
                db.execute("SELECT set_config('request.jwt.claims','',true)")
                payload=dict(operation="initial-link",account=aid,request=request_id,identityRevision=enabled["identityRevision"],consentRevision=enabled["consentRevision"],epoch=enabled["epoch"],explicit=True,sourceDigest="a"*64,nextRaw=raw,nextDigest=digest)
                command={"claims":verified,"review":payload}
                def writer_call(c,review):
                    with db.transaction():
                        return _execute_write_locked(db,c,review)
                # This callback verifies fixture bytes only; it is deliberately
                # not evidence of production native semantics or source review.
                def fixture_review(c):
                    exact=json.dumps({"subject":c["claims"]["sub"],"session":c["claims"]["session_id"],"review":c["review"]},ensure_ascii=False,separators=(",",":"),allow_nan=False)
                    return lambda proof:proof==exact
                self.assertEqual(create_customer_native_writer()(db,command),held)
                self.assertEqual(create_customer_native_writer(enabled=True,review_exact=fixture_review(command))(db,command),held)
                with self.assertRaises(ControlHold):writer_call(command,lambda _:False)
                with self.assertRaises(ControlHold):writer_call(command,lambda _:"true")
                with self.assertRaises(ControlHold):writer_call(dict(command,reviewPassed=True),fixture_review(command))
                self.assertEqual(writer_call(command,fixture_review(command))["status"],"replay-noop")
                inc={"claims":verified,"review":dict(payload,operation="increment",request=intent,baseRevision=1,baseDigest=sha(raw),priorRaw=raw,nextRaw=record(1),nextDigest=sha(record(1)),sourceDigest="b"*64)}
                self.assertEqual(writer_call(inc,fixture_review(inc))["status"],"committed")
                self.assertEqual(writer_call(inc,fixture_review(inc))["status"],"replay-noop")
                foreign=dict(inc,review=dict(inc["review"],account=B))
                self.assertEqual(writer_call(foreign,fixture_review(foreign)),held)
                changed=dict(inc,review=dict(inc["review"],nextRaw=record(2),nextDigest=sha(record(2))))
                with self.assertRaises(ControlHold):writer_call(changed,fixture_review(inc))
                self.assertEqual(db.execute("SELECT current_user=session_user AS clean,current_setting('request.jwt.claims',true) AS claims").fetchone(),{"clean":True,"claims":""})
            print("BFIT_CUSTOMER_NATIVE_WRITE_EXECUTOR_PASS; actual_postgres=true; review=structural_fixture; rollback_only=true; hosted=false")
            self.assertEqual(receipt(),held)
            self.assertEqual(append(account=B),held)
            self.assertEqual(append(state=initial),held)
            self.assertEqual(append(explicit=False),held)
            self.assertEqual(append(next_rows=raw),held)
            self.assertEqual(append(base_digest="f"*64),held)
            self.assertEqual(append()["status"],"committed")
            self.assertEqual(append()["status"],"replay-noop")
            self.assertEqual(append(request=str(uuid4())),held)
            self.assertEqual(append(source="c"*64),held)
            self.assertEqual(receipt()["status"],"receipt-verified")
            self.assertEqual(receipt(account=B),held)
            self.assertEqual(receipt(source="c"*64),held)
            for rev in range(2,17):
                self.assertEqual(append(request=str(uuid4()),revision=rev,prior=record(rev-1),next_rows=record(rev))["status"],"committed")
            self.assertEqual(db.execute("SELECT revision FROM bfit_training_candidate.head").fetchone()["revision"],17)
            self.assertEqual(db.execute("SELECT count(*) n FROM bfit_training_candidate.event").fetchone()["n"],16)
            self.assertEqual(db.execute("SELECT body FROM bfit_training_candidate.anchor WHERE revision=17").fetchone()["body"]["rows"],json.loads(record(16)))
            self.assertEqual(db.execute("SELECT event_revision FROM bfit_training_candidate.anchor WHERE revision=17").fetchone()["event_revision"],17)
            self.assertEqual(append()["status"],"replay-noop")
            self.assertEqual(receipt()["status"],"receipt-verified")
            # Independent, read-only replay of the actual rollback-only SQL rows.
            from copy import deepcopy
            from technical.backend.customer_native_replay_review import replay, ReviewHold, canonical
            h=db.execute("SELECT revision,generation,digest FROM bfit_training_candidate.head WHERE account_id=%s",(aid,)).fetchone()
            anchors=db.execute("SELECT revision,digest,body FROM bfit_training_candidate.anchor WHERE account_id=%s ORDER BY revision",(aid,)).fetchall()
            events=db.execute("SELECT revision,intent,base_digest,next_digest,fingerprint,body FROM bfit_training_candidate.event WHERE account_id=%s ORDER BY revision",(aid,)).fetchall()
            initial_receipt=db.execute("SELECT revision,intent,fingerprint,digest FROM bfit_training_candidate.initial_receipt WHERE account_id=%s",(aid,)).fetchone()
            def reconstruct(head=h,aa=anchors,ee=events,rc=initial_receipt,td=h["digest"],tr=h["revision"]):
                return replay(head,aa,ee,rc,trusted_revision=tr,trusted_digest=td)
            self.assertEqual(reconstruct(),record(16))
            # Compare Unicode, literal escapes, and raw inner whitespace to the actual SQL codec.
            unusual=[["bfit-first-pushup-v1",json.dumps({"notes":"café / \\n ☀", "history":[]},ensure_ascii=False)]]
            exact=canonical(unusual)
            self.assertEqual(db.execute("SELECT bfit_account.customer_canonical_native(%s) AS raw",(exact,)).fetchone()["raw"],exact)
            with self.assertRaises(ReviewHold):reconstruct(td="0"*64)
            with self.assertRaises(ReviewHold):reconstruct(tr=16)
            with self.assertRaises(ReviewHold):reconstruct(ee=events[:-1])
            with self.assertRaises(ReviewHold):reconstruct(ee=list(reversed(events)))
            with self.assertRaises(ReviewHold):reconstruct(aa=anchors[:1])
            with self.assertRaises(ReviewHold):reconstruct(aa=anchors+[anchors[0]])
            for field,value in (("newRaw",'{"history":[999]}'),("oldBlobDigest","0"*64),("key","bfit-first-pullup-v1"),("revision",True),("domain","foreign-domain")):
                altered=deepcopy(events)
                altered[0]["body"][field]=value
                with self.assertRaises(ReviewHold):reconstruct(ee=altered)
            for field,value in (("base_digest","0"*64),("next_digest","0"*64),("intent","foreign-intent"),("fingerprint","invalid")):
                altered=deepcopy(events)
                altered[0][field]=value
                with self.assertRaises(ReviewHold):reconstruct(ee=altered)
            altered=deepcopy(events);altered[1]["intent"]=altered[0]["intent"]
            with self.assertRaises(ReviewHold):reconstruct(ee=altered)
            altered=deepcopy(anchors);altered[-1]["body"]["rows"][0][1]='{"history":[]}'
            with self.assertRaises(ReviewHold):reconstruct(aa=altered)
            altered=deepcopy(initial_receipt);altered["digest"]="0"*64
            with self.assertRaises(ReviewHold):reconstruct(rc=altered)
            print("BFIT_CUSTOMER_NATIVE_REPLAY_REVIEW_PASS; actual_sql_rows=true; rollback_only=true; hosted=false; releaseAdmission=false")
            print("BFIT_CUSTOMER_NATIVE_INCREMENT_PASS; real_postgres=true; rollback_only=true; hosted=false")
            # A separate read-only receipt owner and gateway must be able to
            # reconcile both initial and recurring commits without write grants.
            db.execute((ROOT.parents[1]/"customer-native-receipt-reader-candidate.sql").read_text())
            reader="bfit_customer_receipt_reader"
            receipt_gateway="bfit_customer_receipt_gateway"
            def initial_lookup(account=aid,request=request_id,expected=digest):
                return db.execute("SELECT bfit_account.customer_initial_native_receipt(%s::uuid,%s::uuid,%s) AS result",(account,request,expected)).fetchone()["result"]
            def receipt_call(fn):
                db.execute("SET LOCAL ROLE bfit_customer_receipt_gateway")
                try:return fn()
                finally:db.execute("RESET ROLE")
            for role in (reader,receipt_gateway):
                for table in ("bfit_account.identity","bfit_account.customer_release_gate","bfit_training_candidate.consent","bfit_training_candidate.head","bfit_training_candidate.anchor","bfit_training_candidate.event","bfit_training_candidate.initial_receipt"):
                    self.assertFalse(db.execute("SELECT has_table_privilege(%s,%s,'INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER') AS allowed",(role,table)).fetchone()["allowed"])
                    self.assertFalse(db.execute("SELECT has_any_column_privilege(%s,%s,'INSERT,UPDATE') AS allowed",(role,table)).fetchone()["allowed"])
                for sig in ("customer_enroll(boolean)","customer_consent_control(uuid,text,bigint,bigint,bigint,boolean)","customer_link_reviewed_native(uuid,uuid,bigint,bigint,bigint,text,text,text,boolean)","customer_append_reviewed_native(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,boolean)"):
                    self.assertFalse(db.execute("SELECT has_function_privilege(%s,%s,'EXECUTE') AS allowed",(role,"bfit_account."+sig)).fetchone()["allowed"])
            for table in ("bfit_account.identity","bfit_account.customer_release_gate","bfit_training_candidate.consent","bfit_training_candidate.head","bfit_training_candidate.anchor","bfit_training_candidate.event","bfit_training_candidate.initial_receipt"):
                self.assertFalse(db.execute("SELECT has_any_column_privilege(%s,%s,'SELECT') AS allowed",(receipt_gateway,table)).fetchone()["allowed"])
            for role in ("anon","authenticated","service_role","bfit_training_writer","bfit_training_linker"):
                for sig in ("customer_initial_native_receipt(uuid,uuid,text)","customer_native_receipt(uuid,uuid,bigint,text,text,text)"):
                    self.assertFalse(db.execute("SELECT has_function_privilege(%s,%s,'EXECUTE') AS allowed",(role,"bfit_account."+sig)).fetchone()["allowed"])
            self.assertEqual(receipt_call(initial_lookup),{"status":"receipt-verified","revision":1,"digest":digest,"releaseAdmission":False})
            self.assertEqual(receipt_call(receipt)["status"],"receipt-verified")
            self.assertEqual(receipt_call(lambda:initial_lookup(account=B)),held)
            self.assertEqual(receipt_call(lambda:initial_lookup(request=str(uuid4()))),held)
            self.assertEqual(receipt_call(lambda:initial_lookup(expected="0"*64)),held)
            self.assertEqual(receipt_call(lambda:receipt(source="0"*64)),held)
            with db.transaction(force_rollback=True):
                db.execute("UPDATE bfit_training_candidate.anchor SET body=jsonb_set(body,'{digest}',to_jsonb(%s::text)) WHERE revision=1",("0"*64,))
                self.assertEqual(receipt_call(initial_lookup),held)
            print("BFIT_CUSTOMER_NATIVE_RECEIPT_READER_PASS; actual_postgres=true; read_only_owner=true; rollback_only=true; hosted=false")
            # Independent head and bounded history snapshot under a read-only
            # owner, exposed only to a distinct server-side history role.
            db.execute((ROOT.parents[1]/"customer-native-history-reader-candidate.sql").read_text())
            history_gateway="bfit_customer_history_gateway"
            for sig in ("customer_history_head(uuid)","customer_history_snapshot(uuid,bigint,text)","customer_initial_native_receipt(uuid,uuid,text)","customer_native_receipt(uuid,uuid,bigint,text,text,text)"):
                self.assertFalse(db.execute("SELECT has_function_privilege(%s,%s,'EXECUTE') AS allowed",(native_gateway,"bfit_account."+sig)).fetchone()["allowed"])
            def history_call(fn):
                db.execute("SET LOCAL ROLE bfit_customer_history_gateway")
                try:return fn()
                finally:db.execute("RESET ROLE")
            def history_head(account=aid):
                return db.execute("SELECT bfit_account.customer_history_head(%s::uuid) AS result",(account,)).fetchone()["result"]
            def history_snapshot(account=aid,revision=17,expected=h["digest"]):
                return db.execute("SELECT bfit_account.customer_history_snapshot(%s::uuid,%s,%s) AS result",(account,revision,expected)).fetchone()["result"]
            head_result=history_call(history_head)
            self.assertEqual(head_result,dict(h,status="head-verified",releaseAdmission=False))
            packet=history_call(history_snapshot)
            self.assertEqual(packet["status"],"snapshot-ready")
            self.assertFalse(packet["releaseAdmission"])
            self.assertEqual(replay(packet["head"],packet["anchors"],packet["events"],packet["initialReceipt"],trusted_revision=head_result["revision"],trusted_digest=head_result["digest"]),record(16))
            self.assertEqual(history_call(lambda:history_head(B)),held)
            self.assertEqual(history_call(lambda:history_snapshot(account=B)),held)
            self.assertEqual(history_call(lambda:history_snapshot(revision=16)),held)
            self.assertEqual(history_call(lambda:history_snapshot(expected="0"*64)),held)
            for role in ("anon","authenticated","service_role","bfit_customer_receipt_gateway","bfit_training_writer","bfit_training_linker"):
                for sig in ("customer_history_head(uuid)","customer_history_snapshot(uuid,bigint,text)"):
                    self.assertFalse(db.execute("SELECT has_function_privilege(%s,%s,'EXECUTE') AS allowed",(role,"bfit_account."+sig)).fetchone()["allowed"])
            for role in ("bfit_customer_history_reader",history_gateway):
                for table in ("bfit_account.identity","bfit_account.customer_release_gate","bfit_training_candidate.consent","bfit_training_candidate.head","bfit_training_candidate.anchor","bfit_training_candidate.event","bfit_training_candidate.initial_receipt"):
                    self.assertFalse(db.execute("SELECT has_any_column_privilege(%s,%s,'INSERT,UPDATE') AS allowed",(role,table)).fetchone()["allowed"])
                    self.assertFalse(db.execute("SELECT has_table_privilege(%s,%s,'DELETE,TRUNCATE,TRIGGER') AS allowed",(role,table)).fetchone()["allowed"])
            self.assertFalse(db.execute("SELECT has_any_column_privilege(%s,'bfit_training_candidate.event','SELECT') AS allowed",(history_gateway,)).fetchone()["allowed"])
            with db.transaction(force_rollback=True):
                db.execute("DELETE FROM bfit_training_candidate.event WHERE revision=2")
                self.assertEqual(history_call(history_snapshot),held)
            with db.transaction(force_rollback=True):
                db.execute("UPDATE bfit_training_candidate.event SET body=jsonb_set(body,'{newRaw}',to_jsonb(repeat('x',8388609))) WHERE revision=2")
                self.assertEqual(history_call(history_snapshot),held)
            print("BFIT_CUSTOMER_NATIVE_HISTORY_READER_PASS; actual_postgres=true; exact_replay=true; rollback_only=true; hosted=false")
            # New program initialization is separate from replacing an existing
            # family. Keep prior exact records and reuse the same intent namespace.
            db.execute((ROOT.parents[1]/"customer-native-family-addition-candidate.sql").read_text())
            from technical.backend.customer_receipt_executor import _execute_receipt_locked
            from technical.backend.customer_history_executor import _execute_history_locked
            from technical.backend.customer_native_replay_review import canonical
            with db.transaction(force_rollback=True):
                c=db.execute("SELECT current_setting('fixture.jwt',true)::jsonb AS claims").fetchone()["claims"]
                db.execute("SELECT set_config('request.jwt.claims','',true)")
                prior=record(16)
                addition=canonical(sorted(json.loads(prior)+[["bfit-first-pullup-v1",'{"history":[]}']]))
                later=canonical(sorted(json.loads(record(17))+[["bfit-first-pullup-v1",'{"history":[]}']]))
                add_intent=str(uuid4())
                p=dict(operation="add-family",account=aid,request=add_intent,identityRevision=enabled["identityRevision"],consentRevision=enabled["consentRevision"],epoch=enabled["epoch"],explicit=True,sourceDigest="d"*64,baseRevision=17,baseDigest=sha(prior),priorRaw=prior,nextRaw=addition,nextDigest=sha(addition))
                cmd={"claims":c,"review":p}
                # Structural fixture only, no claim of real native initialization.
                def run_write(command):
                    with db.transaction():
                        return _execute_write_locked(db,command,fixture_review(command))
                for invalid in (dict(p,operation="increment"),dict(p,nextRaw=prior,nextDigest=sha(prior)),dict(p,nextRaw=later,nextDigest=sha(later))):
                    with self.assertRaises(ControlHold):run_write(dict(cmd,review=invalid))
                self.assertEqual(run_write(dict(cmd,review=dict(p,account=B))),held)
                self.assertEqual(run_write(cmd),{"status":"committed","revision":18,"digest":sha(addition),"releaseAdmission":False})
                self.assertEqual(run_write(cmd)["status"],"replay-noop")
                next_cmd=dict(cmd,review=dict(p,operation="increment",baseRevision=18,baseDigest=sha(addition),priorRaw=addition,nextRaw=later,nextDigest=sha(later)))
                self.assertEqual(run_write(next_cmd),held) # same intent cannot change operation
                next_cmd["review"]["request"]=str(uuid4())
                self.assertEqual(run_write(next_cmd)["status"],"committed")
                with db.transaction():
                    self.assertEqual(_execute_receipt_locked(db,{"claims":c,"name":"increment-receipt","args":[aid,add_intent,17,sha(prior),sha(addition),"d"*64]})["status"],"receipt-verified")
                with db.transaction():
                    recovered=_execute_history_locked(db,{"claims":c,"account":aid})
                self.assertEqual(recovered["rows"],json.loads(later))
                self.assertEqual(recovered["revision"],19)
                self.assertEqual(recovered["digest"],sha(later))
                self.assertEqual(db.execute("SELECT body->>'domain' AS domain FROM bfit_training_candidate.event WHERE revision=18").fetchone()["domain"],"customer-native-family-addition-v1")
                for role in ("anon","authenticated","service_role",history_gateway,receipt_gateway):
                    self.assertFalse(db.execute("SELECT has_function_privilege(%s,'bfit_account.customer_add_reviewed_native_family(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,boolean)','EXECUTE') AS allowed",(role,)).fetchone()["allowed"])
                print("BFIT_CUSTOMER_NEW_FAMILY_SQL_PASS; actual_postgres=true; structural_fixture=true; independent_replay=true; rollback_only=true; hosted=false")
            # Optional actual guest-browser source qualification, same disposable
            # database transaction. Packet is process-local CI evidence from
            # the sealed reviewer; never a customer-supplied proof API.
            packet=_native_browser_packet
            if packet is not None:
                self.assertEqual(os.environ.get("CI"),"true")
                self.assertEqual(os.environ.get("BFIT_CUSTOMER_SUBSET_SQL"),"1")
                from technical.backend.customer_initial_link_review import prepare_initial_link,raw as encode_source
                from technical.backend.customer_native_review_worker import create_fixture_worker
                from technical.backend.customer_receipt_executor import _execute_receipt_locked
                from technical.backend.customer_history_executor import _execute_history_locked
                with db.transaction(force_rollback=True):
                    # Replace only synthetic structural rows within this savepoint.
                    for table in ("initial_receipt","anchor","event","head"):
                        db.execute("DELETE FROM bfit_training_candidate."+table+" WHERE account_id=%s",(aid,))
                    source,proof=packet["snapshot"],packet["proof"]
                    self.assertEqual(proof["subject"],A)
                    fresh=db.execute("SELECT floor(extract(epoch FROM clock_timestamp()))::bigint AS n").fetchone()["n"]
                    c=dict(claims,iat=fresh-1,exp=fresh+240)
                    db.execute("SELECT set_config('fixture.jwt',%s,true)",(json.dumps(c),))
                    db.execute("SELECT set_config('fixture.uid',%s,true)",(A,))
                    db.execute("SELECT set_config('request.jwt.claims','',true)")
                    request=str(uuid4())
                    consent=dict(subject=A,session=S,account=aid,request=request,identityRevision=enabled["identityRevision"],consentRevision=enabled["consentRevision"],epoch=enabled["epoch"],sourceRevision=proof["sourceRevision"],sourceDigest=proof["sourceDigest"],nextDigest=proof["nextDigest"],explicit=True)
                    source_worker,_=create_fixture_worker(packet["fixtureClock"])
                    def actual_proof(subject,source_raw):
                        self.assertEqual(subject,A)
                        self.assertEqual(sha(source_raw),proof["sourceDigest"])
                        computed=source_worker(subject,source_raw)
                        self.assertEqual(computed,proof)
                        return computed
                    command,review_exact=prepare_initial_link(claims=c,consent=consent,source_json=encode_source(source),review_native=actual_proof)
                    receipt_command={"claims":c,"name":"initial-receipt","args":[aid,request,proof["nextDigest"]]}
                    with db.transaction():
                        self.assertEqual(_execute_receipt_locked(db,receipt_command),held)
                    # Full service request assembly against actual rollback
                    # database cores. Dedicated login wrappers are exercised
                    # separately; here a CI-only lane shim preserves the
                    # enclosing disposable transaction.
                    from unittest.mock import patch
                    from technical.backend import customer_service_candidate as service_module
                    ref="a"*64; ticket="b"*64
                    opened=[];tickets={}
                    class Lane:
                        def __init__(self,name):self.name=name;self.closed=False
                        def close(self):self.closed=True
                    def open_lane(name):
                        handle=Lane(name);opened.append(handle);return handle
                    def consume_confirmation(token,binding):
                        return tickets.pop(token,None)==binding
                    def attach_confirmation(request):
                        tickets[ticket]={"sessionRef":ref,"subject":A,"session":S,"account":aid,"operation":request["operation"],"requestDigest":sha(encode_source(request))}
                        return dict(request,confirmation=ticket)
                    def invoke_receipt(handle,cmd):
                        self.assertEqual(handle.name,"receipt")
                        with db.transaction():return _execute_receipt_locked(db,cmd)
                    def invoke_writer(*,enabled,review_exact):
                        self.assertTrue(enabled)
                        def execute(handle,cmd):
                            self.assertEqual(handle.name,"writer")
                            with db.transaction():return _execute_write_locked(db,cmd,review_exact)
                        return execute
                    svc=service_module.create_customer_service(enabled=True,resolve_session=lambda token:{"account":aid,"claims":c} if token==ref else None,consume_confirmation=consume_confirmation,connect_lane=open_lane,review_native=actual_proof,review_transition=lambda *_:False)
                    def call_service(v):
                        return svc(ref,encode_source(v))
                    req={k:v for k,v in consent.items() if k not in ("subject","session")}
                    req.update(operation="initial-link",source=encode_source(source))
                    lookup={"operation":"initial-receipt","account":aid,"request":request,"nextDigest":proof["nextDigest"]}
                    with patch.object(service_module,"create_customer_native_writer",invoke_writer),patch.object(service_module,"execute_customer_receipt",invoke_receipt):
                        self.assertEqual(call_service(lookup),held)
                        self.assertEqual(call_service(dict(req,confirmation=ticket)),held)
                        self.assertEqual(call_service(dict(req,confirmation=ticket,claims=c)),held)
                        self.assertEqual(call_service(dict(lookup,account=B)),held)
                        confirmed=attach_confirmation(req)
                        written=call_service(confirmed)
                        self.assertEqual(call_service(confirmed),held)
                        self.assertEqual(call_service(lookup),dict(written,status="receipt-verified"))
                        self.assertTrue(all(x.closed for x in opened))
                    print("BFIT_CUSTOMER_SERVICE_INITIAL_RECEIPT_PASS; actual_postgres_cores=true; native_worker=true; confirmation=simulated; dedicated_writer_login=false; hosted=false")
                    self.assertEqual(written,{"status":"committed","revision":1,"digest":proof["nextDigest"],"releaseAdmission":False})
                    with db.transaction():
                        self.assertEqual(_execute_write_locked(db,command,review_exact)["status"],"replay-noop")
                    with db.transaction():
                        self.assertEqual(_execute_receipt_locked(db,receipt_command),dict(written,status="receipt-verified"))
                    with db.transaction():
                        readback=_execute_history_locked(db,{"claims":c,"account":aid})
                    self.assertEqual(readback["rows"],json.loads(proof["nextRaw"]))
                    self.assertEqual(readback["digest"],proof["nextDigest"])
                    self.assertEqual(readback["revision"],1)
                    self.assertFalse(readback["restoreAuthorized"])
                    self.assertEqual(db.execute("SELECT count(*) n FROM bfit_training_candidate.anchor WHERE account_id=%s",(aid,)).fetchone()["n"],1)
                    self.assertEqual(db.execute("SELECT count(*) n FROM bfit_training_candidate.event WHERE account_id=%s",(aid,)).fetchone()["n"],0)
                    if "increment" in packet:
                        from technical.backend.customer_increment_review import prepare_increment
                        from technical.backend.customer_native_replay_review import ReviewHold
                        following=packet["increment"]
                        next_source,next_proof=following["snapshot"],following["proof"]
                        observed=following["transition"]
                        inc_consent=dict(consent,request=str(uuid4()),operation="increment",baseRevision=1,baseDigest=proof["nextDigest"],sourceRevision=next_proof["sourceRevision"],sourceDigest=next_proof["sourceDigest"],nextDigest=next_proof["nextDigest"])
                        def read_history(cmd):
                            with db.transaction():return _execute_history_locked(db,cmd)
                        next_worker,strength_worker=create_fixture_worker(following["fixtureClock"])
                        def next_review(subject,source_raw):
                            self.assertEqual(subject,A)
                            self.assertEqual(sha(source_raw),next_proof["sourceDigest"])
                            computed=next_worker(subject,source_raw)
                            self.assertEqual(computed,next_proof)
                            return computed
                        # Exact independent strength evidence from the same
                        # isolated browser qualification, never a client flag.
                        def transition_review(evidence,source_raw):
                            e=json.loads(evidence)
                            return e==dict(observed,subject=A,session=S,account=aid,operation="increment",baseRevision=1,baseDigest=proof["nextDigest"],nextDigest=next_proof["nextDigest"]) and source_raw==encode_source(next_source) and strength_worker(evidence,source_raw)
                        def prepare_inc(conf=inc_consent,transition=transition_review):
                            return prepare_increment(claims=c,consent=conf,source_json=encode_source(next_source),read_history=read_history,review_native=next_review,review_transition=transition)
                        for conf,reviewer in ((dict(inc_consent,baseDigest="0"*64),transition_review),(dict(inc_consent,operation="add-family"),transition_review),(inc_consent,lambda *_:False)):
                            with self.assertRaises(ReviewHold):prepare_inc(conf,reviewer)
                        worker_evidence=dict(observed,subject=A,session=S,account=aid,operation="increment",baseRevision=1,baseDigest=proof["nextDigest"],nextDigest=next_proof["nextDigest"])
                        self.assertTrue(strength_worker(encode_source(worker_evidence),encode_source(next_source)))
                        for altered in (dict(worker_evidence,sourceDigest="0"*64),dict(worker_evidence,baseDigest="0"*64),dict(worker_evidence,operation="add-family"),dict(worker_evidence,key="bfit-weekend-warrior-v1"),dict(worker_evidence,proof=True)):
                            self.assertFalse(strength_worker(encode_source(altered),encode_source(next_source)))
                        invalid_source=dict(next_source,quarantined=True)
                        self.assertFalse(strength_worker(encode_source(worker_evidence),encode_source(invalid_source)))
                        self.assertEqual(next_worker(A,encode_source(invalid_source))["status"],"review-required")
                        print("BFIT_CUSTOMER_SEPARATE_NATIVE_WORKER_PASS; denial_cases=7; hosted=false")
                        inc_cmd,inc_check=prepare_inc()
                        changed=dict(inc_cmd,review=dict(inc_cmd["review"],request=str(uuid4())))
                        with self.assertRaises(ControlHold):
                            with db.transaction():_execute_write_locked(db,changed,inc_check)
                        def invoke_history(handle,cmd):
                            self.assertEqual(handle.name,"history")
                            with db.transaction():return _execute_history_locked(db,cmd)
                        svc2=service_module.create_customer_service(enabled=True,resolve_session=lambda token:{"account":aid,"claims":c} if token==ref else None,consume_confirmation=consume_confirmation,connect_lane=open_lane,review_native=next_review,review_transition=transition_review)
                        req2={k:v for k,v in inc_consent.items() if k not in ("subject","session")}
                        req2["source"]=encode_source(next_source)
                        lookup2={"operation":"increment-receipt","account":aid,"request":inc_consent["request"],"baseRevision":1,"baseDigest":proof["nextDigest"],"nextDigest":next_proof["nextDigest"],"sourceDigest":next_proof["sourceDigest"]}
                        with patch.object(service_module,"execute_customer_history",invoke_history),patch.object(service_module,"create_customer_native_writer",invoke_writer),patch.object(service_module,"execute_customer_receipt",invoke_receipt):
                            self.assertEqual(svc2(ref,encode_source(lookup2)),held)
                            confirmed2=attach_confirmation(req2)
                            result2=svc2(ref,encode_source(confirmed2))
                            self.assertEqual(result2,{"status":"committed","revision":2,"digest":next_proof["nextDigest"],"releaseAdmission":False})
                            self.assertEqual(svc2(ref,encode_source(confirmed2)),held)
                            self.assertEqual(svc2(ref,encode_source(lookup2)),dict(result2,status="receipt-verified"))
                            self.assertTrue(all(x.closed for x in opened))
                        print("BFIT_CUSTOMER_SERVICE_RECURRING_PASS; actual_postgres_cores=true; native_worker=true; confirmation=simulated; dedicated_writer_login=false; hosted=false")
                        with db.transaction():
                            self.assertEqual(_execute_write_locked(db,inc_cmd,inc_check)["status"],"replay-noop")
                        with db.transaction():
                            rec=_execute_receipt_locked(db,{"claims":c,"name":"increment-receipt","args":[aid,inc_consent["request"],1,proof["nextDigest"],next_proof["nextDigest"],next_proof["sourceDigest"]]})
                        self.assertEqual(rec,{"status":"receipt-verified","revision":2,"digest":next_proof["nextDigest"],"releaseAdmission":False})
                        recovered=read_history({"claims":c,"account":aid})
                        self.assertEqual(recovered["rows"],json.loads(next_proof["nextRaw"]))
                        self.assertEqual(recovered["revision"],2)
                        with self.assertRaises(ReviewHold):prepare_inc()
                        print("BFIT_CUSTOMER_ACTUAL_RECURRING_SQL_PASS; native_strength_replay=true; independent_worker=true; binder=true; actual_postgres=true; rollback_only=true; hosted=false")
                        if "addition" in packet:
                            added=packet["addition"]
                            add_source,add_proof=added["snapshot"],added["proof"]
                            add_observed=added["transition"]
                            add_consent=dict(consent,request=str(uuid4()),operation="add-family",baseRevision=2,baseDigest=next_proof["nextDigest"],sourceRevision=add_proof["sourceRevision"],sourceDigest=add_proof["sourceDigest"],nextDigest=add_proof["nextDigest"])
                            add_worker,_=create_fixture_worker(added["fixtureClock"])
                            def add_review(subject,source_raw):
                                self.assertEqual(subject,A)
                                self.assertEqual(sha(source_raw),add_proof["sourceDigest"])
                                computed=add_worker(subject,source_raw)
                                self.assertEqual(computed,add_proof)
                                return computed
                            # Trusted CI observation only. Native semantic source
                            # validation and actual UI initialization occurred
                            # upstream; never a customer-supplied verdict.
                            def addition_review(evidence,source_raw):
                                e=json.loads(evidence)
                                return e==dict(add_observed,subject=A,session=S,account=aid,operation="add-family",baseRevision=2,baseDigest=next_proof["nextDigest"],nextDigest=add_proof["nextDigest"]) and source_raw==encode_source(add_source)
                            def prepare_add(conf=add_consent,transition=addition_review):
                                return prepare_increment(claims=c,consent=conf,source_json=encode_source(add_source),read_history=read_history,review_native=add_review,review_transition=transition)
                            for conf,reviewer in ((dict(add_consent,baseRevision=1),addition_review),(dict(add_consent,operation="increment"),addition_review),(add_consent,lambda *_:False)):
                                with self.assertRaises(ReviewHold):prepare_add(conf,reviewer)
                            add_cmd,add_check=prepare_add()
                            with self.assertRaises(ControlHold):
                                with db.transaction():_execute_write_locked(db,dict(add_cmd,review=dict(add_cmd["review"],request=str(uuid4()))),add_check)
                            with db.transaction():
                                self.assertEqual(_execute_write_locked(db,add_cmd,add_check),{"status":"committed","revision":3,"digest":add_proof["nextDigest"],"releaseAdmission":False})
                            with db.transaction():
                                self.assertEqual(_execute_write_locked(db,add_cmd,add_check)["status"],"replay-noop")
                            with db.transaction():
                                rec=_execute_receipt_locked(db,{"claims":c,"name":"increment-receipt","args":[aid,add_consent["request"],2,next_proof["nextDigest"],add_proof["nextDigest"],add_proof["sourceDigest"]]})
                            self.assertEqual(rec,{"status":"receipt-verified","revision":3,"digest":add_proof["nextDigest"],"releaseAdmission":False})
                            restored=read_history({"claims":c,"account":aid})
                            self.assertEqual(restored["rows"],json.loads(add_proof["nextRaw"]))
                            self.assertEqual(restored["revision"],3)
                            self.assertTrue(all(dict(restored["rows"])[k]==v for k,v in recovered["rows"]))
                            self.assertEqual(len(restored["rows"]),len(recovered["rows"])+1)
                            with db.transaction():
                                self.assertEqual(_execute_receipt_locked(db,receipt_command)["status"],"receipt-verified")
                            with self.assertRaises(ReviewHold):prepare_add()
                            print("BFIT_CUSTOMER_ACTUAL_ADDITIONAL_PROGRAM_SQL_PASS; source=actual_weekend_warrior; preserved_prior=true; binder=true; actual_postgres=true; rollback_only=true; hosted=false")
                    foreign=dict(receipt_command,args=[B,request,proof["nextDigest"]])
                    with db.transaction():
                        self.assertEqual(_execute_receipt_locked(db,foreign),held)
                    db.execute("UPDATE bfit_account.customer_release_gate SET enabled=false")
                    with db.transaction():
                        self.assertEqual(_execute_receipt_locked(db,receipt_command),held)
                    with db.transaction():
                        self.assertEqual(_execute_write_locked(db,command,review_exact),held)
                    self.assertEqual(db.execute("SELECT current_user=session_user AS clean,current_setting('request.jwt.claims',true) AS claims").fetchone(),{"clean":True,"claims":""})
                    print("BFIT_CUSTOMER_BROWSER_SOURCE_SQL_ROUNDTRIP_PASS; records="+str(proof["recordCount"])+"; actual_postgres=true; native_proof=sealed_browser_fixture; rollback_only=true; hosted=false")
            # Actual least-privilege gateway role, not a browser/public grant.
            db.execute((ROOT.parents[1]/"customer-account-gateway-role-candidate.sql").read_text())
            gateway="bfit_customer_control_gateway"
            flags=db.execute("SELECT rolcanlogin,rolinherit,rolbypassrls,rolcreatedb,rolcreaterole,rolreplication,rolsuper FROM pg_roles WHERE rolname=%s",(gateway,)).fetchone()
            self.assertTrue(all(v is False for v in flags.values()))
            for role in ("anon","authenticated","service_role"):
                self.assertFalse(db.execute("SELECT pg_has_role(%s,%s,'MEMBER') AS allowed",(role,gateway)).fetchone()["allowed"])
            for sig in ("customer_session_subject()","customer_canonical_native(text)","customer_link_reviewed_native(uuid,uuid,bigint,bigint,bigint,text,text,text,boolean)","customer_append_reviewed_native(uuid,uuid,bigint,bigint,bigint,bigint,text,text,text,text,text,boolean)","customer_native_receipt(uuid,uuid,bigint,text,text,text)"):
                self.assertFalse(db.execute("SELECT has_function_privilege(%s,%s,'EXECUTE') AS allowed",(gateway,"bfit_account."+sig)).fetchone()["allowed"])
            for table in ("bfit_account.identity","bfit_account.customer_release_gate","bfit_training_candidate.consent","bfit_training_candidate.head","bfit_training_candidate.anchor","bfit_training_candidate.event","bfit_training_candidate.initial_receipt"):
                self.assertFalse(db.execute("SELECT has_table_privilege(%s,%s,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') AS allowed",(gateway,table)).fetchone()["allowed"])
                self.assertFalse(db.execute("SELECT has_any_column_privilege(%s,%s,'SELECT,INSERT,UPDATE,REFERENCES') AS allowed",(gateway,table)).fetchone()["allowed"])
            def gateway_call(fn):
                db.execute("SET LOCAL ROLE bfit_customer_control_gateway")
                try:return fn()
                finally:db.execute("RESET ROLE")
            self.assertEqual(gateway_call(lambda:enroll(False)),held)
            self.assertEqual(gateway_call(enroll)["accountId"],aid)
            self.assertEqual(gateway_call(lambda:control(aid,"inspect")),control(aid,"inspect"))
            self.assertEqual(gateway_call(lambda:control(B,"inspect")),held)
            # A fresh token for the same current provider session is accepted;
            # old/stale or changed-session claims cannot enter the control lane.
            check(A,iat=t,exp=t+300)
            self.assertEqual(gateway_call(lambda:control(aid,"inspect"))["status"],"account-state")
            check(iat=t-301)
            self.assertEqual(gateway_call(lambda:control(aid,"inspect")),held)
            check(session_id=B)
            self.assertEqual(gateway_call(enroll),held)
            check(A)
            db.execute("UPDATE bfit_account.customer_release_gate SET enabled=false")
            self.assertEqual(gateway_call(enroll),held)
            db.execute("UPDATE bfit_account.customer_release_gate SET enabled=true")
            print("BFIT_CUSTOMER_CONTROL_GATEWAY_ROLE_PASS; real_postgres=true; simulated_claims=true; rollback_only=true; hosted=false")
            # Rebind the simulated auth helpers to the same request.jwt.claims
            # setting consumed by the production SQL candidate, not fixture.uid.
            # Everything runs in a savepoint inside the outer rollback fixture.
            from technical.backend.customer_control_executor import _execute_locked,ControlHold,execute_customer_control
            with db.transaction(force_rollback=True):
                db.execute("""CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE
                  AS $test$ SELECT coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $test$""")
                db.execute("""CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
                  AS $test$ SELECT (auth.jwt()->>'sub')::uuid $test$""")
                db.execute("SELECT set_config('request.jwt.claims','',true)")
                fresh_t=db.execute("SELECT floor(extract(epoch FROM clock_timestamp()))::bigint n").fetchone()["n"]
                verified=dict(claims,iat=fresh_t-1,exp=fresh_t+240)
                def command(args,name="control",c=verified):
                    return {"name":name,"args":args,"claims":c}
                def run(c):
                    with db.transaction():
                        return _execute_locked(db,c)
                inspect=[aid,"inspect",None,None,None,False]
                self.assertEqual(run(command(inspect)),dict(enabled,status="account-state"))
                self.assertEqual(run(command([True],"enroll"))["accountId"],aid)
                self.assertEqual(run(command([B,"inspect",None,None,None,False])),held)
                self.assertEqual(run(command(inspect,c=dict(verified,session_id=B))),held)
                self.assertEqual(run(command(inspect,c=dict(verified,iat=fresh_t-301))),held)
                for bad in (command(inspect,c=dict(verified,user_metadata={"role":"admin"})),command(inspect,c=dict(verified,role="service_role")),command([True],"native-write"),command([aid,"pause",True,0,1,True]),command([aid,"initialize",None,None,None,True]),command([aid,"inspect",None,None,None,True])):
                    with self.assertRaises(ControlHold):run(bad)
                db.execute("SELECT set_config('request.jwt.claims','{}',true)")
                with self.assertRaises(ControlHold):run(command(inspect))
                db.execute("SELECT set_config('request.jwt.claims','',true)")
                # Run an actual consent transition, then verify claims and role
                # were cleared even within the containing test transaction.
                p=run(command([aid,"pause",enabled["identityRevision"],enabled["consentRevision"],enabled["epoch"],True]))
                self.assertEqual(p["lifecycle"],"paused")
                self.assertFalse(p["enabled"])
                self.assertEqual(run(command(inspect))["lifecycle"],"paused")
                self.assertEqual(run(command([aid,"pause",enabled["identityRevision"],enabled["consentRevision"],enabled["epoch"],True])),held)
                self.assertEqual(db.execute("SELECT current_user=session_user AS clean, current_setting('request.jwt.claims',true) AS claims").fetchone(),{"clean":True,"claims":""})
                self.assertEqual(execute_customer_control(db,command(inspect)),held) # no borrowed transaction
                from technical.backend.customer_receipt_executor import _execute_receipt_locked,execute_customer_receipt
                def run_receipt(c):
                    with db.transaction():
                        return _execute_receipt_locked(db,c)
                initial_command=command([aid,request_id,digest],"initial-receipt")
                increment_command=command([aid,intent,1,sha(raw),sha(record(1)),"b"*64],"increment-receipt")
                self.assertEqual(run_receipt(initial_command)["status"],"receipt-verified")
                self.assertEqual(run_receipt(increment_command)["status"],"receipt-verified")
                self.assertEqual(run_receipt(command([B,request_id,digest],"initial-receipt")),held)
                self.assertEqual(run_receipt(command([aid,request_id,digest],"initial-receipt",dict(verified,session_id=B))),held)
                for bad in (command([aid,request_id,digest],"native-write"),command([aid,request_id,"invalid"],"initial-receipt"),command([aid,intent,True,sha(raw),sha(record(1)),"b"*64],"increment-receipt")):
                    with self.assertRaises(ControlHold):run_receipt(bad)
                self.assertEqual(execute_customer_receipt(db,initial_command),held)
                self.assertEqual(db.execute("SELECT current_user=session_user AS clean, current_setting('request.jwt.claims',true) AS claims").fetchone(),{"clean":True,"claims":""})
                print("BFIT_CUSTOMER_RECEIPT_EXECUTOR_PASS; actual_postgres=true; rollback_only=true; hosted=false")
                from technical.backend.customer_history_executor import _execute_history_locked,execute_customer_history
                from technical.backend.customer_native_replay_review import ReviewHold
                def history_command(account=aid,c=verified):
                    return {"account":account,"claims":c}
                def run_history(c):
                    with db.transaction():
                        return _execute_history_locked(db,c)
                result=run_history(history_command())
                self.assertEqual(result,{"status":"history-integrity-verified","revision":17,"digest":h["digest"],"rows":json.loads(record(16)),"semanticVerified":False,"restoreAuthorized":False,"releaseAdmission":False})
                for bad in (history_command(B),history_command(c=dict(verified,session_id=B)),history_command(c=dict(verified,iat=fresh_t-301)),dict(history_command(),operation="restore")):
                    with self.assertRaises(ControlHold):run_history(bad)
                with db.transaction(force_rollback=True):
                    db.execute("UPDATE bfit_training_candidate.event SET body=jsonb_set(body,'{newBlobDigest}',to_jsonb(%s::text)) WHERE revision=2",("0"*64,))
                    with self.assertRaises(ReviewHold):run_history(history_command())
                self.assertEqual(execute_customer_history(db,history_command()),held)
                self.assertEqual(db.execute("SELECT current_user=session_user AS clean,current_setting('request.jwt.claims',true) AS claims").fetchone(),{"clean":True,"claims":""})
                print("BFIT_CUSTOMER_HISTORY_EXECUTOR_PASS; actual_postgres=true; independent_replay=true; rollback_only=true; hosted=false")
                # Full cross-language HTTP -> verified claim projection ->
                # parameterized restricted PostgreSQL executor -> HTTP response.
                # Child has fictional credentials only and no DSN or network.
                import subprocess,select,shutil
                node=shutil.which("node")
                self.assertIsNotNone(node,"Node runtime required for integrated contract")
                def bridge(payload,c=verified):
                    path=Path(__file__).with_name("customer_control_http_bridge.fixture.mjs")
                    with subprocess.Popen([node,str(path)],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,env={"BFIT_CONTROL_BRIDGE_FIXTURE":"1"}) as child:
                        def send(value):
                            child.stdin.write((json.dumps(value,separators=(",",":"))+chr(10)).encode())
                            child.stdin.flush()
                        def receive():
                            self.assertTrue(select.select([child.stdout],[],[],15)[0],"fixture response deadline")
                            data=child.stdout.readline(16384)
                            self.assertTrue(data and len(data)<16384)
                            return json.loads(data)
                        try:
                            send({"claims":c,"payload":payload,"now":fresh_t})
                            response=receive()
                            if response["kind"]=="execute":
                                projection=response["command"]
                                self.assertEqual(set(projection["claims"]),set(verified))
                                send(run(projection))
                                response=receive()
                            child.stdin.close()
                            self.assertEqual(child.wait(timeout=10),0)
                            self.assertEqual(response["kind"],"response")
                            self.assertEqual(response["cache"],"no-store")
                            self.assertFalse(response["body"]["releaseAdmission"])
                            return response
                        finally:
                            if child.poll() is None:child.kill();child.wait(timeout=5)
                got=bridge({"operation":"inspect","account":aid},dict(verified,user_metadata={"role":"admin"}))
                self.assertEqual((got["status"],got["invoked"],got["body"]["lifecycle"]),(200,1,"paused"))
                got=bridge({"operation":"inspect","account":B})
                self.assertEqual((got["status"],got["invoked"],got["body"]),(409,1,held))
                got=bridge({"operation":"inspect","account":aid},dict(verified,session_id=B))
                self.assertEqual((got["status"],got["invoked"],got["body"]),(409,1,held))
                got=bridge({"operation":"inspect","account":aid},dict(verified,iat=fresh_t-301))
                self.assertEqual((got["status"],got["invoked"]),(401,0))
                got=bridge({"operation":"append","account":aid})
                self.assertEqual((got["status"],got["invoked"]),(400,0))
                print("BFIT_CUSTOMER_CONTROL_HTTP_SQL_BRIDGE_PASS; fictional_provider=true; real_postgres=true; rollback_only=true; hosted=false")
                db.execute("UPDATE bfit_account.customer_release_gate SET enabled=false")
                self.assertEqual(run(command(inspect)),held)
            print("BFIT_CUSTOMER_CONTROL_EXECUTOR_PASS; actual_postgres=true; rollback_only=true; provider_claims=simulated; hosted=false")
            self.assertEqual(control(aid,"pause",initial,True),held)
            paused=control(aid,"pause",enabled,True)
            self.assertEqual(paused["lifecycle"],"paused")
            self.assertFalse(paused["enabled"])
            self.assertEqual(link(),held)
            self.assertEqual(append(),held)
            self.assertEqual(receipt_call(receipt)["status"],"receipt-verified")
            self.assertEqual(receipt_call(initial_lookup)["status"],"receipt-verified")
            self.assertEqual(history_call(history_head)["status"],"head-verified")
            self.assertEqual(db.execute("SELECT count(*) n FROM bfit_training_candidate.anchor").fetchone()["n"],2)
            self.assertEqual(enroll()["consent"]["lifecycle"],"paused")
            resumed=control(aid,"resume",paused,True)
            self.assertEqual(resumed["lifecycle"],"active")
            self.assertFalse(resumed["enabled"])
            deleted=control(aid,"request-deletion",resumed,True)
            self.assertEqual(deleted["lifecycle"],"deletion-review")
            self.assertEqual(history_call(history_head),held)
            self.assertEqual(history_call(history_snapshot),held)
            self.assertEqual(receipt_call(initial_lookup),held)
            self.assertEqual(receipt_call(receipt),held)
            self.assertEqual(enroll(),held)
            self.assertEqual(control(aid,"enable-sync",deleted,True),held)
            self.assertEqual(db.execute("SELECT count(*) n FROM bfit_account.identity").fetchone()["n"],1)
            self.assertEqual(db.execute("SELECT count(*) n FROM bfit_training_candidate.consent").fetchone()["n"],1)
            db.execute("UPDATE bfit_account.customer_release_gate SET enabled=false")
            self.assertEqual(control(aid,"inspect"),held)
            print("BFIT_CUSTOMER_ENROLLMENT_CONTROL_PASS; real_postgres=true; rollback_only=true; hosted=false")

