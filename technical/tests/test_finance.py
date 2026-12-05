import unittest
from dataclasses import replace
from technical.bfit.finance import Month,Stress,cash_report,stress_report,transition_review,demo
from technical.bfit.dashboard import build,render

class FinanceTests(unittest.TestCase):
    def setUp(self):
        self.m=Month("2026-01",600000,400000,20000,30000,200000,50000,150000,350000,100000,True,True)
    def test_reconciliation_stock_flow(self):
        r=cash_report([self.m,replace(self.m,month="2026-02")],1000000,synthetic=True)
        self.assertEqual(r["months"][0]["available_before_draw"],550000)
        self.assertEqual(r["totals"]["cash_change"],400000)
        self.assertEqual(r["totals"]["ending_operating_cash"],1400000)
        self.assertEqual(r["totals"]["ending_uncommitted_cash"],1300000)
        self.assertEqual(r["totals"]["gross_receipts"],2000000)
    def test_missing_and_calendar(self):
        for rows in ([replace(self.m,reconciled=False)],[self.m,replace(self.m,month="2026-03")],[replace(self.m,fees=-1)]):
            self.assertEqual(cash_report(rows,0,synthetic=True)["status"],"hold_missing_or_unreconciled_inputs")
        self.assertEqual(cash_report([self.m],0)["status"],"hold_missing_or_unreconciled_inputs")
    def test_stress_delay_and_loss(self):
        s=stress_report(self.m,1000000,[Stress("base",10000,10000),Stress("delay",10000,10000,payout_delay_bps=2000)],synthetic=True)
        a,b=s["scenarios"]
        self.assertEqual(b["delayed_payout_cash"],1200000)
        self.assertEqual(a["report"]["totals"]["gross_receipts"],b["report"]["totals"]["gross_receipts"])
        self.assertEqual(a["report"]["totals"]["ending_operating_cash"]-b["report"]["totals"]["ending_operating_cash"],1200000)
    def test_transition_requires_verified_inputs(self):
        r=demo()
        self.assertFalse(r["transition"]["auto_leave_employment"])
        self.assertEqual(transition_review(r["history"],r["stress"])["status"],"hold_missing_personal_or_business_requirements")
        self.assertIsNone(r["actual_profit"])
    def test_transition_downside(self):
        history=cash_report([replace(self.m,month=f"2026-{i:02d}") for i in range(1,7)],1000000,synthetic=True)
        stress=stress_report(replace(self.m,month="2026-07"),2200000,[Stress("bad",3000,3000)],synthetic=True)
        kw=dict(monthly_personal_need=350000,business_reserve_floor=500000,personal_cash_reserve=1000000,personal_reserve_floor=500000,
                benefits_reviewed=True,tax_plan_reviewed=True,capacity_verified=True,obligations_verified=True,concentration_reviewed=True)
        self.assertEqual(transition_review(history,stress,**kw)["status"],"hold_downside_reserve_shortfall")
        good=stress_report(replace(self.m,month="2026-07"),2200000,[Stress("base",10000,10000),Stress("mild",9000,9000)],synthetic=True)
        self.assertEqual(transition_review(history,good,**kw)["status"],"transition_discussion_candidate_only")
        wrong=stress_report(self.m,2200000,[Stress("mild",9000,9000)],synthetic=True)
        self.assertEqual(transition_review(history,wrong,**kw)["status"],"hold_stress_not_linked_to_history")
        wrong_cash=stress_report(replace(self.m,month="2026-07"),9999999,[Stress("mild",9000,9000)],synthetic=True)
        self.assertEqual(transition_review(history,wrong_cash,**kw)["status"],"hold_stress_not_linked_to_history")
        base_only=stress_report(replace(self.m,month="2026-07"),2200000,[Stress("base",10000,10000)],synthetic=True)
        self.assertEqual(transition_review(history,base_only,**kw)["status"],"hold_missing_downside_case")
        less_reserve=stress_report(replace(self.m,month="2026-07",obligation_reserve=0),2200000,[Stress("mild",9000,9000)],synthetic=True)
        self.assertEqual(transition_review(history,less_reserve,**kw)["status"],"hold_stress_understates_obligations")
        self.assertEqual(transition_review(history,good,**(kw|{"personal_cash_reserve":0}))["status"],"hold_reserve_shortfall")
        optimistic=stress_report(replace(self.m,month="2026-07",recurring_receipts=900000),2200000,[Stress("mild",9000,9000)],synthetic=True)
        self.assertEqual(transition_review(history,optimistic,**kw)["status"],"hold_optimistic_stress_baseline")
        from copy import deepcopy
        altered=deepcopy(good);altered["scenarios"][0]["minimum_uncommitted_cash"]=999999999
        self.assertEqual(transition_review(history,altered,**kw)["status"],"hold_unverified_stress_baseline")
    def test_dashboard(self):
        r=build()
        self.assertIn("Financial intelligence",render(r))
        self.assertEqual(r["finance"]["environment"],"synthetic")

if __name__=="__main__":
    unittest.main()
