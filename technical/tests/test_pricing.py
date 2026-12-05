import unittest
from dataclasses import replace
from datetime import date,timedelta
from technical.bfit.pricing import Week,Cohort,persistence,evaluate,wilson,demo

class PricingTests(unittest.TestCase):
    def setUp(self):
        self.w=[Week((date(2026,7,13)+timedelta(weeks=i)).isoformat(),12 if i<12 else 26,20) for i in range(20)]
        self.b=Cohort(3999,10,1000,300,2500)
        self.c=Cohort(4590,10,1000,170,2500)
        self.kw=dict(normal_weekly_opportunities=100,sellable_slots=20,quality_verified=True,cost_verified=True,evidence_matched=True)

    def test_viral_not_price_signal(self):
        self.assertEqual(demo()["viral"]["status"],"hold_no_sustained_pressure")

    def test_clean_cooldown(self):
        self.w[-1]=replace(self.w[-1],shock=True)
        self.assertEqual(persistence(self.w)["status"],"hold_shock_or_data_cooldown")
        self.assertEqual(persistence(self.w,clean_weeks_since_price_change=7)["status"],"hold_price_change_cooldown")

    def test_capacity_decline(self):
        self.w=[replace(w,slots=15) if i>=12 else w for i,w in enumerate(self.w)]
        self.assertEqual(persistence(self.w)["status"],"hold_capacity_decline_review")

    def test_temporary_capacity_decline_does_not_count_as_demand_pressure(self):
        for i in range(12,14):
            self.w[i]=replace(self.w[i],slots=10,intents=16)
        for i in range(18,20):
            self.w[i]=replace(self.w[i],intents=16)
        r=persistence(self.w)
        self.assertEqual(r["pressure_weeks"],4)
        self.assertEqual(r["status"],"hold_no_sustained_pressure")
    def test_missing_history(self):
        self.assertEqual(persistence(self.w[:-1])["status"],"hold_insufficient_history")
        self.w[3]=replace(self.w[3],complete=False)
        self.assertEqual(persistence(self.w)["status"],"hold_incomplete_weeks")

    def test_candidate_and_no_action(self):
        r=evaluate(self.w,self.b,[self.c],**self.kw)
        self.assertEqual(r["status"],"owner_review_best_tested_candidate")
        self.assertEqual(r["recommendation"]["price_cents"],4590)
        self.assertFalse(r["auto_price_change"])
        self.assertFalse(r["auto_trial"])

    def test_censored_small_and_risky(self):
        for c in [replace(self.c,uncensored=False),replace(self.c,opportunities=50,conversions=8),
                  replace(self.c,conversions=260),replace(self.c,price_cents=5000),
                  replace(self.c,unit_cost_cents=4600)]:
            r=evaluate(self.w,self.b,[c],**self.kw)
            self.assertIsNone(r["recommendation"])
        self.assertEqual(evaluate(self.w,self.b,[self.c],**(self.kw|{"quality_verified":False}))["status"],"hold_unverified_quality_cost_or_comparability")

    def test_uncertainty_and_demo(self):
        lo,hi=wilson(170,1000)
        self.assertLess(lo,.17);self.assertGreater(hi,.17)
        self.assertEqual(demo()["sustained"]["recommendation"]["price_cents"],4590)

if __name__=="__main__":
    unittest.main()
