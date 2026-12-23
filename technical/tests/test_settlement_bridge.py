import unittest
from dataclasses import replace
from datetime import date,timedelta
from technical.bfit.settlement_bridge import Item,Payout,BankCredit,reconcile
from technical.bfit.cash_calendar import DayClose,reconcile as cash_reconcile

class SettlementTests(unittest.TestCase):
    def setUp(self):
        self.items=(Item('synthetic-sale','synthetic-payout','recurring',10000,'2027-01-04'),Item('synthetic-order','synthetic-payout','one_time',5000,'2027-01-04'),Item('synthetic-refund','synthetic-payout','refund',2000,'2027-01-05'),Item('synthetic-fee','synthetic-payout','fee',600,'2027-01-05'))
        self.p=(Payout('synthetic-payout',12400,'2027-01-06'),)
        self.b=(BankCredit('synthetic-bank','synthetic-payout','2027-01-08',12400),)
    def model(self,items=None,payouts=None,credits=None,**kw):
        return reconcile(self.items if items is None else items,self.p if payouts is None else payouts,self.b if credits is None else credits,**(dict(complete=True,synthetic=True)|kw))
    def test_match(self):
        r=self.model(); self.assertEqual(r['status'],'matched_settlements'); self.assertEqual(r['gross'],15000); self.assertEqual(r['net'],12400); self.assertEqual(len(r['events']),4); self.assertTrue(all(e.day=='2027-01-08' for e in r['events']))
    def test_calendar(self):
        r=self.model(); start=date(2027,1,4)
        closes=tuple(DayClose((start+timedelta(days=i)).isoformat(),10000 if i<4 else 22400,1000) for i in range(91))
        result=cash_reconcile(start.isoformat(),r['events'],closes,opening_cash=10000,opening_stock=1000,floor=8000,synthetic=True)
        self.assertEqual(result['ending_cash'],22400); self.assertEqual(result['weekly']['weeks'][0]['cash_change'],12400)
    def test_duplicate(self):
        self.assertEqual(self.model(items=self.items+self.items[:1])['status'],'hold'); self.assertEqual(self.model(credits=self.b+self.b)['status'],'hold')
    def test_mismatch(self):
        self.assertEqual(self.model(credits=(replace(self.b[0],cents=12401),))['reason'],'bank_payout_mismatch')
        self.assertEqual(self.model(items=self.items[:-1])['reason'],'component_payout_mismatch')
    def test_missing_scope(self):
        self.assertEqual(self.model(payouts=self.p+(Payout('synthetic-other',100,'2027-01-06'),))['reason'],'unmatched_payout')
    def test_unsupported(self):
        for changed in (replace(self.items[0],sales_tax=10),replace(self.items[0],currency='EUR'),replace(self.items[0],kind='dispute')):
            self.assertEqual(self.model(items=(changed,)+self.items[1:])['status'],'hold')
    def test_dates(self):
        self.assertEqual(self.model(credits=(replace(self.b[0],cleared_day='2027-01-05'),))['status'],'hold'); self.assertEqual(self.model(items=(replace(self.items[0],event_day='2027-01-07'),)+self.items[1:])['reason'],'item_after_payout')
    def test_live_and_incomplete(self):
        self.assertEqual(self.model(synthetic=False)['status'],'hold'); self.assertEqual(self.model(complete=False)['status'],'hold')
