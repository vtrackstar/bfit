import unittest
from .scale_economics import review
from .scale_benchmark import batch,SCENARIOS
from .contracts import validate
class ScaleTests(unittest.TestCase):
    def test_all_scale_fixtures(self):
        for rev,(clients,orders) in enumerate(SCENARIOS,4):
            rows,_,m=validate(batch(rev,clients,orders))
            self.assertEqual(m["counts"]["orders"],orders)
            self.assertEqual(m["counts"]["subscriptions"],clients)
    def test_economics(self):
        kw=dict(monthly_cost_cents=3000,saved_minutes_per_month=300,hour_value_cents=4000,clean_weeks=8,measured_bottleneck=True,quality_verified=True,budget_verified=True)
        r=review(**kw)
        self.assertEqual(r["status"],"upgrade_for_owner_review")
        self.assertFalse(r["auto_purchase"])
        self.assertEqual(r["estimated_net_time_value_cents"],17000)
        self.assertEqual(review(**(kw|{"clean_weeks":2}))["status"],"hold_or_continue_current_stack")
        self.assertEqual(review(**(kw|{"monthly_cost_cents":25000}))["status"],"hold_or_continue_current_stack")
        self.assertEqual(review(**(kw|{"budget_verified":False}))["status"],"hold_or_continue_current_stack")
if __name__=="__main__":unittest.main()
