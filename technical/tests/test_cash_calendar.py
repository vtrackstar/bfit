import unittest
from dataclasses import replace
from datetime import date,timedelta
from technical.bfit.cash_calendar import Event,DayClose,reconcile

class CashCalendarTests(unittest.TestCase):
    def setUp(self):
        self.start='2027-01-04'; self.events=(Event('synthetic-fee','2027-01-04','operating',4000),Event('synthetic-pay','2027-01-08','recurring',5000))
        self.closes=tuple(DayClose((date(2027,1,4)+timedelta(days=i)).isoformat(),6000 if i<4 else 11000,1000) for i in range(91))
        self.kw=dict(opening_cash=10000,opening_stock=1000,floor=8000,synthetic=True)
    def run_model(self,events=None,closes=None,**kw):
        return reconcile(self.start,self.events if events is None else events,self.closes if closes is None else closes,**(self.kw|kw))
    def test_daily_breach_hidden_by_week(self):
        r=self.run_model(); self.assertEqual(r['minimum_daily_free'],5000); self.assertEqual(r['first_daily_breach'],'2027-01-04'); self.assertIsNone(r['weekly']['first_floor_breach']); self.assertEqual(r['ending_cash'],11000)
    def test_calendar_edges(self):
        r=self.run_model(); self.assertEqual([m['complete_month'] for m in r['monthly']],[False,True,True,False]); self.assertEqual(sum(m['recurring'] for m in r['monthly']),5000)
    def test_duplicate(self): self.assertEqual(self.run_model(self.events+self.events[:1])['reason'],'invalid_or_duplicate_event')
    def test_bank_mismatch(self): self.assertEqual(self.run_model(closes=(replace(self.closes[0],bank_cash=6001),)+self.closes[1:])['reason'],'bank_mismatch:2027-01-04')
    def test_missing_close(self): self.assertEqual(self.run_model(closes=self.closes[:-1])['reason'],'incomplete_calendar')
    def test_stock_not_expense(self):
        r=self.run_model(closes=tuple(replace(c,obligation_stock=2000) for c in self.closes)); self.assertEqual(r['ending_cash'],11000); self.assertEqual(r['minimum_daily_free'],4000)
    def test_live_and_outside(self):
        self.assertEqual(self.run_model(synthetic=False)['status'],'hold'); self.assertEqual(self.run_model(self.events+(Event('synthetic-out','2027-01-03','draw',1),))['status'],'hold')
