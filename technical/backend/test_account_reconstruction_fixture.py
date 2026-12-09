"""Separate rollback-only reconstruction transactions and on-disk fictional archive."""
import os,json,tempfile,unittest,time
from pathlib import Path
from hashlib import sha256
from .store import connect
from .account_reconstruction_fixture import sources,make_backup,restore_backup,canonical,parse_backup

def build(db):
    db.execute("CREATE ROLE anon NOLOGIN")
    db.execute("CREATE ROLE authenticated NOLOGIN")
    db.execute("CREATE ROLE service_role NOLOGIN BYPASSRLS")
    db.execute("CREATE SCHEMA auth")
    db.execute("CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULL::uuid $$")
    db.execute("CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT '{}'::jsonb $$")
    for body in sources():db.execute(body)

def fingerprint(db):
    return dict(
        policies=db.execute("SELECT policyname,roles::text,cmd,qual,with_check FROM pg_policies WHERE schemaname='bfit_account' ORDER BY policyname").fetchall(),
        constraints=db.execute("SELECT conname,pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conrelid='bfit_account.identity'::regclass ORDER BY conname").fetchall(),
        columns=db.execute("SELECT column_name,data_type,is_nullable,column_default FROM information_schema.columns WHERE table_schema='bfit_account' AND table_name='identity' ORDER BY ordinal_position").fetchall(),
        acl=db.execute("SELECT relacl::text,relrowsecurity,relforcerowsecurity FROM pg_class WHERE oid='bfit_account.identity'::regclass").fetchone(),
        role=db.execute("SELECT rolcanlogin,rolbypassrls,rolsuper,rolcreaterole FROM pg_roles WHERE rolname='bfit_account_enroller'").fetchone(),
        indexes=db.execute("SELECT indexname,indexdef FROM pg_indexes WHERE schemaname='bfit_account' ORDER BY indexname").fetchall())
@unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN"),"isolated PostgreSQL required")
class AccountReconstructionTests(unittest.TestCase):
    def test_independent_archive_and_reconstruction(self):
        start=time.perf_counter()
        with tempfile.TemporaryDirectory() as temp:
            path=Path(temp)/"fictional-account-backup.json"
            with connect() as db,db.transaction(force_rollback=True):
                build(db)
                for i,life in enumerate(("active","paused","deletion-review"),1):
                    db.execute("INSERT INTO bfit_account.identity(account_id,auth_subject,lifecycle,revision,created_at) VALUES (%s,%s,%s,%s,%s)",(f"{i:08x}-1111-4111-8111-111111111111",f"{i:08x}-2222-4222-8222-222222222222",life,i,"2026-12-08T12:00:00+00:00"))
                expected=fingerprint(db)
                path.write_bytes(make_backup(db,fictional=True))
                self.assertEqual(len(parse_backup(path.read_bytes())),3)
            with connect() as db,db.transaction(force_rollback=True):
                self.assertIsNone(db.execute("SELECT to_regnamespace('bfit_account') AS n").fetchone()["n"])
                build(db)
                self.assertEqual(fingerprint(db),expected)
                raw=path.read_bytes()
                with self.assertRaises(ValueError):restore_backup(db,raw+b" ",fictional=True)
                with self.assertRaises(ValueError):restore_backup(db,raw,fictional=False)
                for patch in ({"lifecycle":"unexpected"},{"revision":0},{"auth_subject":"bad"}):
                    bad=json.loads(raw);bad["payload"]["rows"][0].update(patch);bad["digest"]=sha256(canonical(bad["payload"])).hexdigest()
                    with self.assertRaises(ValueError):restore_backup(db,canonical(bad),fictional=True)
                self.assertEqual(db.execute("SELECT count(*) AS n FROM bfit_account.identity").fetchone()["n"],0)
                self.assertEqual(restore_backup(db,raw,fictional=True)["restored"],3)
                self.assertEqual(make_backup(db,fictional=True),raw)
                with self.assertRaises(ValueError):restore_backup(db,raw,fictional=True)
                self.assertEqual(fingerprint(db),expected)
                self.assertEqual(db.execute("SELECT lifecycle FROM bfit_account.identity ORDER BY account_id").fetchall(),[{"lifecycle":"active"},{"lifecycle":"paused"},{"lifecycle":"deletion-review"}])
            print("BFIT_ACCOUNT_RECONSTRUCTION",dict(rows=3,archive_bytes=path.stat().st_size,elapsed_ms=round((time.perf_counter()-start)*1000,2),scope="local synthetic reconstruction only"))
