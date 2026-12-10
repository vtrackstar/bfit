"""Synthetic private entry fence only; no hosted auth, credentials or writes."""
import json,os,secrets,unittest
from pathlib import Path
from psycopg.types.json import Jsonb
from psycopg.errors import InsufficientPrivilege
from .store import connect
from .hosted_increment_admission_ticket import issue
from .test_hosted_increment_admission_ticket import envelope
ROOT=Path(__file__).resolve().parents[1]/"provider-sandbox"
SCHEMA="bfit_private_fence_fixture"
OWNER="bfit_fixture_session_owner"
ENTRY="bfit_fixture_service_entry"
A="11111111-1111-4111-8111-111111111111"
B="22222222-2222-4222-8222-222222222222"
S="44444444-4444-4444-8444-444444444444"
X="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
Y="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
FUNC=SCHEMA+".check_session"

@unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN") and os.environ.get("CI")=="true","isolated CI database required")
class PrivateSessionFence(unittest.TestCase):
    def test_private_signed_session_state(self):
        key=secrets.token_bytes(32)
        e=dict(envelope(),subject=A,session=S,account=X)
        t=issue(key,e,1001,review=lambda _:True)
        denials=0
        with connect() as db,db.transaction(force_rollback=True):
            db.execute("SET LOCAL lock_timeout='5s'")
            db.execute("SET LOCAL statement_timeout='10s'")
            for role in ("anon","authenticated","service_role"):
                db.execute("CREATE ROLE "+role+" NOLOGIN NOINHERIT NOBYPASSRLS")
            db.execute("CREATE SCHEMA extensions")
            db.execute("CREATE EXTENSION pgcrypto WITH SCHEMA extensions")
            db.execute("CREATE SCHEMA bfit_admission_fixture")
            db.execute((ROOT/"candidates/sql_admission_ticket_fixture.sql").read_text())
            db.execute((ROOT/"candidates/private_session_fence_fixture.sql").read_text())
            db.execute("INSERT INTO "+SCHEMA+".key_slot VALUES (true,%s,%s)",(key,e["validatorSeal"]))
            for sub,account in ((A,X),(B,Y)):
                db.execute("INSERT INTO "+SCHEMA+".subject_state VALUES (%s,true,false,false,NULL,'authenticated')",(sub,))
                db.execute("INSERT INTO "+SCHEMA+".account_state VALUES (%s,%s,'active',3,true,2,3,0,2,%s)",(account,sub,e["baseDigest"]))
            db.execute("INSERT INTO "+SCHEMA+".session_state VALUES (%s,%s,NULL)",(S,A))
            def check(ticket=t,account=X,intent=e["intent"],rev=2,digest=e["candidateDigest"],scope=e["scope"],now=1001):
                db.execute("SET LOCAL ROLE "+ENTRY)
                try:
                    return db.execute("SELECT "+FUNC+"(%s,%s,%s,%s,%s,%s,%s) ok",(Jsonb(ticket),account,intent,rev,digest,scope,now)).fetchone()["ok"]
                finally:db.execute("RESET ROLE")
            def deny(**kw):
                nonlocal denials
                self.assertFalse(check(**kw));denials+=1
            self.assertTrue(check())
            for kw in (dict(ticket=None),dict(ticket=dict(t,tag="0"*64)),dict(now=999),dict(now=2000),dict(account=Y),dict(intent="fixture-rival"),dict(rev=3),dict(digest="0"*64),dict(scope="restored-pullup-session-v1")):
                deny(**kw)
            # Correctly signed but independently wrong context is still denied.
            for field,value in (("subject",B),("session",B),("account",Y),("identityRevision",4),("consentRevision",3),("epoch",4),("baseDigest","0"*64),("validatorSeal","0"*64)):
                altered=issue(key,dict(e,**{field:value}),1001,review=lambda _:True)
                deny(ticket=altered)
            # Reconstruct live eligibility at each fence; roll back state mutations.
            mutations=[
                ("subject_state","confirmed=false"),("subject_state","anonymous=true"),("subject_state","deleted=true"),
                ("subject_state","banned_until=1002"),("subject_state","role_name='anon'"),
                ("session_state","not_after=1001"),("account_state","lifecycle='paused'"),
                ("account_state","consent_enabled=false"),("account_state","identity_revision=4"),
                ("account_state","consent_revision=3"),("account_state","epoch=4"),
                ("account_state","generation=1"),("account_state","revision=3"),("account_state","digest=repeat('0',64)"),
                ("key_slot","seal=repeat('0',64)"),("key_slot","material=decode(repeat('00',32),'hex')")
            ]
            for table,assignment in mutations:
                with db.transaction(force_rollback=True):
                    db.execute("UPDATE "+SCHEMA+"."+table+" SET "+assignment)
                    deny()
                self.assertTrue(check())
            with db.transaction(force_rollback=True):
                db.execute("DELETE FROM "+SCHEMA+".session_state")
                deny()
            # The private service entry may invoke only the fence, never read
            # secret/auth/account tables or invoke a user-selected-key verifier.
            for statement in (
                "SELECT material FROM "+SCHEMA+".key_slot",
                "SELECT subject FROM "+SCHEMA+".subject_state",
                "SELECT session_id FROM "+SCHEMA+".session_state",
                "SELECT account_id FROM "+SCHEMA+".account_state",
                "UPDATE "+SCHEMA+".account_state SET consent_enabled=true",
                "SELECT bfit_admission_fixture.verify_ticket(NULL,NULL,NULL,NULL)"
            ):
                with self.assertRaises(InsufficientPrivilege):
                    with db.transaction():
                        db.execute("SET LOCAL ROLE "+ENTRY)
                        db.execute(statement)
                denials+=1
            for role in ("anon","authenticated","service_role"):
                with self.assertRaises(InsufficientPrivilege):
                    with db.transaction():
                        db.execute("SET LOCAL ROLE "+role)
                        db.execute("SELECT "+FUNC+"(NULL,NULL,NULL,NULL,NULL,NULL,NULL)")
                denials+=1
                self.assertFalse(db.execute("SELECT pg_has_role(%s,%s,'MEMBER') member",(role,ENTRY)).fetchone()["member"])
            self.assertTrue(check())
            self.assertEqual(denials,43)
        with connect() as db:
            self.assertIsNone(db.execute("SELECT to_regnamespace(%s) n",(SCHEMA,)).fetchone()["n"])
            self.assertFalse(db.execute("SELECT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=%s OR rolname=%s) n",(OWNER,ENTRY)).fetchone()["n"])
        print(json.dumps(dict(audit="private-signed-session-fence-fixture",denials=denials,privateEntryOnly=True,independentState=True,rollback=True,hostedWriteEnabled=False,releaseAdmission=False)))
