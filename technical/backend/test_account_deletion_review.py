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
