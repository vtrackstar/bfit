import unittest
from itertools import product
from dataclasses import replace
from technical.bfit.optimizer import Offer,optimize,demo
from technical.bfit.portfolio import inventory
from technical.bfit.dashboard import build,render

class OptimizerTests(unittest.TestCase):
    def run_mix(self,offers,cap=100,**kwargs):
        return optimize(offers,available_minutes=[cap]*4,existing_minutes=[0]*4,
            **(dict(obligations_verified=True,future_capacity_verified=True,synthetic=True)|kwargs))
    def test_exact_against_brute_force(self):
        a=Offer("program:mobility",30,4,2000,evidence_verified=True)
        b=Offer("video:video-exercise-3",15,3,3000,evidence_verified=True)
        r=self.run_mix([a,b])
        prices=inventory()
        expected=max(4*(x*(prices[a.key]["price_cents"]-2000)+y*(prices[b.key]["price_cents"]-3000))
                     for x,y in product(range(5),range(4)) if x*30+y*45<=100)
        self.assertEqual(r["incremental_contribution_cents"],expected)
        self.assertLessEqual(r["weekly_minutes"],100)
    def test_recurring_and_pack_units(self):
        a=Offer("coaching:S10",35,1,1000,minimum=1,evidence_verified=True)
        b=Offer("video:video-exercise-3",20,1,1000,minimum=1,evidence_verified=True)
        r=self.run_mix([a,b],95)
        self.assertEqual(r["ongoing_weekly_minutes"],35)
        self.assertEqual(r["weekly_minutes"],95)
        self.assertEqual(r["incremental_gross_cents"],19900+4*8000)
        self.assertTrue(all(w["remaining_minutes"]==0 for w in r["capacity_plan"]["weeks"]))
    def test_minimums_and_unknown(self):
        a=Offer("coaching:S10",35,4,1000,minimum=4,evidence_verified=True)
        self.assertEqual(self.run_mix([a])["status"],"hold_required_minimums_exceed_capacity")
        self.assertEqual(self.run_mix([replace(a,evidence_verified=False)])["status"],"hold_unknown_workload_cost_or_demand")
        self.assertEqual(self.run_mix([a],future_capacity_verified=False)["status"],"hold_future_coaching_capacity")
        self.assertEqual(self.run_mix([a,a])["status"],"hold_duplicate_service")
    def test_negative_contribution_and_empty(self):
        a=Offer("program:mobility",30,4,99999,evidence_verified=True)
        r=self.run_mix([a])
        self.assertEqual(r["incremental_contribution_cents"],0)
        self.assertEqual(r["weekly_minutes"],0)
        self.assertEqual(self.run_mix([])["incremental_gross_cents"],0)
    def test_protected_and_no_action(self):
        r=demo()
        self.assertFalse(r["sales_enabled"])
        self.assertFalse(r["auto_price_change"])
        self.assertTrue(all(w["existing_minutes"]==1045 for w in r["capacity_plan"]["weeks"]))
        self.assertEqual(r,demo())
    def test_dashboard_separates_scenarios(self):
        r=build()
        self.assertEqual(r["environment"],"synthetic")
        self.assertIsNone(r["actual_metrics"]["actual_mrr_cents"])
        self.assertFalse(r["production_enabled"])
        page=render(r)
        self.assertIn("Do not add revenue across sections",page)
        self.assertIn("Not connected",page)
        self.assertNotIn("<script",page)

if __name__=="__main__":
    unittest.main()
