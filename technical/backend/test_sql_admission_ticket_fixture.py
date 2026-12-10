"""Local PG17/WebCrypto/Python fixture parity; never use live credentials."""
import json,os,secrets,subprocess,unittest
from pathlib import Path
from unittest.mock import patch
from psycopg.types.json import Jsonb
from .store import connect
from .hosted_increment_admission_contract import SCOPES
from .hosted_increment_admission_ticket import issue
from .test_hosted_increment_admission_ticket import envelope
ROOT=Path(__file__).resolve().parents[1]/"provider-sandbox"

@unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN") and os.environ.get("CI")=="true","isolated CI database required")
class SQLTicketParity(unittest.TestCase):
    @patch.dict(os.environ,{"BFIT_TICKET_INTEROP":"1"})
    def test_exact_signed_sql_context(self):
        key=secrets.token_bytes(32);denials=0
        with connect() as db,db.transaction(force_rollback=True):
            db.execute("SET LOCAL statement_timeout='10s'")
            db.execute("CREATE SCHEMA extensions")
            db.execute("CREATE EXTENSION pgcrypto WITH SCHEMA extensions")
            db.execute("CREATE SCHEMA bfit_admission_fixture")
            db.execute((ROOT/"candidates/sql_admission_ticket_fixture.sql").read_text())
            def verify(t,e,now=1001,k=key):
                return db.execute("SELECT bfit_admission_fixture.verify_ticket(%s,%s,%s,%s) ok",(k,Jsonb(t),Jsonb(e),now)).fetchone()["ok"]
            def deny(t,e,now=1001,k=key):
                nonlocal denials
                self.assertFalse(verify(t,e,now,k));denials+=1
            for scope in sorted(SCOPES):
                e=dict(envelope(),scope=scope);t=issue(key,e,1001,review=lambda _:True)
                q=dict(operation="issue",key=key.hex(),envelope=e,observed=e,now=1001,ticket=None)
                p=subprocess.run(["node",str(ROOT/"admission-ticket-interop.fixture.mjs")],input=json.dumps(q),text=True,capture_output=True,timeout=15)
                self.assertEqual(p.returncode,0,"fixture signer failed")
                js=json.loads(p.stdout)
                self.assertTrue(js==t,"cross-runtime ticket mismatch")
                self.assertTrue(verify(js,e))
                for field,value in e.items():
                    bad=dict(e,**{field:value+1 if type(value) is int else value+"x"})
                    deny(t,bad);deny(dict(t,envelope=bad),bad)
                deny(t,e,999);deny(t,e,e["expiresAt"])
                deny(t,e,k=secrets.token_bytes(32))
                deny(dict(t,tag="0"*64),e);deny(dict(t,extra=True),e)
                deny(dict(t,envelope=dict(e,expectedRevision=2.0)),dict(e,expectedRevision=2.0))
            self.assertEqual(denials,306)
        with connect() as db:
            self.assertIsNone(db.execute("SELECT to_regnamespace('bfit_admission_fixture') n").fetchone()["n"])
        print(json.dumps({"audit":"sql-admission-ticket-fixture","scopes":9,"denials":denials,"rollback":True,"hostedWriteEnabled":False,"releaseAdmission":False}))


    def test_restricted_writer_verifier(self):
        from .sql_admission_writer_fixture import install,compare,SIGNATURE
        key=secrets.token_bytes(32);e=envelope();t=issue(key,e,1001,review=lambda _:True)
        with connect() as db,db.transaction(force_rollback=True):
            for role in ("anon","authenticated","service_role","bfit_account_enroller","bfit_training_writer"):
                db.execute("CREATE ROLE "+role+" NOLOGIN NOINHERIT NOBYPASSRLS")
            install(db)
            db.execute("SET LOCAL ROLE bfit_training_writer")
            self.assertTrue(compare(db,key,t,e,1001))
            self.assertFalse(compare(db,key,None,e,1001))
            self.assertFalse(compare(db,key,t,e,2000))
            self.assertFalse(compare(db,key,t,dict(e,epoch=4),1001))
            self.assertFalse(compare(db,key,dict(t,tag="0"*64),e,1001))
            db.execute("RESET ROLE")
            from psycopg.errors import InsufficientPrivilege
            for role in ("anon","authenticated","service_role","bfit_account_enroller"):
                with self.assertRaises(InsufficientPrivilege):
                    with db.transaction():
                        db.execute("SET LOCAL ROLE "+role)
                        db.execute("SELECT "+SIGNATURE.split("(")[0]+"(%s,%s,%s,%s)",(key,Jsonb(t),Jsonb(e),1001))
        with connect() as db:
            self.assertIsNone(db.execute("SELECT to_regnamespace('bfit_admission_fixture') n").fetchone()["n"])
            self.assertFalse(db.execute("SELECT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='bfit_training_writer') n").fetchone()["n"])
        print('SQL_RESTRICTED_WRITER_VERIFIER_PASS; denials=8; rolled_back=true; hosted_write_enabled=false')
