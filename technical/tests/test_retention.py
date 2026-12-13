import unittest
from dataclasses import replace
from technical.bfit.retention import Account,Change,Cohort,bridge,forecast

class RetentionTests(unittest.TestCase):
    def setUp(self):
        self.a=[Account('a','coach',3000),Account('b','coach',4000),Account('c','school',25000)]
        self.i=[Account('d','coach',2000)]
        self.ch=[Change('a','expand',3500,'coach'),Change('b','churn',0,'coach'),Change('c','contract',20000,'school'),Change('d','reactivate',2000,'coach'),Change('e','new',3000,'coach')]
    def run_bridge(self,changes=None,**kw):
        return bridge(self.a,self.i,self.ch if changes is None else changes,**(dict(complete=True,synthetic=True)|kw))
    def test_bridge(self):
        r=self.run_bridge(); self.assertEqual(r['closing_mrr'],28500); self.assertEqual(r['opening_mrr'],32000)
        self.assertAlmostEqual(r['gross_revenue_retention'],23000/32000); self.assertAlmostEqual(r['net_revenue_retention'],23500/32000)
        self.assertAlmostEqual(r['logo_retention'],2/3); self.assertAlmostEqual(r['largest_account_share'],20000/28500)
    def test_new_not_retention(self):
        r=bridge([],[],[Change('a','new',100,'coach')],complete=True,synthetic=True); self.assertIsNone(r['net_revenue_retention'])
    def test_invalid_transitions(self):
        for c in [Change('a','new',1,'coach'),Change('d','new',1,'coach'),Change('a','expand',2999,'coach'),Change('a','churn',1,'coach'),Change('x','reactivate',1,'coach'),Change('a','contract',1,'school')]:
            self.assertEqual(self.run_bridge([c])['status'],'hold')
        self.assertEqual(self.run_bridge(self.ch+[self.ch[0]])['status'],'hold')
        self.assertEqual(self.run_bridge(complete=False)['status'],'hold')
        self.assertEqual(self.run_bridge(synthetic=False)['status'],'hold')
    def test_locked_rates(self):
        r=self.run_bridge([]); self.assertEqual(r['closing_mrr'],32000); self.assertEqual(r['net_revenue_retention'],1)
    def test_renewal_calendar(self):
        c=[Cohort('coach',100,3500,1,1,9500,10),Cohort('school',20,25000,12,7,8000,90)]
        r=forecast(c,capacity=5000,other_minutes=0,synthetic=True); self.assertAlmostEqual(r['months'][0]['expected_mrr'],832500)
        self.assertAlmostEqual(r['months'][5]['expected_due'],100*.95**5); self.assertAlmostEqual(r['months'][6]['expected_due'],100*.95**6+20)
        self.assertAlmostEqual(r['months'][-1]['expected_mrr'],350000*.95**12+400000)
    def test_capacity_no_churn(self):
        c=[Cohort('coach',100,3500,1,1,0,10)]; r=forecast(c,capacity=999,other_minutes=0,synthetic=True)
        self.assertEqual(r['months'][0]['expected_accounts'],0); self.assertEqual(r['status'],'hold_expansion')
    def test_bad_forecast(self):
        c=Cohort('coach',100,3500,1,1,9500,10)
        for v in [replace(c,due=2),replace(c,renewal_bps=10001),replace(c,accounts=True)]:
            self.assertEqual(forecast([v],capacity=1000,other_minutes=0,synthetic=True)['status'],'hold')
        self.assertEqual(forecast([c,c],capacity=1000,other_minutes=0,synthetic=True)['status'],'hold')
