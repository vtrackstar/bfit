"""Provider-major compatibility only, not hosted deployment or actual authentication."""
import os,unittest
from .store import connect
from .test_provider_sandbox_schema import MIGRATION,ENROLLMENT
from .contracts import require

@unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN"),"local database required")
class ProviderPG17CatalogTests(unittest.TestCase):
    def test_complete_candidate_catalog(self):
        root=MIGRATION.parents[2]/"candidates"
        roles=("bfit_training_writer","bfit_training_linker","bfit_training_reader","bfit_training_controller","bfit_training_eraser")
        public_roles=("anon","authenticated","service_role","bfit_account_enroller")
        tables=("consent","head","event","anchor","initial_receipt","restore_review","erasure_receipt")
        with connect() as db,db.transaction(force_rollback=True):
            self.assertEqual(db.execute("SELECT current_setting('server_version_num')::int/10000 AS major").fetchone()["major"],17)
            for role in ("anon","authenticated","service_role"):
                db.execute("CREATE ROLE "+role+" NOLOGIN"+(" BYPASSRLS" if role=="service_role" else ""))
            db.execute("CREATE SCHEMA auth")
            db.execute("CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULL::uuid $$")
            db.execute("CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT '{}'::jsonb $$")
            for path in (MIGRATION,ENROLLMENT,root/"enrollment_policy_initplan.sql",*(root/n for n in ("history_storage_candidate.sql","history_writer_role_candidate.sql","history_initial_role_candidate.sql","history_reader_role_candidate.sql","history_control_role_candidate.sql","history_erasure_role_candidate.sql"))):
                db.execute(path.read_text())
            actual=db.execute("""SELECT c.relname,c.relrowsecurity,c.relforcerowsecurity FROM pg_class c
                JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='bfit_training_candidate'
                AND c.relkind='r' ORDER BY c.relname""").fetchall()
            self.assertEqual({r["relname"] for r in actual},set(tables))
            self.assertTrue(all(r["relrowsecurity"] and r["relforcerowsecurity"] for r in actual))
            for role in public_roles:
                self.assertFalse(db.execute("SELECT has_schema_privilege(%s,'bfit_training_candidate','USAGE') AS allowed",(role,)).fetchone()["allowed"])
                for t in tables:
                    self.assertFalse(db.execute("SELECT has_table_privilege(%s,%s,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') AS allowed",(role,"bfit_training_candidate."+t)).fetchone()["allowed"])
            for role in roles:
                row=db.execute("""SELECT rolcanlogin,rolsuper,rolbypassrls,rolcreatedb,rolcreaterole,rolreplication
                    FROM pg_roles WHERE rolname=%s""",(role,)).fetchone()
                self.assertTrue(row and not any(row.values()))
                for other in (*public_roles,*roles):
                    if other!=role:
                        self.assertFalse(db.execute("SELECT pg_has_role(%s,%s,'MEMBER') AS member",(other,role)).fetchone()["member"])
            self.assertEqual(db.execute("""SELECT count(*) n FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
                WHERE n.nspname IN ('bfit_account','bfit_training_candidate') AND p.prosecdef""").fetchone()["n"],0)
            self.assertFalse(db.execute("SELECT has_column_privilege('bfit_training_eraser','bfit_training_candidate.anchor','body','SELECT') AS allowed").fetchone()["allowed"])
            self.assertFalse(db.execute("SELECT has_table_privilege('bfit_training_controller','bfit_training_candidate.event','SELECT') AS allowed").fetchone()["allowed"])
        with connect() as db:
            self.assertIsNone(db.execute("SELECT to_regnamespace('bfit_training_candidate') AS ns").fetchone()["ns"])
