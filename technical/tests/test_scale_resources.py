import unittest
from dataclasses import replace
from technical.bfit.scale_resources import MonthWork,Option,Resource,Meter,Plan,workforce,infrastructure

class ResourceTests(unittest.TestCase):
    def setUp(self):
        self.work=[MonthWork(300,700,400,100000)]*12
        self.opt=Option('manual',0,0,0,0,0,0,0,0)
        self.p=dict(owner_capacity=950,owner_hourly=6000,opening_cash=100000,floor=50000,synthetic=True)
        self.r=[Resource('writes','thousand',80,120)]
        self.plan=Plan('a',1000,(Meter('writes','thousand',50,100,10,100),))
    def test_manual(self):
        r=workforce(self.work,[self.opt],**self.p)['options'][0]
        self.assertEqual(r['peak_owner_minutes'],1000); self.assertIn('peak_capacity',r['flags']); self.assertEqual(r['annual_economic_surplus'],0)
    def test_automation_delayed_and_setup_peak(self):
        o=replace(self.opt,saved_bps=5000,setup_minutes=100,setup_cash=5000,maintenance_minutes=10,monthly_cash=500)
        r=workforce(self.work,[o],**self.p)['options'][0]
        self.assertEqual(r['months'][0]['saved_minutes'],0); self.assertEqual(r['peak_owner_minutes'],1110)
        self.assertEqual(r['months'][1]['owner_minutes'],810); self.assertEqual(r['annual_intervention_cash'],11000)
    def test_delegation_cost_and_review(self):
        o=replace(self.opt,delegate_minutes=400,delegate_cash=15000,review_bps=1000)
        r=workforce(self.work,[o],**self.p)['options'][0]
        self.assertEqual(r['peak_owner_minutes'],640); self.assertEqual(r['annual_economic_surplus'],252000); self.assertEqual(r['status'],'scenario_for_owner_review')
    def test_cash_floor_and_invalid(self):
        o=replace(self.opt,setup_cash=200000)
        r=workforce(self.work,[o],**self.p)['options'][0]; self.assertIn('cash_floor',r['flags'])
        self.assertEqual(workforce(self.work,[replace(self.opt,delegate_minutes=1)],**self.p)['status'],'hold')
        self.assertEqual(workforce(self.work,[self.opt],**(self.p|{'synthetic':False}))['status'],'hold')
    def test_infrastructure_arithmetic(self):
        r=infrastructure(self.r,[self.plan],budget=1500,synthetic=True)['plans'][0]
        self.assertEqual(r['normal_cost'],1300); self.assertEqual(r['stress_cost'],1700)
        self.assertEqual(set(r['flags']),{'hard_limit:writes','headroom_review:writes','stress_budget'})
    def test_rounding_and_alternative(self):
        p=Plan('b',1500,(Meter('writes','thousand',100,200,10,100),))
        r=infrastructure([replace(self.r[0],peak_demand=111)],[p],budget=2000,synthetic=True)['plans'][0]
        self.assertEqual(r['stress_cost'],1700); self.assertEqual(r['status'],'scenario_for_owner_review')
    def test_invalid_meters(self):
        self.assertEqual(infrastructure(self.r,[replace(self.plan,meters=(replace(self.plan.meters[0],unit='bytes'),))],budget=2000,synthetic=True)['status'],'hold')
        self.assertEqual(infrastructure(self.r,[self.plan,self.plan],budget=2000,synthetic=True)['status'],'hold')
        self.assertEqual(infrastructure(self.r,[self.plan],budget=2000,synthetic=False)['status'],'hold')
