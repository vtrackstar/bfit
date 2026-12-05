import unittest
from datetime import date,timedelta
from dataclasses import replace
from technical.bfit.forecast import Observation,forecast,workload_scenarios,Economics,expansion_review,demo
from technical.bfit.dashboard import build,render

class ForecastTests(unittest.TestCase):
    def setUp(self):
        self.w=[Observation((date(2026,1,5)+timedelta(weeks=i)).isoformat(),20) for i in range(40)]
    def test_constant_and_no_action(self):
        r=forecast(self.w)
        self.assertEqual(r["status"],"scenario_for_owner_review")
        self.assertEqual(r["validation_mae"],0)
        self.assertEqual([x["base"] for x in r["forecast"]],[20]*4)
        self.assertFalse(r["auto_action"])
    def test_history_shock_and_missing(self):
        self.assertEqual(forecast(self.w[:12])["status"],"hold_insufficient_history")
        self.assertEqual(forecast(self.w[:-1]+[replace(self.w[-1],shock=True)])["status"],"hold_recent_shock_or_scope_change")
        self.assertEqual(forecast(self.w[:-1]+[replace(self.w[-1],complete=False)])["status"],"hold_incomplete_data")
        self.assertEqual(forecast(self.w[:-1]+[self.w[-2]])["status"],"hold_invalid_calendar")
    def test_capacity_and_economics(self):
        f=forecast(self.w)
        e=Economics(4000,2000,45,True)
        r=workload_scenarios(f,e,[600]*4,[150]*4)
        for s in r["scenarios"]:
            self.assertEqual(s["requested"],80)
            self.assertEqual(s["served"],40)
            self.assertEqual(s["deferred"],40)
            self.assertEqual(s["gross_cents"],160000)
            self.assertEqual(s["contribution_cents"],80000)
        self.assertEqual(workload_scenarios(f,e,[100]*4,[150]*4)["status"],"hold_existing_overcapacity")
        self.assertEqual(workload_scenarios(f,replace(e,evidence_verified=False),[600]*4,[150]*4)["status"],"hold_unverified_forecast_or_economics")
    def test_expansion_requires_low_case_and_cash(self):
        s=workload_scenarios(forecast(self.w),Economics(4000,2000,45,True),[600]*4,[150]*4)
        kw=dict(sustained_pressure_verified=True,quality_verified=True,alternatives_reviewed=True,
                incremental_fixed_cost_cents=10000,extra_minutes_per_week=90,cash_reserve_cents=100000,
                reserve_required_cents=50000,incremental_unit_contribution_cents=2000,incremental_minutes_per_order=45)
        r=expansion_review(s,**kw)
        self.assertEqual(r["status"],"expansion_candidate_for_owner_review")
        self.assertEqual(r["low_case_net_incremental_contribution_cents"],6000)
        self.assertFalse(r["auto_hire"])
        self.assertEqual(expansion_review(s,**(kw|{"cash_reserve_cents":1}))["status"],"hold_cash_reserve")
        self.assertEqual(expansion_review(s,**(kw|{"incremental_fixed_cost_cents":50000}))["status"],"hold_no_conservative_gain")
        self.assertEqual(expansion_review(s,**(kw|{"sustained_pressure_verified":False}))["status"],"hold_unverified_sustained_pressure_or_alternatives")
    def test_demo_and_dashboard(self):
        r=demo()
        self.assertEqual(r,demo())
        self.assertIsNone(r["lifetime_value"])
        self.assertIn("Forecasting and expansion",render(build()))

if __name__=="__main__":
    unittest.main()
