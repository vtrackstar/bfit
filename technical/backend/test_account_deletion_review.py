import os,unittest
from .store import connect,migrate
from .contracts import Hold
from .training_sync_control import control
from .account_deletion_review import review_deletion,SYSTEMS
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
