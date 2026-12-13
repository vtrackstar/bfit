import unittest
from technical.bfit import executive, executive_charts as c

class ChartTests(unittest.TestCase):
    def test_signed_and_missing(self):
        s=c.bars('Example',[('negative',-200000),('positive',1100000),('missing',None)],reference=600000)
        for t in ('-$2,000','$11,000','Not available','ec-negative','Dashed line: $6,000'):
            self.assertIn(t,s)
        self.assertEqual(s.count('class="ec-bar'),2)
    def test_zero_and_escape(self):
        s=c.bars('<script>',[('<bad>',0)])
        self.assertIn('&lt;script&gt;',s); self.assertIn('&lt;bad&gt;',s); self.assertNotIn('<script>',s)
        with self.assertRaises(ValueError): c.bars('bad',[('a',True)])
    def test_shared_trend(self):
        s=c.trend([dict(name='one',year_ends=[0,100,200,300,1500000]),dict(name='two',year_ends=[0]*5)])
        self.assertEqual(s.count('<svg'),2); self.assertIn('$15,000',s); self.assertIn('Year 5: $15,000',s)
        with self.assertRaises(ValueError): c.trend([dict(name='a',year_ends=[1])])
    def test_executive_integration(self):
        s=executive.render(executive.build())
        self.assertEqual(s.count('<figure class="ec-chart">'),4)
        self.assertIn('Annual economic result',s); self.assertIn('Daily versus weekly liquidity',s)
        self.assertNotIn('<script',s); self.assertNotIn('https://',s)
