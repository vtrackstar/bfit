import unittest
from dataclasses import replace
from technical.bfit.mix_review import Offer, review, demo

class MixTests(unittest.TestCase):
    def setUp(self):
        self.o=Offer('a',10000,0,4,1,1000,2000,30,60,8000)
        self.p=dict(capacity=300,shared_minutes=0,shared_stress_minutes=0,fixed_cost=0,fixed_stress_cost=0,opening_cash=1000,restricted_cash=0,floor=1000,owner_draw=0,labor_hourly=1000,tax_bps=3000,synthetic=True)
    def run_model(self,o=None,**kw): return review((self.o if o is None else o,),(10000,40000,50000),**(self.p|kw))
    def test_exact_arithmetic(self):
        r=self.run_model()['best']; self.assertEqual(r['counts'],{'a':4}); self.assertEqual(r['stress_receipts'],32000); self.assertEqual(r['stress_cash_surplus'],24000); self.assertEqual(r['stress_economic'],20000); self.assertEqual(r['stress_after_tax'],16800)
    def test_target_and_time(self):
        r=self.run_model()['targets']; self.assertEqual(r['10000']['counts'],{'a':1}); self.assertIsNone(r['50000'])
    def test_capacity_buffer(self):
        r=self.run_model(capacity=299); self.assertEqual(r['best']['counts'],{'a':3})
    def test_existing_floor(self):
        r=self.run_model(replace(self.o,minimum=4),capacity=299); self.assertEqual(r['status'],'hold_no_feasible_mix')
    def test_cash_and_draw(self):
        self.assertEqual(self.run_model(owner_draw=16801)['status'],'hold_no_feasible_mix'); self.assertEqual(self.run_model(restricted_cash=1)['reason'],'opening_floor')
    def test_school_and_live(self):
        self.assertEqual(self.run_model(replace(self.o,school=True))['status'],'hold'); self.assertEqual(self.run_model(synthetic=False)['status'],'hold')
    def test_invalid_stress(self):
        self.assertEqual(self.run_model(replace(self.o,stress_minutes=20))['status'],'hold')
    def test_demo(self):
        d=demo(); self.assertIsNone(d['mixed']['targets']['5000000']); self.assertEqual(d['adult_only']['best']['counts']['school'],0)
