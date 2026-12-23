"""Cross-engine reconciliation on an independent, fully specified fictional fixture."""
import unittest
from datetime import date,timedelta
from technical.bfit.cash_calendar import Event,DayClose,reconcile
from technical.bfit.finance import Month,cash_report

class CashFinanceLinkTests(unittest.TestCase):
    def test_complete_months_match_finance(self):
        start=date(2027,1,4)
        events=(Event('synthetic-jan','2027-01-08','recurring',20000),
                Event('synthetic-feb','2027-02-03','recurring',50000),
                Event('synthetic-order','2027-02-04','one_time',8000),
                Event('synthetic-fee','2027-02-05','fee',2000),
                Event('synthetic-refund','2027-02-10','refund',1000),
                Event('synthetic-operating','2027-02-11','operating',9000),
                Event('synthetic-tax','2027-02-15','tax',10000),
                Event('synthetic-draw','2027-02-16','draw',20000),
                Event('synthetic-mar','2027-03-02','recurring',50000),
                Event('synthetic-mar-cost','2027-03-05','operating',10000))
        # Independent balance milestones, not produced from the event ledger.
        milestones=(('2027-01-04',100000),('2027-01-08',120000),
                    ('2027-02-03',170000),('2027-02-04',178000),
                    ('2027-02-05',176000),('2027-02-10',175000),
                    ('2027-02-11',166000),('2027-02-15',156000),
                    ('2027-02-16',136000),('2027-03-02',186000),
                    ('2027-03-05',176000))
        closes=[]
        for i in range(91):
            day=(start+timedelta(days=i)).isoformat()
            balance=next(v for d,v in reversed(milestones) if d<=day)
            closes.append(DayClose(day,balance,5000))
        calendar=reconcile(start.isoformat(),events,tuple(closes),opening_cash=100000,opening_stock=5000,floor=50000,synthetic=True)
        self.assertEqual(calendar['status'],'scenario_only')
        # Independent calendar-month report inputs, not constructed from adapter outputs.
        monthly=cash_report((Month('2027-02',50000,8000,1000,2000,9000,0,10000,20000,5000,True,True),
                             Month('2027-03',50000,0,0,0,10000,0,0,0,5000,True,True)),120000,synthetic=True)
        self.assertEqual(monthly['status'],'scenario_for_owner_review')
        complete=[m for m in calendar['monthly'] if m['complete_month']]
        self.assertEqual(len(complete),2)
        for a,b in zip(complete,monthly['months']):
            self.assertEqual(a['month'],b['month'])
            self.assertEqual(a['closing_cash'],b['ending_operating_cash'])
            self.assertEqual(a['free'],b['uncommitted_cash'])
            self.assertEqual(a['recurring']+a['one_time'],b['gross_receipts'])
        self.assertEqual(calendar['ending_cash'],176000)
