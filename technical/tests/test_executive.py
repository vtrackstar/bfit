import unittest
from copy import deepcopy
from technical.bfit import executive, integrated, long_horizon

class ExecutiveTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls): cls.report=executive.build()
    def test_annual_reconcile(self):
        for row in self.report['annual']:
            r=integrated.simulate(integrated.examples()[row['name']],synthetic=True)
            self.assertEqual(row['revenue'],sum(m['revenue'] for m in r['months']))
            self.assertEqual(row['receipts'],sum(m['receipts'] for m in r['months']))
    def test_long_horizon(self):
        p=long_horizon.examples()[0]; r=long_horizon.simulate(p,synthetic=True)
        self.assertEqual(self.report['long'][0]['year_ends'][-1],r['months'][59]['revenue'])
    def test_no_actual_and_html(self):
        self.assertIsNone(self.report['actual_metrics']); text=executive.render(self.report)
        for token in ('synthetic only','unknown','Not feasible','scope="row"','<caption>','tabindex="0"'):
            self.assertIn(token,text)
        self.assertNotIn('<script',text); self.assertNotIn('https://',text)
        with self.assertRaises(ValueError): executive.render(self.report|{'actual_metrics':{'cash':0}})
    def test_escaping(self):
        r=deepcopy(self.report); r['annual'][0]['name']='<script>alert(1)</script>'
        self.assertIn('&lt;script&gt;',executive.render(r)); self.assertNotIn('<script>',executive.render(r))
    def test_adapter_summary(self):
        r=dict(environment='synthetic',auto_action=False,months=[dict(revenue=100,receipts=50)]*12,annual_revenue=1200,annual_receipts=600,annual_economic=-50,minimum_free_cash=-100,flags=['cash_floor'],status='hold_expansion')
        a=executive.adapter_summary({'test':r}); self.assertEqual(a[0]['receipts'],600)
        self.assertIn('cash_floor',executive.render(self.report|{'adapter':a}))
        with self.assertRaises(ValueError): executive.adapter_summary({'test':r|{'annual_receipts':601}})
        with self.assertRaises(ValueError): executive.adapter_summary({'test':r|{'environment':'live'}})

    def test_operational_view(self):
        text=executive.render(self.report)
        for token in ('Daily versus weekly liquidity','$50.00','2027-01-04','isolated_restore_pass','hold_corrupt_or_mismatched_backup','Production RTO/RPO','Not measured'):
            self.assertIn(token,text)
        r=deepcopy(self.report); r['operational']['production_qualified']=True
        with self.assertRaises(ValueError): executive.render(r)
