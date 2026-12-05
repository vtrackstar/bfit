import sqlite3
import unittest
from technical.bfit.core import database, load_catalog, readiness
from technical.bfit.demo import demo

class FoundationTests(unittest.TestCase):
    def setUp(self):
        self.db = database()
        self.addCleanup(self.db.close)
        load_catalog(self.db)
        self.product = self.db.execute("SELECT * FROM catalog WHERE family='program' AND product_key='mobility'").fetchone()

    def order(self, ident="SYN-order"):
        p = self.product
        self.db.execute("INSERT INTO synthetic_orders(order_id,family,product_key,catalog_version,quote_cents,currency) VALUES (?,?,?,?,?,?)",
                        (ident,p["family"],p["product_key"],p["catalog_version"],p["price_cents"],p["currency"]))

    def payment(self, ident="SYN-order", event="SYN-event", ref="SYN-pay", amount=None):
        self.db.execute("INSERT INTO synthetic_payments VALUES (?,?,?,?,?,?,?)",
                        (ident,event,ref,self.product["price_cents"] if amount is None else amount,0,100,"USD"))

    def test_catalog_closed_and_ids_preserved(self):
        self.assertEqual(self.product["service_id"], "S13")
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM catalog WHERE sales_enabled<>0").fetchone()[0],0)
        self.assertIsNone(self.db.execute("SELECT service_id FROM catalog WHERE product_key='foundation'").fetchone()[0])
        self.assertGreater(self.db.execute("SELECT COUNT(*) FROM catalog WHERE family='video'").fetchone()[0],0)
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE catalog SET sales_enabled=1")

    def test_duplicate_payment_reference_and_event(self):
        self.order(); self.payment(); self.order("SYN-order-2")
        with self.assertRaises(sqlite3.IntegrityError):
            self.payment("SYN-order-2","SYN-event-2")
        with self.assertRaises(sqlite3.IntegrityError):
            self.payment("SYN-order-2","SYN-event","SYN-pay-2")

    def test_wrong_amount_and_orphan(self):
        self.order()
        with self.assertRaises(sqlite3.IntegrityError):
            self.payment(amount=1)
        with self.assertRaises(sqlite3.IntegrityError):
            self.payment("SYN-missing")
        with self.assertRaises(sqlite3.IntegrityError):
            self.order("REAL-order")

    def test_snapshot_immutable(self):
        self.order(); self.payment()
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE synthetic_orders SET quote_cents=1")
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE synthetic_payments SET captured_cents=1")

    def test_unknown_not_zero(self):
        self.order()
        row=self.db.execute("SELECT * FROM synthetic_order_metrics").fetchone()
        self.assertIsNone(row["gross_cents"])
        self.assertIsNone(row["fulfillment_minutes"])
        self.assertIsNone(row["net_receipts_cents_per_hour"])

    def test_demo_no_double_count(self):
        result=demo()
        self.assertEqual(result["environment"],"synthetic")
        row=result["metrics"][0]
        self.assertEqual(row["gross_cents"],3999)
        self.assertEqual(row["net_receipts_cents"],3849)
        self.assertEqual(row["fulfillment_minutes"],30)

    def test_gate_fail_closed(self):
        base=dict(suitability="accepted",payment_verified=True,intake_accepted=True,intake_version="v1",approved_version="v1",owner_approved=True)
        for change,stage in [({}, "manual_review_only"), ({"suitability":"pain"},"hold_suitability"),
            ({"suitability":None},"hold_suitability"), ({"payment_verified":"true"},"hold_payment"),
            ({"intake_version":None},"hold_intake"), ({"intake_accepted":False},"hold_intake"),
            ({"approved_version":"v0"},"hold_approval"), ({"owner_approved":False},"hold_approval")]:
            with self.subTest(change=change):
                result=readiness(**(base|change))
                self.assertEqual(result["stage"],stage)
                self.assertFalse(any(result[k] for k in ("checkout_enabled","authoring_enabled","delivery_enabled")))

if __name__=="__main__":
    unittest.main()
