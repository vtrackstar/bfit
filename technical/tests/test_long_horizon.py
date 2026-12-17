import unittest
from dataclasses import replace
from technical.bfit.long_horizon import examples,simulate

class LongHorizonTests(unittest.TestCase):
    def setUp(self): self.p=examples()[1]
    def test_reconcile(self):
        for p in examples():
            r=simulate(p,synthetic=True); a=r['months']
            self.assertEqual(len(a),60)
            self.assertEqual(sum(x['revenue']-x['receipts'] for x in a),a[-1]['receivable'])
            self.assertEqual(a[-1]['cash'],p.opening+sum(x['pre_tax']-x['tax']-x['draw'] for x in a))
    def test_free(self):
        r=simulate(replace(self.p,coach_starts=(0,)*5,personal_starts=0,orders=0,efficiency_month=0),synthetic=True)
        self.assertEqual(r['months'][0]['revenue'],0); self.assertEqual(r['months'][0]['free_cost'],1200)
        self.assertEqual(r['months'][0]['cash'],183800)
    def test_gate(self):
        self.assertEqual(simulate(replace(self.p,school_starts=(1,)*5),synthetic=True)['reason'],'school_scope_blocked')
        self.assertEqual(simulate(self.p)['status'],'hold')
    def test_capacity(self):
        r=simulate(replace(self.p,coach_starts=(1000,)*5,part_capacity=4000),synthetic=True)
        self.assertGreater(r['months'][0]['deferred'],0)
        self.assertLessEqual(r['months'][0]['minutes'],3200)
    def test_renewal_and_lag(self):
        p=replace(self.p,school_gate=1,school_starts=(1,0,0,0,0),renewal=0,coach_starts=(0,)*5,personal_starts=0,orders=0,opening=1000000,part_capacity=9600)
        r=simulate(p,synthetic=True)['months']; self.assertEqual(r[0]['new_school'],1); self.assertEqual(r[0]['receivable'],25000); self.assertEqual(r[0]['receipts'],0)
        self.assertEqual(r[12]['renewal_due'],1); self.assertEqual(r[12]['renewed'],0)
    def test_no_transition_without_personal_reserve(self):
        self.assertIsNone(simulate(self.p,synthetic=True)['transition'])
    def test_transition_and_draw(self):
        p=replace(self.p,opening=1000000,draw_need=10000,reserve_target=100000,personal_reserve_ready=True,part_capacity=9600)
        r=simulate(p,synthetic=True); self.assertIsNotNone(r['transition']); m=r['transition']; self.assertEqual(r['months'][m-2]['streak'],6); self.assertEqual(r['months'][m-1]['draw'],10000)
    def test_zero_capital(self):
        r=simulate(replace(examples()[-1],opening=0),synthetic=True); self.assertEqual(r['first_floor'],0); self.assertLess(r['minimum_cash'],0)
    def test_invalid(self):
        self.assertEqual(simulate(replace(self.p,churn=10001),synthetic=True)['status'],'hold')
        self.assertEqual(simulate(replace(self.p,coach_starts=(True,)*5),synthetic=True)['status'],'hold')
    def test_forced_loss(self):
        p=replace(self.p,school_gate=1,school_starts=(1,0,0,0,0),organization_loss_month=2,coach_starts=(0,)*5,personal_starts=0,orders=0,opening=1000000)
        r=simulate(p,synthetic=True)['months']; self.assertEqual(r[1]['forced_loss'],1)
    def test_priority(self):
        p=replace(self.p,school_gate=1,school_starts=(2,)*5,coach_starts=(100,)*5)
        a=simulate(p,synthetic=True)['months'][0]; b=simulate(replace(p,priority=(2,0,1,3)),synthetic=True)['months'][0]
        self.assertGreater(b['new_school'],a['new_school'])
        self.assertEqual(simulate(replace(p,priority=(1,1,2,3)),synthetic=True)['status'],'hold')
