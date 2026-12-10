"""Local PG17 only: actual provider catalog shape, synthetic data and keys."""
import os,secrets,json,unittest
from psycopg.types.json import Jsonb
from psycopg.errors import InsufficientPrivilege
from .store import connect
from .test_private_session_fence_fixture import ROOT,A,B,S,X,Y
from .test_hosted_increment_admission_ticket import envelope
from .hosted_increment_admission_ticket import issue

P="bfit_provider_context_fixture"
K="bfit_key_rotation_fixture.keyring"
ENTRY="bfit_fixture_provider_entry"

@unittest.skipUnless(os.environ.get("CI")=="true" and os.environ.get("BFIT_SYNTHETIC_DSN"),"local CI only")
class ProviderLockedContext(unittest.TestCase):
    def test_locked_provider_context(self):
        key=secrets.token_bytes(32);denials=0
        with connect() as db,db.transaction(force_rollback=True):
            db.execute("SET LOCAL statement_timeout='10s'")
            db.execute("SET LOCAL lock_timeout='5s'")
            for role in ("anon","authenticated","service_role"):db.execute("CREATE ROLE "+role+" NOLOGIN NOINHERIT NOBYPASSRLS")
            db.execute("CREATE SCHEMA extensions")
            db.execute("CREATE EXTENSION pgcrypto WITH SCHEMA extensions")
            db.execute("CREATE SCHEMA bfit_admission_fixture")
            source=(ROOT/"candidates/sql_admission_ticket_fixture.sql").read_text()
            db.execute(source)
            self.assertEqual(source.count("bfit_admission_fixture.verify_ticket("),2)
            self.assertEqual(source.count("bfit-fixture-hosted-increment-admission-v1"),1)
            db.execute(source.replace("bfit_admission_fixture.verify_ticket(","bfit_admission_fixture.verify_receipt_ticket(").replace("bfit-fixture-hosted-increment-admission-v1","bfit-fixture-hosted-retry-readback-v1"))
            db.execute((ROOT/"candidates/private_key_rotation_fixture.sql").read_text())
            db.execute((ROOT/"candidates/provider_locked_session_context_fixture.sql").read_text())
            now=db.execute("SELECT floor(extract(epoch from clock_timestamp())*1000)::bigint t").fetchone()["t"]
            e=dict(envelope(),subject=A,session=S,account=X,expectedRevision=2,issuedAt=now-100,expiresAt=now+60000)
            def signed(**changes):
                q=dict(e,**changes)
                return dict(kid="fixture-provider-write",ticket=issue(key,q,q["issuedAt"],review=lambda _:True))
            t=signed()
            db.execute("INSERT INTO "+K+" VALUES ('fixture-provider-write','append',%s,%s,%s,%s,%s,false)",(key,e["validatorSeal"],now-120000,now+120000,now+180000))
            db.execute("INSERT INTO "+P+".validator_state VALUES (true,%s)",(e["validatorSeal"],))
            for sub,account in ((A,X),(B,Y)):
                db.execute("INSERT INTO "+P+".users VALUES (%s,'authenticated','bfit-qa-test@example.com',clock_timestamp(),NULL,NULL,false)",(sub,))
                db.execute("INSERT INTO "+P+".identity(account_id,auth_subject,lifecycle,revision) VALUES (%s,%s,'active',3)",(account,sub))
                db.execute("INSERT INTO "+P+".consent VALUES (%s,true,2,3)",(account,))
                db.execute("INSERT INTO "+P+".head VALUES (%s,2,0,%s)",(account,e["baseDigest"]))
            db.execute("INSERT INTO "+P+".sessions VALUES (%s,%s,NULL),(%s,%s,NULL)",(S,A,B,B))
            db.execute("INSERT INTO "+P+".qa_native_subject VALUES (%s)",(A,))
            def check(ticket=t,account=X,intent=e["intent"],rev=2,digest=e["candidateDigest"],scope=e["scope"]):
                db.execute("SET LOCAL ROLE "+ENTRY)
                try:
                    return db.execute("SELECT "+P+".check_context(%s,%s,%s,%s,%s,%s) ok",(Jsonb(ticket),account,intent,rev,digest,scope)).fetchone()["ok"]
                finally:db.execute("RESET ROLE")
            def deny(**kw):
                nonlocal denials
                self.assertFalse(check(**kw));denials+=1
            self.assertTrue(check())
            for kw in (dict(account=Y),dict(intent="fixture-other"),dict(rev=3),dict(digest="0"*64),dict(scope="restored-pullup-session-v1"),dict(ticket=None),dict(ticket=dict(t,ticket=dict(t["ticket"],tag="0"*64))),dict(ticket=dict(t,kid="fixture-unknown")),dict(ticket=signed(issuedAt=now-3000,expiresAt=now-1000)),dict(ticket=signed(issuedAt=now+30000,expiresAt=now+40000)),dict(ticket=signed(subject=B)),dict(ticket=signed(session=B)),dict(ticket=signed(baseDigest="0"*64))):
                deny(**kw)
            cases=[
                ("UPDATE "+P+".users SET email=NULL WHERE id=%s",A),
                ("UPDATE "+P+".users SET role=NULL WHERE id=%s",A),
                ("UPDATE "+P+".users SET is_anonymous=true WHERE id=%s",A),
                ("UPDATE "+P+".users SET email_confirmed_at=NULL WHERE id=%s",A),
                ("UPDATE "+P+".users SET banned_until=clock_timestamp()+interval '1 hour' WHERE id=%s",A),
                ("UPDATE "+P+".users SET deleted_at=clock_timestamp() WHERE id=%s",A),
                ("UPDATE "+P+".sessions SET not_after=clock_timestamp()-interval '1 second' WHERE id=%s",S),
                ("UPDATE "+P+".sessions SET user_id='"+B+"' WHERE id=%s",S),
                ("DELETE FROM "+P+".sessions WHERE id=%s",S),
                ("DELETE FROM "+P+".qa_native_subject WHERE subject=%s",A),
                ("UPDATE "+P+".identity SET lifecycle='paused' WHERE account_id=%s",X),
                ("UPDATE "+P+".identity SET revision=4 WHERE account_id=%s",X),
                ("UPDATE "+P+".consent SET enabled=false WHERE account_id=%s",X),
                ("UPDATE "+P+".consent SET revision=3 WHERE account_id=%s",X),
                ("UPDATE "+P+".consent SET epoch=4 WHERE account_id=%s",X),
                ("UPDATE "+P+".head SET generation=1 WHERE account_id=%s",X),
                ("UPDATE "+P+".head SET revision=3 WHERE account_id=%s",X),
                ("UPDATE "+P+".head SET digest=repeat('0',64) WHERE account_id=%s",X),
                ("UPDATE "+P+".validator_state SET seal=repeat('0',64) WHERE singleton=%s",True),
                ("UPDATE "+K+" SET revoked=true WHERE kid=%s","fixture-provider-write"),
            ]
            for statement,arg in cases:
                with db.transaction(force_rollback=True):
                    db.execute(statement,(arg,));deny()
                self.assertTrue(check())
            for role in ("anon","authenticated","service_role"):
                with self.assertRaises(InsufficientPrivilege):
                    with db.transaction():
                        db.execute("SET LOCAL ROLE "+role)
                        db.execute("SELECT "+P+".check_context(NULL,NULL,NULL,NULL,NULL,NULL)")
                denials+=1
            for stmt in ("SELECT * FROM "+P+".users","SELECT material FROM "+K,"UPDATE "+P+".consent SET enabled=true"):
                with self.assertRaises(InsufficientPrivilege):
                    with db.transaction():
                        db.execute("SET LOCAL ROLE "+ENTRY);db.execute(stmt)
                denials+=1
            self.assertTrue(check())
            self.assertEqual(denials,39)
        with connect() as db:
            self.assertIsNone(db.execute("SELECT to_regnamespace(%s) n",(P,)).fetchone()["n"])
        print(json.dumps(dict(audit="provider-locked-session-context-fixture",denials=denials,providerCatalogShape=True,lockedSession=True,lockedConsent=True,lockedHead=True,databaseClock=True,signatureBeforeIdentity=True,rollback=True,actualProviderRows=False,releaseAdmission=False)))
