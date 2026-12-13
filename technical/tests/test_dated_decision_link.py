"""Independent dated balances vs actual monthly decision-support engine."""
import unittest
from datetime import date,timedelta
from technical.bfit.cash_calendar import Event,DayClose,reconcile
from technical.bfit.decision_support import Month,Terms,run
from technical.bfit.retention import Account
from technical.bfit.scale_resources import Meter,Plan,Resource
from technical.bfit.operational_evidence import compare_months

class DatedDecisionLinkTests(unittest.TestCase):
    def test_independent_complete_months(self):
        m=Month((),0,0,0,(Resource('writes','thousand',0,0),),1000,0,9600,0,0,500,0,1000)
        monthly=run((Account('synthetic-coach-a','coach',3500),),(),(m,)*12,
                    terms=Terms(fee_bps=0,fee_fixed=0),
                    plan=Plan('synthetic-provider',0,(Meter('writes','thousand',1,10,1,0),)),
                    provider_budget=0,opening_cash=10000,opening_obligation_stock=1000,cash_floor=8000,synthetic=True)
        self.assertEqual(monthly['status'],'scenario_for_owner_review')
        events=tuple(Event('synthetic-'+str(i)+'-'+kind,f'2027-{i:02d}-{day:02d}',kind,cents)
                     for i in (1,2,3) for kind,day,cents in (('recurring',8,3500),('operating',9,1000),('tax',10,500)))
        # Independent balance milestones, not calculated by either model.
        milestones=(('2027-01-04',10000),('2027-01-08',13500),('2027-01-09',12500),('2027-01-10',12000),
                    ('2027-02-08',15500),('2027-02-09',14500),('2027-02-10',14000),
                    ('2027-03-08',17500),('2027-03-09',16500),('2027-03-10',16000))
        start=date(2027,1,4)
        closes=tuple(DayClose(d,next(v for k,v in reversed(milestones) if k<=d),1000)
                     for i in range(91) for d in [(start+timedelta(days=i)).isoformat()])
        calendar=reconcile(start.isoformat(),events,closes,opening_cash=10000,opening_stock=1000,floor=8000,synthetic=True)
        result=compare_months(calendar,monthly,'2027-01',synthetic=True)
        self.assertEqual(result['status'],'matched_complete_months')
        self.assertEqual(result['matched'],['2027-02','2027-03'])
        self.assertEqual(result['excluded_partial'],['2027-01','2027-04'])
        self.assertEqual(monthly['months'][2]['free_cash'],15000)
