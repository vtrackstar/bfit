"""Owner-first presentation, disclosure and public synthetic boundary."""
import unittest
from copy import deepcopy
from html.parser import HTMLParser
from technical.bfit import dashboard


class Layout(HTMLParser):
    def __init__(self):
        super().__init__()
        self.levels=[]
        self.owner_visible=False
        self.stack=[]
        self.ids=[]
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if 'id' in a: self.ids.append(a['id'])
        if tag=='details':
            self.levels.append((a.get('id'),'open' in a))
            self.stack.append(a.get('id'))
        if a.get('id')=='owner-overview': self.owner_visible=not self.stack
    def handle_endtag(self,tag):
        if tag=='details': self.stack.pop()


class OwnerDashboardTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.report=dashboard.build()
        cls.markup=dashboard.render(cls.report)

    def test_default_owner_and_collapsed_levels(self):
        p=Layout(); p.feed(self.markup)
        self.assertTrue(p.owner_visible)
        self.assertEqual(p.levels,[('business-analysis',False),('advanced-analysis',False),('specialist-handoff',False)])
        self.assertEqual(len(p.ids),len(set(p.ids)))
        self.assertFalse(p.stack)

    def test_unknown_not_zero(self):
        owner=self.markup.split('id="owner-overview"',1)[1].split('</section>',1)[0]
        self.assertEqual(owner.count('<strong>Not measured</strong>'),4)
        self.assertNotIn('$0',owner)
        self.assertIn('Missing data do not mean zero',owner)
        self.assertIn('What needs your attention?',owner)

    def test_preserves_analysis_and_handoff(self):
        for token in ('Annual economic result','Five-year end-of-year monthly revenue','Daily versus weekly liquidity','Portfolio planning','Pricing intelligence','Grandfathered rates','Financial intelligence','Programming intelligence','When to involve a specialist','not an accountant portal or a permission system'):
            self.assertIn(token,self.markup)
        self.assertEqual(self.markup.count('<figure class="ec-chart">'),4)
        self.assertNotIn('<script',self.markup)

    def test_no_live_or_observed_metrics(self):
        for patch in ({'environment':'live'},{'production_enabled':True},{'actual_metrics':{'cash':0}},{'actual_metrics':None}):
            with self.subTest(patch=patch):
                with self.assertRaises(ValueError): dashboard.render(self.report|patch)
        r=deepcopy(self.report); r['executive']['actual_metrics']={'cash':0}
        with self.assertRaises(ValueError): dashboard.render(r)
