import unittest
from dataclasses import replace
from technical.bfit.decision_support import Month,Terms,run,demo
from technical.bfit.retention import Account,Change
from technical.bfit.scale_resources import Plan,Meter,Resource
from technical.bfit.institutional import School,Contract,Costs

class DecisionTests(unittest.TestCase):
    def setUp(self):
        self.a=(Account('a','coach',3500),)
        self.m=Month((),0,4,4,(Resource('writes','thousand',80,120),),1000,0,9600,0,0,0,0,0)
        self.months=(self.m,)+(replace(self.m,free_new=0),)*11
        self.plan=Plan('fictional',2500,(Meter('writes','thousand',100,500,10,100),))
        self.p=dict(terms=Terms(),plan=self.plan,provider_budget=5000,opening_cash=200000,cash_floor=100000,synthetic=True)
    def run_model(self,months=None,**kw):
        return run(self.a,(),self.months if months is None else months,**(self.p|kw))
    def test_single_cost_and_free_work(self):
        r=self.run_model()['months'][0]
        self.assertEqual(r['revenue'],3500); self.assertEqual(r['provider_cash'],2500)
        self.assertEqual(r['pre_tax_cash'],-156); self.assertEqual(r['owner_minutes'],435)
        self.assertEqual(r['closing_cash'],199844)
    def test_bridge_locked_price(self):
        m=replace(self.months[1],changes=(Change('b','new',4000,'coach'),))
        r=self.run_model((self.m,m)+self.months[2:])['months'][1]
        self.assertEqual(r['adult_mrr'],7500); self.assertEqual(r['net_retention'],1)
    def test_institution_cash_and_reserve(self):
        s=School('synthetic-school-a',(('synthetic-athlete-a',),))
        c=Contract('synthetic-contract-a',(s.key,),120000,0,12,True,2,2,0,0)
        k=Costs(360,30,100,0,0,0,0,0,0,4000)
        r=self.run_model(schools=(s,),contracts=(c,),institution_costs=k,school_gate=True)['months']
        self.assertEqual(r[0]['revenue'],13500); self.assertEqual(r[0]['receipts'],3500)
        self.assertEqual(r[2]['school_unearned'],90000); self.assertEqual(r[2]['school_receivable'],0)
        self.assertEqual(r[2]['free_cash'],r[2]['closing_cash']-90000)
        self.assertEqual(self.run_model(schools=(s,),contracts=(c,),institution_costs=replace(k,shared_cash=1),school_gate=True)['status'],'hold')
        self.assertEqual(self.run_model(schools=(s,),contracts=(c,),institution_costs=k)['status'],'hold')
    def test_resource_hold(self):
        m=replace(self.m,resources=(Resource('writes','thousand',400,600),))
        r=self.run_model((m,)+self.months[1:]); self.assertIn('month_1:hard_limit:writes',r['flags'])
    def test_stock_and_draw(self):
        m=replace(self.m,other_obligation_stock=50000,tax_transfer=100,draw=200)
        r=self.run_model((m,)+self.months[1:])['months'][0]
        self.assertEqual(r['closing_cash'],199544); self.assertEqual(r['free_cash'],149544)
    def test_invalid_scope(self):
        self.assertEqual(self.run_model(synthetic=False)['status'],'hold')
        self.assertEqual(self.run_model((replace(self.m,free_new=0),)+self.months[1:])['status'],'hold')
    def test_demo(self):
        d=demo()
        self.assertEqual(d['school']['annual_revenue']-d['adult']['annual_revenue'],300000)
        self.assertEqual(d['school']['annual_receipts']-d['adult']['annual_receipts'],300000)
        self.assertEqual(d['usage_stress']['status'],'hold_expansion')
