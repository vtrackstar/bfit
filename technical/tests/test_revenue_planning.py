import unittest
from dataclasses import replace
from technical.bfit.revenue_planning import *
from technical.bfit.product_lifecycle import database,seed,change,accept,current,GATES,Terms
from technical.bfit.product_impact import preview
from technical.bfit.revenue_receipts import Receipt,reconcile
class PlanningTests(unittest.TestCase):
    def setUp(self):
        self.w=Week(1000,0,0,100,0,0,0,0,30,0,0,1)
        self.o=Option("SYN-one","individual_program",(self.w,)*4,(self.w,)*4,True,0)
        self.kw=dict(working_ceiling=[120]*4,protected_minutes=[30]*4,existing_minutes=[20]*4,admin_buffer_minutes=[10]*4,
            incremental_cash_budget_cents=10000,ongoing_available_minutes=60,minimum_contribution_cents=1000,
            obligations_verified=True,nonoverlap_verified=True,fictional=True)
    def test_target_minimizes_time(self):
        w=replace(self.w,gross_cents=600,delivery_minutes=10)
        two=Option("SYN-two","individual_program",(w,)*4,(w,)*4,True,0)
        r=review([self.o,two],**self.kw)
        self.assertEqual(r["best_contribution"]["keys"],["SYN-one","SYN-two"])
        self.assertEqual(r["least_time_target"]["keys"],["SYN-two"])
        self.assertEqual(r["least_time_target"]["stress_minutes"],40)
    def test_protected_time_cash_and_overload(self):
        r=review([self.o],**(self.kw|{"protected_minutes":[90,30,30,30]}))
        self.assertEqual(r["best_contribution"]["keys"],[])
        self.assertIsNone(r["least_time_target"])
        r=review([self.o],**(self.kw|{"incremental_cash_budget_cents":399}))
        self.assertEqual(r["best_contribution"]["keys"],[])
        self.assertEqual(review([self.o],**(self.kw|{"protected_minutes":[100]*4}))["status"],"hold_existing_overcapacity")
    def test_bad_stress_and_future(self):
        bad=replace(self.o,stress=(replace(self.w,gross_cents=2000),)*4)
        self.assertEqual(review([bad],**self.kw)["status"],"hold_stress_not_conservative")
        bad=replace(self.o,model="individual_coaching",ongoing_stress_weekly_minutes=0)
        self.assertEqual(review([bad],**self.kw)["status"],"hold_future_commitment_understated")
        self.assertEqual(review([replace(self.o,ongoing_stress_weekly_minutes=None)],**self.kw)["status"],"hold_unknown_future_commitment")
    def test_groups_and_exclusivity(self):
        w=replace(self.w,groups=1,work_units=5)
        a=Option("SYN-group","group_coaching",(w,)*4,(w,)*4,True,30,"SYN-choice")
        b=replace(a,key="SYN-group2")
        self.assertEqual(len(review([a,b],**self.kw)["best_contribution"]["keys"]),1)
        bad=replace(a,stress=(replace(w,groups=0),)*4)
        self.assertEqual(review([bad],**self.kw)["status"],"hold_invalid_week")
    def test_demo(self):
        self.assertEqual(demo()["status"],"fictional_comparison_for_review")
class IntegrationTests(unittest.TestCase):
    def setUp(self):
        self.db=database();self.addCleanup(self.db.close);seed(self.db)
        self.key="coaching:S10";g={k:True for k in GATES}
        change(self.db,self.key,1,state="review_ready",gates=g,reason="fixture",fictional=True)
        change(self.db,self.key,2,state="simulated_available",gates=g,reason="fixture",fictional=True)
        accept(self.db,self.key,3,"SYN-contract",fictional=True)
    def test_impact_read_only_and_stale(self):
        p=preview(self.db,self.key,3,operation="revise",proposed_terms=Terms("premium",21900),fictional=True)
        self.assertIn("subscription_agreement",p["affected_systems"])
        self.assertEqual(p["differences"]["price_cents"]["before"],19900)
        self.assertEqual(current(self.db,self.key)["revision"],3)
        with self.assertRaises(Hold):preview(self.db,self.key,2,operation="pause",fictional=True)
    def test_historical_receipts_not_current_price(self):
        change(self.db,self.key,3,state="proposed",terms=Terms("premium",21900),reason="fixture",fictional=True)
        r=Receipt("SYN-e1","SYN-pay1","SYN-contract",3,"2026-12",19900,0,None)
        m=dict(count=1,gross_cents=19900,refunds_cents=0,known_fee_cents=0,unknown_fees=1)
        a=reconcile(self.db,[r],m,fictional=True)
        self.assertEqual(a["rows"][0]["locked_price_cents"],19900)
        self.assertIsNone(a["complete_net_cents"])
        with self.assertRaises(Hold):reconcile(self.db,[replace(r,gross_cents=21900)],m,fictional=True)
        with self.assertRaises(Hold):reconcile(self.db,[r,replace(r,event_id="SYN-e2",payment_ref="SYN-pay2")],m,fictional=True)
        with self.assertRaises(Hold):reconcile(self.db,[r],m|{"gross_cents":True},fictional=True)
if __name__=="__main__":unittest.main()
