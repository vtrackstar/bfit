"""Rollback-only provider-compatible history constraints, not remote access."""
import os,unittest
from pathlib import Path
import psycopg
from .store import connect
from .test_provider_sandbox_schema import MIGRATION,ENROLLMENT,A,B,X,Y

@unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN"),"isolated PostgreSQL required")
class ProviderHistorySchemaTests(unittest.TestCase):
    def test_private_schema_and_owner_scoped_constraints(self):
        candidate=MIGRATION.parents[2]/"candidates"/"history_storage_candidate.sql"
        with connect() as db,db.transaction(force_rollback=True):
            db.execute("CREATE ROLE anon NOLOGIN")
            db.execute("CREATE ROLE authenticated NOLOGIN")
            db.execute("CREATE ROLE service_role NOLOGIN BYPASSRLS")
            db.execute("CREATE SCHEMA auth")
            db.execute("CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULL::uuid $$")
            db.execute("CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT '{}'::jsonb $$")
            db.execute(MIGRATION.read_text());db.execute(ENROLLMENT.read_text())
            db.execute(candidate.read_text())
            db.execute("INSERT INTO bfit_account.identity(account_id,auth_subject) VALUES (%s,%s),(%s,%s)",(X,A,Y,B))
            h="a"*64;k="b"*64;f="c"*64
            db.execute("INSERT INTO bfit_training_candidate.head(account_id,revision,digest) VALUES (%s,17,%s),(%s,1,%s)",(X,k,Y,h))
            db.execute("INSERT INTO bfit_training_candidate.event VALUES (%s,17,'fixture-intent',%s,%s,%s,'{}')",(X,h,k,f))
            db.execute("INSERT INTO bfit_training_candidate.anchor(account_id,revision,digest,body) VALUES (%s,1,%s,'{}'),(%s,17,%s,'{}'),(%s,1,%s,'{}')",(X,h,X,k,Y,h))
            def denied(error,statement,params=()):
                with self.assertRaises(error):
                    with db.transaction():db.execute(statement,params)
            denied(psycopg.errors.ForeignKeyViolation,"INSERT INTO bfit_training_candidate.anchor(account_id,revision,digest,body) VALUES (%s,17,%s,'{}')",(Y,k))
            denied(psycopg.errors.ForeignKeyViolation,"UPDATE bfit_training_candidate.anchor SET digest=%s WHERE account_id=%s AND revision=17",(h,X))
            denied(psycopg.errors.UniqueViolation,"INSERT INTO bfit_training_candidate.event VALUES (%s,18,'fixture-intent',%s,%s,%s,'{}')",(X,k,h,f))
            denied(psycopg.errors.CheckViolation,"INSERT INTO bfit_training_candidate.anchor(account_id,revision,digest,body) VALUES (%s,2,%s,'{}')",(X,h))
            denied(psycopg.errors.CheckViolation,"UPDATE bfit_training_candidate.head SET revision=0 WHERE account_id=%s",(X,))
            denied(psycopg.errors.ForeignKeyViolation,"DELETE FROM bfit_account.identity WHERE account_id=%s",(X,))
            flags=db.execute("""SELECT relrowsecurity,relforcerowsecurity FROM pg_class
              WHERE relnamespace='bfit_training_candidate'::regnamespace AND relkind='r'""").fetchall()
            self.assertEqual(len(flags),3);self.assertTrue(all(x["relrowsecurity"] and x["relforcerowsecurity"] for x in flags))
            self.assertEqual(db.execute("SELECT count(*) n FROM pg_policies WHERE schemaname='bfit_training_candidate'").fetchone()["n"],0)
            for role in ("anon","authenticated","service_role","bfit_account_enroller"):
                self.assertFalse(db.execute("SELECT has_schema_privilege(%s,'bfit_training_candidate','USAGE') AS allowed",(role,)).fetchone()["allowed"])
                db.execute("SET LOCAL ROLE "+role)
                for table in ("head","event","anchor"):
                    denied(psycopg.errors.InsufficientPrivilege,"SELECT * FROM bfit_training_candidate."+table)
                    denied(psycopg.errors.InsufficientPrivilege,"DELETE FROM bfit_training_candidate."+table)
                db.execute("RESET ROLE")
            self.assertEqual(db.execute("SELECT count(*) n FROM bfit_training_candidate.anchor").fetchone()["n"],3)
        with connect() as db:
            self.assertIsNone(db.execute("SELECT to_regnamespace('bfit_training_candidate') AS ns").fetchone()["ns"])
