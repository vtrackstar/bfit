import unittest
from dataclasses import replace
from technical.bfit.institutional import School,Contract,Costs,evaluate,demo

class InstitutionalTests(unittest.TestCase):
    def setUp(self):
        self.s=School('synthetic-school',(('synthetic-a','synthetic-b'),('synthetic-b','synthetic-c')))
        self.c=Contract('synthetic-contract',(self.s.key,),12000,0,12,False,0,3,10,5)
        self.cost=Costs(0,0,100,10,20,20,10,30,50,600)
        self.p=dict(capacity=[100]*12,other_minutes=[10]*12,opening_cash=1000,cash_floor=500,synthetic=True)
    def run_model(self,c=None,s=None,cost=None,**kw):
        return evaluate([self.s] if s is None else s,[self.c] if c is None else c,self.cost if cost is None else cost,**(self.p|kw))
    def test_roster_and_arithmetic(self):
        r=self.run_model(); x=r['months'][0]
        self.assertEqual(r['contracts'][0]['unique_school_memberships'],3)
        self.assertEqual(r['contracts'][0]['sport_entries'],4)
        self.assertEqual(x['cash_cost'],180)
        self.assertEqual(x['total_minutes'],85)
        self.assertEqual(x['service_contribution'],70)
        self.assertEqual(r['modeled_contribution'],5240)
        self.assertEqual(r['collected'],12000)
    def test_upfront_reserve_not_expense(self):
        r=self.run_model([replace(self.c,upfront=True)])
        self.assertEqual(r['months'][0]['unearned_collection_reserve'],11000)
        self.assertEqual(r['months'][0]['uncommitted_cash'],1820)
        self.assertEqual(r['months'][-1]['unearned_collection_reserve'],0)
        self.assertEqual(r['modeled_contribution'],5240)
    def test_payment_delay_and_receivable(self):
        r=self.run_model([replace(self.c,delay=2)])
        self.assertEqual(r['collected'],10000)
        self.assertEqual(r['ending_receivable'],2000)
        self.assertEqual(r['months'][0]['receivable'],1000)
        self.assertEqual(r['minimum_uncommitted_cash'],640)
    def test_fees_not_lost_on_uncollected_invoices(self):
        cost=replace(self.cost,fee_bps=1000,fee_fixed=10)
        a=self.run_model(cost=cost); b=self.run_model([replace(self.c,delay=2)],cost=cost)
        self.assertEqual(a['modeled_contribution'],b['modeled_contribution'])
        self.assertEqual(sum(x['fees'] for x in b['months']),1100)
    def test_season_and_rounding(self):
        r=self.run_model([replace(self.c,total_cents=1001,start=2,months=3)])
        self.assertEqual([x['service_value'] for x in r['months']][2:5],[334,334,333])
        self.assertEqual(r['months'][0]['cash_cost'],70)
        self.assertEqual(r['collected'],1001)
    def test_overlap_and_missing_scope(self):
        self.assertEqual(self.run_model([self.c,replace(self.c,key='synthetic-other')])['status'],'hold')
        self.assertEqual(self.run_model(s=[self.s,replace(self.s,key='synthetic-school-two')])['status'],'hold')
    def test_capacity_seat_and_cash_gates(self):
        r=self.run_model([replace(self.c,seat_cap=2,delay=3)],capacity=[60]*12)
        self.assertIn('seat_cap_exceeded:synthetic-contract',r['flags'])
        self.assertIn('capacity_exceeded_month_1',r['flags'])
        self.assertIn('cash_floor_breach',r['flags'])
        self.assertFalse(r['auto_action'])
    def test_invalid_live_or_roster(self):
        self.assertEqual(self.run_model(synthetic=False)['status'],'hold')
        self.assertEqual(self.run_model(s=[replace(self.s,teams=(('real-name',),))])['status'],'hold')
        self.assertEqual(self.run_model(s=[replace(self.s,teams=(('synthetic-a','synthetic-a'),))])['status'],'hold')
        self.assertEqual(self.run_model([replace(self.c,months=13)])['status'],'hold')
    def test_school_scope_not_global_dedup(self):
        s2=replace(self.s,key='synthetic-school-two')
        r=self.run_model([replace(self.c,schools=(self.s.key,s2.key),seat_cap=6)],s=[self.s,s2])
        self.assertEqual(r['contracts'][0]['unique_school_memberships'],6)
    def test_demo(self):
        d=demo(); self.assertEqual(d['district']['contracts'][0]['unique_school_memberships'],2000)
        self.assertEqual(d['district']['term_value'],1350000)
        self.assertEqual(d['district']['collected'],1350000)
        self.assertGreater(d['support_shock']['peak_total_minutes'],d['district']['peak_total_minutes'])

if __name__=='__main__': unittest.main()
