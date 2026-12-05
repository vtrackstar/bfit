import unittest
import sqlite3
from datetime import date,timedelta
from technical.bfit.acquisition import database,report,demo,spike_review
from technical.bfit.dashboard import build,render

class AcquisitionTests(unittest.TestCase):
    def setUp(self):
        self.db=database();self.addCleanup(self.db.close)
    def test_demo_totals_and_missing_cost(self):
        r=demo()
        self.assertEqual((r["qualified"],r["acquired"]),(170,25))
        by={x["channel"]:x for x in r["channels"]}
        self.assertEqual(by["referral"]["conversion"],.5)
        self.assertEqual(by["tiktok"]["conversion"],.05)
        self.assertEqual(by["instagram"]["cash_cac_cents"],500)
        self.assertIsNone(by["referral"]["cash_cac_cents"])
        self.assertEqual(by["tiktok"]["cash_cac_cents"],0)
        self.assertEqual(by["instagram"]["repeated"],3)
        self.assertEqual(r["spike"]["status"],"source_spike_review")
    def test_attribution_window_and_dedup(self):
        d=self.db
        d.execute("INSERT INTO prospects VALUES ('SYN-p','2026-05-10')")
        for row in [("SYN-a","2026-04-01","search"),("SYN-b","2026-05-01","instagram"),("SYN-c","2026-05-02","tiktok"),("SYN-d","2026-05-11","referral")]:
            d.execute("INSERT INTO touches VALUES (?,'SYN-p',?,?, 'SYN-c','SYN-r')",row)
        d.execute("INSERT INTO paid_orders VALUES ('SYN-o','SYN-pay','SYN-p','2026-05-12','program:mobility',3999,3999,150)")
        with self.assertRaises(sqlite3.IntegrityError):
            d.execute("INSERT INTO paid_orders VALUES ('SYN-o2','SYN-pay','SYN-p','2026-05-13','program:mobility',3999,0,150)")
        r=report(d,"2026-05-01","2026-06-01","2026-10-01",complete=True)
        self.assertEqual(r["acquired"],1)
        self.assertEqual(r["channels"][0]["channel"],"instagram")
        self.assertEqual(r["channels"][0]["first_order_net_cents"],-150)
    def test_existing_buyer_and_late_conversion(self):
        for p,day in [("SYN-old","2026-05-01"),("SYN-late","2026-07-01")]:
            self.db.execute("INSERT INTO prospects VALUES (?, '2026-05-10')",(p,))
            self.db.execute("INSERT INTO paid_orders VALUES (?,?,?,?,?,?,?,?)",(p+"-o",p+"-pay",p,day,"program:mobility",3999,0,150))
        r=report(self.db,"2026-05-01","2026-06-01","2026-10-01",complete=True)
        self.assertEqual((r["qualified"],r["acquired"]),(1,0))
        self.assertIsNone(r["channels"][0]["repeat_rate"])
    def test_incomplete_and_immature(self):
        self.assertEqual(report(self.db,"2026-05-01","2026-06-01","2026-06-01")["status"],"hold_incomplete_data")
        self.assertEqual(report(self.db,"2026-05-01","2026-06-01","2026-06-01",complete=True)["status"],"hold_immature_acquisition_cohort")
    def test_spike_requires_calendar_and_baseline(self):
        w=[dict(start=(date(2026,7,13)+timedelta(weeks=i)).isoformat(),qualified=10,complete=True,comparable=True) for i in range(9)]
        self.assertEqual(spike_review(w)["status"],"no_spike_signal")
        w[-1]["qualified"]=300
        self.assertFalse(spike_review(w)["auto_price_change"])
        w[-1]["start"]=w[-2]["start"]
        self.assertEqual(spike_review(w)["status"],"hold_invalid_calendar")
    def test_dashboard(self):
        r=build()
        self.assertEqual(r["acquisition"]["environment"],"synthetic")
        self.assertIn("Acquisition intelligence",render(r))
        self.assertIsNone(r["actual_metrics"]["actual_acquisition_cost_cents"])

if __name__=="__main__":
    unittest.main()
