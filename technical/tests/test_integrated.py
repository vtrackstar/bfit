import unittest
from dataclasses import replace
from technical.bfit.integrated import examples,simulate,Organization

class IntegratedTests(unittest.TestCase):
    def setUp(self): self.s=examples()['moderate']
    def test_reconcile(self):
        for s in examples().values():
            r=simulate(s,synthetic=True); rows=r['months']
            self.assertEqual(r['annual_revenue']-r['annual_receipts'],rows[-1]['receivable'])
            self.assertEqual(rows[-1]['closing_cash'],s.opening_cash+r['annual_pre_tax_cash']-r['tax_reserve']-12*s.draw)
            self.assertFalse(r['auto_action'])
    def test_free_not_revenue(self):
        a=simulate(self.s,synthetic=True); b=simulate(replace(self.s,free_coaches=0),synthetic=True)
        self.assertEqual(a['annual_revenue'],b['annual_revenue']); self.assertEqual(b['annual_pre_tax_cash']-a['annual_pre_tax_cash'],14400)
        self.assertEqual(a['months'][0]['free_minutes'],420)
    def test_school_gate(self):
        self.assertEqual(simulate(replace(self.s,free_school_start=7),synthetic=True)['reason'],'school_scope_not_qualified_in_scenario')
    def test_delay(self):
        o=Organization('synthetic-school','school',1,12,1,25000,2)
        a=simulate(self.s,synthetic=True); b=simulate(replace(self.s,organizations=(o,),school_gate=True),synthetic=True)
        self.assertEqual(b['annual_receipts'],a['annual_receipts']); self.assertEqual(b['months'][-1]['receivable'],25000)
    def test_zero_and_floor(self):
        r=simulate(replace(examples()['zero_acquisition'],opening_cash=0),synthetic=True)
        self.assertEqual(r['annual_revenue'],0); self.assertEqual(r['first_reserve_breach'],0); self.assertEqual(r['first_negative_cash'],1)
    def test_capacity_and_draw(self):
        r=simulate(replace(self.s,capacity=1,draw=100000),synthetic=True)
        self.assertEqual(r['first_capacity_breach'],1); self.assertEqual(r['months'][0]['draw'],100000)
    def test_invalid(self):
        self.assertEqual(simulate(self.s)['status'],'hold'); self.assertEqual(simulate(replace(self.s,refund_bps=10001),synthetic=True)['status'],'hold')
        o=Organization('synthetic-school','school',1,12,1,25000,2)
        self.assertEqual(simulate(replace(self.s,organizations=(o,o),school_gate=True),synthetic=True)['status'],'hold')
    def test_month_one_arithmetic(self):
        r=simulate(self.s,synthetic=True)['months'][0]
        self.assertEqual(r['revenue'],69400); self.assertEqual(r['free_cash_cost'],1200)
        self.assertEqual(r['owner_minutes'],4920)
