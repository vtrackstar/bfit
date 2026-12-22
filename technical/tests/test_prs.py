import unittest
from dataclasses import replace
from datetime import date,timedelta
from technical.bfit.prs import CheckIn,Session,VERSION,describe,daily_load

class PRSTests(unittest.TestCase):
    def setUp(self):
        self.c=CheckIn('synthetic-athlete','2027-02-01',VERSION,(4,3,2,5))
        self.h=[replace(self.c,day=(date(2027,2,1)-timedelta(days=i)).isoformat(),ratings=(4,4,4,4)) for i in range(1,15)]
        self.s=Session('synthetic-session-a',self.c.athlete,self.c.day,480,45,6)
    def desc(self,c=None,h=None,**kw):
        return describe(c or self.c,self.h if h is None else h,**(dict(synthetic=True)|kw))
    def load(self,s,**kw):
        return daily_load(self.c.athlete,self.c.day,s,**(dict(synthetic=True,coverage='complete')|kw))
    def test_score_and_baseline(self):
        r=self.desc(); self.assertEqual(r['index'],62.5); self.assertEqual(r['prior_median'],75); self.assertEqual(r['delta'],-12.5)
        self.assertEqual(r['prior_coverage'],.5); self.assertFalse(r['automatic_clearance'])
    def test_concern_and_missing(self):
        r=self.desc(replace(self.c,ratings=(5,5,None,5),concern=True)); self.assertIsNone(r['index']); self.assertTrue(r['private_followup_requested'])
        r=self.desc(replace(self.c,ratings=(5,5,5,5),concern=True)); self.assertEqual(r['index'],100); self.assertTrue(r['private_followup_requested'])
    def test_no_future_or_duplicate_leakage(self):
        h=self.h[:13]+[self.h[0],self.c,replace(self.c,day='2027-02-02'),replace(self.h[-1],version='legacy')]
        r=self.desc(h=h); self.assertEqual(r['prior_valid_days'],13); self.assertIsNone(r['prior_median'])
    def test_conflict_and_scope(self):
        self.assertEqual(self.desc(h=self.h+[replace(self.h[0],ratings=(1,1,1,1))])['status'],'hold')
        self.assertEqual(self.desc(h=[replace(self.h[0],athlete='synthetic-other')])['status'],'hold')
        self.assertEqual(self.desc(synthetic=False)['status'],'hold')
        self.assertEqual(self.desc(replace(self.c,ratings=(True,1,1,1)))['status'],'hold')
    def test_same_average_different_domains(self):
        a=self.desc(replace(self.c,ratings=(3,3,3,3))); b=self.desc(replace(self.c,ratings=(5,5,1,1)))
        self.assertEqual(a['index'],b['index']); self.assertNotEqual(a['domains'],b['domains'])
    def test_load_and_idempotency(self):
        b=replace(self.s,key='synthetic-session-b',start_minute=900,duration=90,rpe=8)
        r=self.load([self.s,self.s,b]); self.assertEqual(r['complete_daily_load'],990); self.assertEqual(r['sessions'],2)
    def test_load_missing_vs_rest(self):
        self.assertIsNone(self.load([])['complete_daily_load']); self.assertEqual(self.load([],coverage='rest')['complete_daily_load'],0)
        self.assertIsNone(self.load([replace(self.s,rpe=None)])['recorded_load']); self.assertIsNone(self.load([self.s],coverage='partial')['complete_daily_load'])
        self.assertEqual(self.load([self.s],coverage='partial')['recorded_load'],270)
    def test_load_conflict(self):
        self.assertEqual(self.load([self.s,replace(self.s,rpe=7)])['status'],'hold')
        self.assertEqual(self.load([self.s,replace(self.s,key='synthetic-session-b',start_minute=500)])['status'],'hold')
        self.assertEqual(self.load([self.s],coverage='rest')['status'],'hold')
        self.assertEqual(self.load([self.s],synthetic=False)['status'],'hold')
