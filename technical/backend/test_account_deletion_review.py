import os,unittest
from .store import connect,migrate
from .contracts import Hold
from .training_sync_control import control
from .account_deletion_review import review_deletion,SYSTEMS,fence_account,reconcile_restore_fences
@unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN"),"isolated PostgreSQL required")
class AccountDeletionReviewTests(unittest.TestCase):
    def test_review_work_item(self):
        with connect() as db:migrate(db)
        t="fixture-delete-review-tenant";o="fixture-delete-review-owner"
        owner=dict(tenant=t,actor=o,role="client",verified=True,fresh=True,online=True)
        reviewer=dict(tenant=t,actor="fixture-delete-operator",role="operator",verified=True,fresh=True)
        coverage={k:"verified-empty" for k in SYSTEMS}
        def review(expected,coverage=coverage,inventory=[],reviewer=reviewer):
            return review_deletion(t,o,reviewer,expected=expected,inventory=inventory,coverage=coverage,as_of="2026-12-07",fictional=True)
        with self.assertRaises(Hold):review(0)
        control(t,o,owner,"request-deletion",fictional=True)
        with self.assertRaises(Hold):review(0,reviewer=owner)
        q=review(0,coverage|{"backup":"unresolved"})
        self.assertEqual(q["status"],"review-blocked")
        with self.assertRaises(Hold):review(0)
        q=review(1)
        self.assertEqual(q["status"],"eligible-for-rehearsal");self.assertFalse(q["deleted"]);self.assertFalse(q["execute"])
        control(t,o,owner,"request-deletion",fictional=True)
        with connect() as db:
            self.assertEqual(db.execute("SELECT review_revision FROM bfit_synthetic.app_account_deletion_review WHERE tenant=%s AND owner_id=%s",(t,o)).fetchone()["review_revision"],2)

        from .durable_private_sessions import DurableFixtureSessions
        from .private_sessions import ISSUER,AUDIENCE
        import secrets
        now=1700000000000
        p=dict(issuer=ISSUER,audience=AUDIENCE,subject=o,tenant=t,proofId="fixture-fence-proof-a",verified=True,verifiedAt=now,expires=now+300000,epoch=1)
        account=dict(tenant=t,actor=o,role="client",enabled=True,epoch=1)
        session=DurableFixtureSessions(generation_key=secrets.token_bytes(32),proof_resolver=lambda _:p.copy(),account_resolver=lambda *_:account.copy(),clock=lambda:now,fictional=True)
        with connect() as db:
            generation=db.execute("SELECT generation FROM bfit_synthetic.app_session_generation WHERE singleton").fetchone()
        session.activate_generation(expected=generation["generation"] if generation else None,fictional=True)
        token=session.issue("a"*64)["token"]
        self.assertIsNotNone(session.resolve(token))
        def fence(expected=2,evidence=q["evidenceDigest"],confirmed=True):
            return fence_account(t,o,reviewer,expected=expected,evidence=evidence,confirmed=confirmed,fictional=True)
        with self.assertRaises(Hold):fence(confirmed=False)
        with self.assertRaises(Hold):fence(expected=1)
        # Populate two isolated owners with exact synthetic training evidence.
        from .training_erasure import erase_training,TABLES
        from psycopg.types.json import Jsonb
        from psycopg import sql
        with connect() as db:
            for who,intent in ((o,"fixture-erase-a"),("fixture-other-owner","fixture-erase-b")):
                db.execute("INSERT INTO bfit_synthetic.app_training_sync_receipt VALUES (%s,%s,%s,%s,%s,%s,'committed')",(t,who,intent,"a"*64,"b"*64,"c"*64))
                db.execute("INSERT INTO bfit_synthetic.app_training_sync_snapshot VALUES (%s,%s,1,%s,%s,%s)",(t,who,intent,"d"*64,Jsonb([])))
                db.execute("INSERT INTO bfit_synthetic.app_training_sync_blob VALUES (%s,%s,%s,%s)",(t,who,"e"*64,"{}"))
                db.execute("INSERT INTO bfit_synthetic.app_training_sync_manifest VALUES (%s,%s,2,%s,%s)",(t,who,intent,"f"*64))
                db.execute("INSERT INTO bfit_synthetic.app_training_sync_manifest_row VALUES (%s,%s,2,%s,%s)",(t,who,"bfit-first-pushup-v1","e"*64))
            with self.assertRaises(Exception):
                with db.transaction():db.execute("DELETE FROM bfit_synthetic.app_training_sync_blob WHERE tenant=%s AND owner_id=%s",(t,o))
        # Real PostgreSQL backup taken while the target still has training and a session.
        # Only the dedicated CI service container is supported.
        container=os.environ.get("BFIT_PRE_ERASURE_PG_CONTAINER")
        old_dump=None
        if container:
            import re,subprocess
            self.assertRegex(container,r"^[a-f0-9]{12,64}$")
            old_dump=subprocess.check_output(["docker","exec",container,"pg_dump","-U","bfit_fixture","-d","bfit_synthetic","--no-owner","--no-privileges"])
            self.assertGreater(len(old_dump),0)
        self.assertEqual(fence()["status"],"fictional-access-fenced")
        self.assertEqual(fence()["status"],"fictional-access-fenced")
        self.assertIsNone(session.resolve(token))
        p["proofId"]="fixture-fence-proof-b"
        with self.assertRaises(ValueError):session.issue("a"*64)
        with self.assertRaises(Hold):review(2)
        with connect() as db:
            evidence=[dict(r) for r in db.execute("SELECT * FROM bfit_synthetic.app_account_access_fence ORDER BY tenant,owner_id")]
            self.assertEqual(reconcile_restore_fences(db,evidence,fictional=True)["count"],1)
            with self.assertRaises(Hold):reconcile_restore_fences(db,[],fictional=True)

        def erase(evidence=q["evidenceDigest"],confirmed=True):
            return erase_training(t,o,reviewer,evidence=evidence,confirmed=confirmed,fictional=True)
        with self.assertRaises(Hold):erase(confirmed=False)
        with self.assertRaises(Hold):erase(evidence="0"*64)
        result=erase()
        self.assertEqual(result["status"],"fictional-training-erased")
        self.assertFalse(result["completeAccountDeletion"])
        self.assertEqual(set(result["counts"].values()),{1})
        self.assertEqual(erase()["status"],"fictional-erasure-replay")
        with connect() as db:
            for table in TABLES:
                for who,expected in ((o,0),("fixture-other-owner",1)):
                    self.assertEqual(db.execute(sql.SQL("SELECT count(*) n FROM bfit_synthetic.{} WHERE tenant=%s AND owner_id=%s").format(sql.Identifier(table)),(t,who)).fetchone()["n"],expected)

        # Stale internal identity objects cannot bypass the permanent fence.
        from .training_sync_receipt import operate
        from .training_sync_snapshot import read_snapshot
        from .training_sync_control import export_training_history
        import psycopg
        binding=dict(subject=o,intent="fixture-after-erasure",baseDigest="a"*64,localDigest="b"*64,remoteDigest="c"*64)
        for op in ("reserve","readback","abandon"):
            with self.assertRaises(Hold):operate(t,o,owner,binding,op,fictional=True)
        with self.assertRaises(Hold):read_snapshot(t,o,owner,fictional=True)
        with self.assertRaises(Hold):export_training_history(t,o,owner,fictional=True)
        with self.assertRaises(Hold):control(t,o,owner,"read",fictional=True)
        with connect() as db:
            with self.assertRaises(psycopg.errors.RaiseException):
                with db.transaction():db.execute("INSERT INTO bfit_synthetic.app_training_sync_receipt VALUES (%s,%s,%s,%s,%s,%s,'abandoned')",(t,o,"fixture-after-erasure","a"*64,"b"*64,"c"*64))
            with self.assertRaises(psycopg.errors.RaiseException):
                with db.transaction():db.execute("INSERT INTO bfit_synthetic.app_training_sync_blob VALUES (%s,%s,%s,%s)",(t,o,"a"*64,"{}"))
        self.assertEqual(erase()["status"],"fictional-erasure-replay")

        from .restore_admission import ledger,checksum,verify_restored
        with connect() as db:
            latest=ledger(db);latest_digest=checksum(latest)
            self.assertEqual(verify_restored(db,latest,latest_digest,fictional=True)["erasures"],1)
            with self.assertRaises(Hold):verify_restored(db,latest,"0"*64,fictional=True)
        if old_dump is not None:
            from psycopg.conninfo import conninfo_to_dict
            from psycopg.rows import dict_row
            dbname="bfit_synthetic_pre_erasure_restore"
            subprocess.run(["docker","exec",container,"createdb","-U","bfit_fixture",dbname],check=True)
            try:
                subprocess.run(["docker","exec","-i",container,"psql","-U","bfit_fixture","-d",dbname,"-v","ON_ERROR_STOP=1"],input=old_dump,stdout=subprocess.DEVNULL,check=True)
                cfg=conninfo_to_dict(os.environ["BFIT_SYNTHETIC_DSN"]);cfg["dbname"]=dbname
                with psycopg.connect(**cfg,hostaddr=cfg["host"],row_factory=dict_row,autocommit=True) as restored:
                    self.assertTrue(restored.execute("SELECT 1 FROM bfit_synthetic.app_training_sync_snapshot WHERE tenant=%s AND owner_id=%s",(t,o)).fetchone())
                    self.assertTrue(restored.execute("SELECT 1 FROM bfit_synthetic.app_session_authority WHERE tenant=%s AND actor=%s",(t,o)).fetchone())
                    with self.assertRaises(Hold):verify_restored(restored,latest,latest_digest,fictional=True)
                    print("Pre-erasure PostgreSQL backup rejected against independently captured current deletion ledger")
            finally:
                subprocess.run(["docker","exec",container,"dropdb","-U","bfit_fixture",dbname],check=True)
