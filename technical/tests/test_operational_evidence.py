import unittest
from copy import deepcopy
from datetime import date,timedelta
from technical.bfit.operational_evidence import compare_months,demo
from technical.bfit.cash_calendar import Event,DayClose,reconcile

class OperationalEvidenceTests(unittest.TestCase):
    def setUp(self):
        start=date(2027,1,4)
        events=(Event('synthetic-feb','2027-02-03','recurring',5000),Event('synthetic-cost','2027-02-04','operating',1000),Event('synthetic-tax','2027-02-05','tax',1000))
        milestones=(('2027-01-04',10000),('2027-02-03',15000),('2027-02-04',14000),('2027-02-05',13000))
        closes=tuple(DayClose(d,next(v for k,v in reversed(milestones) if k<=d),1000) for i in range(91) for d in [(start+timedelta(days=i)).isoformat()])
        self.c=reconcile(start.isoformat(),events,closes,opening_cash=10000,opening_stock=1000,floor=8000,synthetic=True)
        self.m=dict(environment='synthetic',auto_action=False,status='scenario_for_owner_review',months=[dict(month=i,receipts=5000 if i==2 else 0,pre_tax_cash=4000 if i==2 else 0,tax_transfer=1000 if i==2 else 0,draw=0,closing_cash=10000 if i==1 else 13000,obligation_stock=1000,free_cash=9000 if i==1 else 12000) for i in range(1,13)])
    def test_complete_only(self):
        r=compare_months(self.c,self.m,'2027-01',synthetic=True); self.assertEqual(r['matched'],['2027-02','2027-03']); self.assertEqual(r['excluded_partial'],['2027-01','2027-04'])
    def test_mismatch(self):
        m=deepcopy(self.m); m['months'][1]['receipts']+=1
        r=compare_months(self.c,m,'2027-01',synthetic=True); self.assertEqual(r['status'],'hold_mismatch'); self.assertEqual(r['mismatches'][0]['fields'],['receipts'])
    def test_wrong_scope(self):
        self.assertEqual(compare_months(self.c,self.m,'2027-03',synthetic=True)['reason'],'month_outside_model')
        self.assertEqual(compare_months(self.c,self.m,'2027-01')['status'],'hold')
    def test_missing_fields(self):
        m=deepcopy(self.m); del m['months'][1]['draw']; self.assertEqual(compare_months(self.c,m,'2027-01',synthetic=True)['status'],'hold')
    def test_demo(self):
        d=demo(); self.assertEqual(d['cash']['minimum_daily'],5000); self.assertEqual(d['cash']['minimum_weekly'],9000); self.assertIsNone(d['cash']['first_weekly']); self.assertEqual(len(d['tabletop']),6); self.assertTrue(all(x['status']=='hold' for x in d['tabletop'])); self.assertEqual(d['restore']['status'],'isolated_restore_pass'); self.assertFalse(d['production_qualified'])
