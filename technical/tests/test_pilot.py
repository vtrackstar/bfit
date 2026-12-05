import unittest
from dataclasses import replace
from technical.bfit.pilot import *
class PilotTests(unittest.TestCase):
    def test_partial_is_not_complete(self):
        r=demo()
        a,b=r["orders"]
        self.assertEqual(a["complete_fulfillment_minutes"],45)
        self.assertEqual(a["net_receipts_cents"],3849)
        self.assertIsNone(b["complete_fulfillment_minutes"])
        self.assertIsNone(b["net_receipts_per_logged_hour_cents"])
        self.assertEqual(r["services"][0]["median_complete_minutes"],45)
        self.assertEqual(r["services"][0]["incomplete_observations"],1)
        self.assertFalse(r["services"][0]["capacity_validated"])
        self.assertIsNone(r["services"][1]["median_complete_minutes"])
    def test_duplicate_and_reconciliation(self):
        o=Order("SYN-a","S13",3999,3999,0,150,"SYN-pay",True,True)
        w=Work("SYN-a","authoring",20,True)
        kw=dict(fictional=True,nonoverlap_verified=True,observation_window_closed=True)
        self.assertEqual(report([o,replace(o,order_id="SYN-b")],[],**kw)["status"],"hold_unreconciled_or_duplicate_order")
        self.assertEqual(report([replace(o,gross_cents=1)],[],**kw)["status"],"hold_unreconciled_or_duplicate_order")
        self.assertEqual(report([o],[w,w],**kw)["status"],"hold_unverified_or_duplicate_work")
        self.assertEqual(report([o],[w],**(kw|{"nonoverlap_verified":False}))["status"],"hold_unverified_measurement_window")
    def test_undelivered_no_complete(self):
        o=Order("SYN-a","S13",3999,3999,3999,150,"SYN-pay",False,True)
        r=report([o],[Work("SYN-a",s,0,True) for s in STAGES],fictional=True,nonoverlap_verified=True,observation_window_closed=True)
        self.assertIsNone(r["orders"][0]["complete_fulfillment_minutes"])
        self.assertEqual(r["orders"][0]["net_receipts_cents"],-150)
        self.assertFalse(r["auto_accept"])
if __name__=="__main__":unittest.main()
