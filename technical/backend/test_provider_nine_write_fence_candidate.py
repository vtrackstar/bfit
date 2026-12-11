"""Real local PostgreSQL composition; no hosted auth, provider or permissions."""
import copy,os,time,unittest
from contextlib import nullcontext
from unittest.mock import patch
from uuid import uuid4
from .store import connect,migrate
from .contracts import Hold
from .provider_nine_write_fence_candidate import prepare_nine_session
from .initial_nine_link_durable import initial_commit
from .increment_nine_durable import commit_increment
from .nine_family_server_preflight import snapshot_digest,candidate_digest
from . import increment_nine_durable as writer
from .test_provider_enrollment_session_candidate import CONFIG,ROOT,A,B,S

@unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN"),"isolated PostgreSQL required")
class ProviderNineFenceTests(unittest.TestCase):
    def test_existing_native_writer_session_consent_binding(self):
        with connect() as db:
            migrate(db)
            with db.transaction(force_rollback=True):
                db.execute("CREATE ROLE anon NOLOGIN")
                db.execute("CREATE ROLE authenticated NOLOGIN")
                db.execute("CREATE ROLE service_role NOLOGIN BYPASSRLS")
                db.execute("CREATE SCHEMA auth")
                db.execute("CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULL::uuid $$")
                db.execute("CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT '{}'::jsonb $$")
                db.execute("CREATE TABLE auth.users(id uuid PRIMARY KEY,email_confirmed_at timestamptz,is_anonymous boolean,deleted_at timestamptz,banned_until timestamptz)")
                db.execute("CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES auth.users(id),not_after timestamptz)")
                db.execute((ROOT/"20261208000100_account_identity.sql").read_text())
                # Existing hosted consent column contract, mock rows only.
                db.execute("CREATE SCHEMA bfit_training_candidate")
                db.execute("CREATE TABLE bfit_training_candidate.consent(account_id uuid PRIMARY KEY REFERENCES bfit_account.identity,revision bigint NOT NULL,epoch bigint NOT NULL,enabled boolean NOT NULL DEFAULT false)")
                account=str(uuid4());other=str(uuid4())
                db.execute("INSERT INTO auth.users VALUES (%s,now(),false,NULL,NULL),(%s,now(),false,NULL,NULL)",(A,B))
                db.execute("INSERT INTO auth.sessions VALUES (%s,%s,NULL)",(S,A))
                db.execute("INSERT INTO bfit_account.identity(account_id,auth_subject) VALUES (%s,%s),(%s,%s)",(account,A,other,B))
                db.execute("INSERT INTO bfit_training_candidate.consent VALUES (%s,1,2,false),(%s,1,2,true)",(account,other))
                t=int(time.time())
                p=dict(verified=True,iss=CONFIG["issuer"],aud="authenticated",sub=A,iat=t-1,exp=t+240,session_id=S,alg="ES256")
                def prepare(**kw):
                    options=dict(explicit=True,fictional=True);options.update(kw)
                    return prepare_nine_session(db,"fixture.synthetic.proof",CONFIG,lambda *a,**k:p,t,**options)
                with self.assertRaises(Hold):prepare()
                db.execute("UPDATE bfit_training_candidate.consent SET enabled=true WHERE account_id=%s",(account,))
                with self.assertRaises(Hold):prepare(explicit=False)
                with self.assertRaises(Hold):prepare(fictional=False)
                scope,guard=prepare()
                owner,tenant=scope["subject"],scope["tenant"]
                self.assertEqual(owner,"fixture-owner-"+account.replace("-",""))
                self.assertEqual(guard(db),scope)
                for sql in (
                    "UPDATE bfit_account.identity SET lifecycle='paused' WHERE auth_subject=%s",
                    "UPDATE bfit_account.identity SET revision=revision+1 WHERE auth_subject=%s",
                    "UPDATE auth.users SET is_anonymous=true WHERE id=%s",
                    "UPDATE auth.users SET email_confirmed_at=NULL WHERE id=%s",
                    "UPDATE auth.sessions SET not_after=now()-interval '1 minute' WHERE user_id=%s",
                    "DELETE FROM auth.sessions WHERE user_id=%s",
                ):
                    with db.transaction(force_rollback=True):
                        db.execute(sql,(A,))
                        with self.assertRaises(Hold):guard(db)
                for sql in ("UPDATE bfit_training_candidate.consent SET enabled=false WHERE account_id=%s",
                            "UPDATE bfit_training_candidate.consent SET revision=revision+1 WHERE account_id=%s",
                            "UPDATE bfit_training_candidate.consent SET epoch=epoch+1 WHERE account_id=%s"):
                    with db.transaction(force_rollback=True):
                        db.execute(sql,(account,))
                        with self.assertRaises(Hold):guard(db)
                # Reuse the real existing native manifest/blob/receipt writer.
                # The outer rollback fixture shares a single local connection;
                # actual concurrent-writer tests remain in the existing suite.
                key="bfit.conditioning.public.v1"
                prior=[[key,'{"app":{"revision":5,"history":{"external":[{"id":"a"}]}}}']]
                next_rows=[[key,'{"app":{"revision":6,"history":{"external":[{"id":"a"},{"id":"b"}]}}}']]
                def sd(rows,r):return snapshot_digest(dict(subject=owner,revision=r,quarantined=False,rows=rows),owner)
                binding=dict(subject=owner,tenant=tenant,epoch=2,intent="fixture-link",destinationRevision=0,destinationDigest=sd([],0),scope="initial-self-training-records",sourceRevision=4,sourceDigest="a"*64,localDigest=sd(prior,4),recordCount=1,retainedLocal=dict(baseline=1,receipts=1))
                def proof(e,*rows):return dict(envelope=e,nativeValid=True,observedHistoryPreserved=True,sourceReviewed=True,safetyClear=True,attemptAbsent=True)
                clock=lambda:int(time.time()*1000)
                issued=clock()
                options=dict(session_guard=guard,control_revision=0,issued_at=issued,expires_at=issued+120000,clock=clock,fictional=True)
                with patch("technical.backend.initial_nine_link_durable.connect",lambda:nullcontext(db)),patch("technical.backend.increment_nine_durable.connect",lambda:nullcontext(db)):
                    result=initial_commit(binding,prior,trusted_review=proof,**options)
                    self.assertEqual(result["status"],"fictional-initial-nine-committed")
                    self.assertFalse(result["releaseAdmission"])
                    b=dict(subject=owner,scope="restored-conditioning-outside-append-v1",baseRevision=1,remoteRevision=1,sourceRevision=5,sourceDigest="b"*64,baseDigest=sd(prior,1),localDigest=sd(next_rows,2),candidateDigest=candidate_digest(owner,next_rows),activationDigest="c"*64,recordCount=1)
                    def save():return commit_increment(b,next_rows,tenant=tenant,epoch=2,intent="fixture-increment",trusted_review=proof,explicit=True,**options)
                    def count():return db.execute("SELECT count(*) n FROM bfit_synthetic.app_training_sync_manifest WHERE tenant=%s AND owner_id=%s",(tenant,owner)).fetchone()["n"]
                    original=writer.write_manifest
                    def change_during_write(*args):
                        original(*args)
                        db.execute("UPDATE bfit_training_candidate.consent SET revision=revision+1 WHERE account_id=%s",(account,))
                    with patch("technical.backend.increment_nine_durable.write_manifest",change_during_write):
                        with self.assertRaises(Hold):save()
                    self.assertEqual(count(),1)
                    self.assertEqual(guard(db),scope)
                    self.assertEqual(save()["status"],"fictional-increment-committed")
                    self.assertEqual(save()["status"],"fictional-increment-replay-noop")
                    self.assertEqual(count(),2)
                    db.execute("UPDATE bfit_training_candidate.consent SET enabled=false WHERE account_id=%s",(account,))
                    with self.assertRaises(Hold):save()
                    self.assertEqual(count(),2)
                print("BFIT_PROVIDER_NINE_WRITE_FENCE_PASS; real_postgres=true; synthetic_identity=true; hosted=false")
