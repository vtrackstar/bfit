import unittest
import sqlite3
from technical.bfit.grandfathering import database,add_version,current_price,new_subscription,accept_quote,recurring_report,transition_review,demo

class GrandfatheringTests(unittest.TestCase):
    def setUp(self):
        self.db=database()
        self.addCleanup(self.db.close)
        for v,day,cents in [("old","2026-01-01",19900),("new","2026-06-01",21900)]:
            add_version(self.db,"coaching:S10",v,day,cents,fictional_scenario=True)
        new_subscription(self.db,"SYN-old","coaching:S10","2026-05-01",fictional_scenario=True)
        new_subscription(self.db,"SYN-new","coaching:S10","2026-06-01",fictional_scenario=True)

    def test_effective_dates_and_locked_rates(self):
        self.assertEqual(current_price(self.db,"coaching:S10","2026-05-31")["cents"],19900)
        self.assertEqual(current_price(self.db,"coaching:S10","2026-06-01")["cents"],21900)
        self.assertEqual(recurring_report(self.db,"2026-05-31")["locked_list_mrr_cents"],19900)
        self.assertEqual(recurring_report(self.db,"2026-06-01")["locked_list_mrr_cents"],41800)
        r=transition_review(self.db,"SYN-old","same_tier_continuation","2026-06-01")
        self.assertEqual(r["proposed_cents"],19900)
        self.assertFalse(r["charge_enabled"])

    def test_history_and_locks_immutable(self):
        for sql in ["UPDATE price_versions SET cents=1","DELETE FROM price_versions",
                    "UPDATE subscription_locks SET version='new'","DELETE FROM subscription_locks"]:
            with self.assertRaises(sqlite3.IntegrityError): self.db.execute(sql)

    def test_edges_hold_without_inventing_terms(self):
        for event in ["pause","failed_payment","upgrade","downgrade","rejoin","cancel","scope_change"]:
            r=transition_review(self.db,"SYN-old",event,"2026-06-01")
            self.assertEqual(r["status"],"owner_review_required")
            self.assertIsNone(r["proposed_cents"])
            self.assertFalse(r["auto_transition"])

    def test_ended_subscription_excluded(self):
        self.db.execute("INSERT INTO subscription_end VALUES (?,?)",("SYN-old","2026-06-10"))
        self.assertEqual(recurring_report(self.db,"2026-06-09")["active_clients"],2)
        self.assertEqual(recurring_report(self.db,"2026-06-10")["active_clients"],1)
        self.assertEqual(transition_review(self.db,"SYN-old","same_tier_continuation","2026-06-10")["status"],"owner_review_required")

    def test_quote_locked(self):
        for v,d,p in [("v1","2026-01-01",3999),("v2","2026-06-01",4499)]:
            add_version(self.db,"program:mobility",v,d,p,fictional_scenario=True)
        accept_quote(self.db,"SYN-Q","program:mobility","2026-05-31",fictional_scenario=True)
        self.assertEqual(self.db.execute("SELECT cents FROM locked_quote_prices").fetchone()[0],3999)
        with self.assertRaises(sqlite3.IntegrityError): self.db.execute("UPDATE accepted_quotes SET version='v2'")

    def test_demo_and_no_live_authority(self):
        r=demo()
        self.assertEqual(r["before"]["locked_list_mrr_cents"],697700)
        self.assertEqual(r["after"]["locked_list_mrr_cents"],916000)
        self.assertEqual(r["after"]["active_clients"],30)
        self.assertIsNone(r["after"]["actual_billing_mrr"])
        self.assertFalse(r["after"]["auto_price_change"])
        with self.assertRaises(ValueError): add_version(self.db,"coaching:S10","x","2026-07-01",25000)

if __name__=="__main__":
    unittest.main()
