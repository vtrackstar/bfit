import unittest
from dataclasses import replace
from technical.bfit.simulator import Assumptions, simulate, split, stress_report

class SimulatorTests(unittest.TestCase):
    def test_split(self):
        self.assertEqual(split(10),[3,3,2,2])
        for n in (-1,1.5,True):
            with self.assertRaises(ValueError): split(n)

    def test_conservation_and_financial_identity(self):
        for peak in (False,True):
            for guarded in (False,True):
                a=Assumptions(carry_programs=2,carry_credits=5)
                r=simulate(800,200,a,guarded=guarded,peak=peak);s=r["summary"]
                self.assertEqual(s["accepted_orders"]+s["deferred_orders"],1000)
                self.assertEqual(s["completed_programs"]+s["ending_programs"],s["accepted_programs"]+2)
                self.assertEqual(s["redeemed_credits"]+s["ending_credits"],s["accepted_packs"]*r["credits_per_pack"]+5)
                self.assertEqual(s["gross_cents"],s["coaching_cash_cents"]+s["program_gross_cents"]+s["review_gross_cents"])
                self.assertEqual(s["net_receipts_cents"],s["gross_cents"]-s["fee_cents"]-s["refund_cents"])
                self.assertEqual(s["coaching_cash_cents"],r["modeled_mrr_cents"])
                self.assertLessEqual(s["worked_minutes"],s["capacity_minutes"])
                self.assertFalse(r["checkout_enabled"])

    def test_guarded_and_unrestricted(self):
        a=simulate(800,200,guarded=True)["summary"]
        b=simulate(800,200,guarded=False)["summary"]
        self.assertEqual(a["ending_backlog_minutes"],0)
        self.assertGreater(a["deferred_orders"],0)
        self.assertEqual(b["accepted_orders"],1000)
        self.assertGreater(b["ending_backlog_minutes"],0)

    def test_coaching_priority_and_no_capacity(self):
        r=simulate(8,2,Assumptions(weekly_hours=1),guarded=True)["summary"]
        self.assertEqual(r["accepted_orders"],0)
        self.assertGreater(r["coaching_shortfall_minutes"],0)

    def test_pack_atomic_and_existing_obligations(self):
        a=Assumptions(weekly_hours=1,admin_minutes=0,buffer_minutes=0,premium_clients=0,elite_clients=0,
                      carry_credits=1,review_minutes=20)
        r=simulate(0,1,a,guarded=True,peak=True)["summary"]
        self.assertEqual(r["accepted_packs"],0)
        self.assertEqual(r["redeemed_credits"],1)
        self.assertEqual(r["ending_credits"],0)

    def test_peak_and_refund_sensitivity(self):
        steady=simulate(80,20,guarded=True)["summary"]
        peak=simulate(80,20,guarded=True,peak=True)["summary"]
        self.assertLessEqual(peak["accepted_orders"],steady["accepted_orders"])
        base=simulate(8,2)["summary"]
        refund=simulate(8,2,replace(Assumptions(),refund_bps=1000))["summary"]
        self.assertEqual(base["gross_cents"],refund["gross_cents"])
        self.assertLess(refund["net_receipts_cents"],base["net_receipts_cents"])

    def test_invalid_assumptions(self):
        for a in (Assumptions(program_minutes=0),Assumptions(weekly_hours=-1),Assumptions(fee_bps=10001)):
            with self.assertRaises(ValueError): simulate(0,0,a)

    def test_report_reproducible(self):
        r=stress_report()
        self.assertEqual(len(r["scenarios"]),12)
        self.assertEqual(r,stress_report())

if __name__=="__main__":
    unittest.main()
