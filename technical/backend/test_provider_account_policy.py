"""Run candidate SQL in rollback-only local PostgreSQL; emulate provider roles/uid, not JWT verification."""
import os,unittest
import psycopg
from pathlib import Path
from .store import connect
@unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN"),"isolated PostgreSQL required")
class ProviderAccountPolicyTests(unittest.TestCase):
    def test_owner_boundary(self):
        a="11111111-1111-4111-8111-111111111111";b="22222222-2222-4222-8222-222222222222";intent="33333333-3333-4333-8333-333333333333"
        with connect() as db,db.transaction(force_rollback=True):
            db.execute("CREATE ROLE anon NOLOGIN NOSUPERUSER NOBYPASSRLS")
            db.execute("CREATE ROLE authenticated NOLOGIN NOSUPERUSER NOBYPASSRLS")
            db.execute("CREATE SCHEMA auth")
            db.execute("CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('request.jwt.claim.sub',true),'')::uuid $$")
            db.execute("GRANT USAGE ON SCHEMA auth TO authenticated")
            db.execute("GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated")
            db.execute((Path(__file__).parents[1]/"production"/"002_account_provider_candidate.sql").read_text())
            db.execute((Path(__file__).parents[1]/"production"/"003_sync_storage_candidate.sql").read_text())
            db.execute("INSERT INTO bfit_account_candidate.account_state(subject) VALUES (%s),(%s)",(a,b))
            for owner in (a,b):
                db.execute("INSERT INTO bfit_account_candidate.sync_receipt VALUES (%s,%s,%s,%s,%s,'open')",(owner,intent,"a"*64,"b"*64,"c"*64))
            db.execute("SET LOCAL ROLE authenticated")
            def claim(s):db.execute("SELECT set_config('request.jwt.claim.sub',%s,true)",(s,))
            def owners(table):return [str(r["subject"]) for r in db.execute("SELECT subject FROM bfit_account_candidate."+table)]
            for owner in (a,b):
                claim(owner)
                self.assertEqual(owners("account_state"),[owner]);self.assertEqual(owners("sync_receipt"),[owner])
                for stmt in ("SELECT * FROM bfit_account_candidate.record_blob","SELECT * FROM bfit_account_candidate.sync_manifest","SELECT * FROM bfit_account_candidate.sync_manifest_row","UPDATE bfit_account_candidate.account_state SET sync_enabled=true","DELETE FROM bfit_account_candidate.sync_receipt","INSERT INTO bfit_account_candidate.account_state(subject) VALUES ('44444444-4444-4444-8444-444444444444')"):
                    with self.assertRaises(psycopg.errors.InsufficientPrivilege):
                        with db.transaction():db.execute(stmt)
            claim("")
            self.assertEqual(owners("account_state"),[]);self.assertEqual(owners("sync_receipt"),[])
            db.execute("RESET ROLE")
            db.execute("SET LOCAL ROLE anon")
            with self.assertRaises(psycopg.errors.InsufficientPrivilege):
                with db.transaction():db.execute("SELECT * FROM bfit_account_candidate.account_state")
