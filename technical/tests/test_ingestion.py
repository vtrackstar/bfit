import unittest
from contextlib import closing
from technical.bfit.ingestion import database,fixture,ingest,summary,totals,demo
class IngestionTests(unittest.TestCase):
    def setUp(self):
        self.db=database();self.addCleanup(self.db.close)
    def run_batch(self,b):
        return ingest(self.db,b,fictional=True)["status"]
    def fix(self,b):
        b["manifest"]=totals(b["orders"],b["work"]);return b
    def test_import_replay_and_unknown(self):
        b=fixture()
        self.assertEqual(self.run_batch(b),"fictional_snapshot_imported")
        b["orders"].reverse();b["work"].reverse()
        self.assertEqual(self.run_batch(b),"replay_noop")
        s=summary(self.db)
        self.assertEqual(s["known_net_cents"],3849)
        self.assertIsNone(s["complete_net_cents"])
        self.assertEqual(s["orders_without_work"],1)
        self.assertEqual(s["manifest"]["logged_minutes"],25)
    def test_strict_and_manifest(self):
        b=fixture();b["orders"][0]["name"]="fictional"
        self.assertEqual(self.run_batch(b),"hold_invalid_order")
        b=fixture();b["manifest"]["gross_cents"]+=1
        self.assertEqual(self.run_batch(b),"hold_manifest_mismatch")
        b=fixture();b["orders"][0]["gross_cents"]=True
        self.assertEqual(self.run_batch(b),"hold_invalid_money")
        self.assertEqual(summary(self.db)["status"],"no_snapshot")
    def test_duplicates_orphans(self):
        b=fixture();b["orders"][1]["payment_ref"]=b["orders"][0]["payment_ref"]
        self.assertEqual(self.run_batch(b),"hold_duplicate_identity")
        b=fixture();b["work"][0]["order_id"]="SYN-orphan"
        self.assertEqual(self.run_batch(b),"hold_invalid_or_orphan_work")
        b=fixture();b["work"].append(dict(b["work"][0]))
        self.assertEqual(self.run_batch(b),"hold_duplicate_work")
    def test_version_and_history(self):
        self.assertEqual(self.run_batch(fixture(2)),"hold_version_gap")
        self.run_batch(fixture())
        b=fixture();b["orders"][0]["fee_cents"]=100
        self.assertEqual(self.run_batch(self.fix(b)),"hold_conflicting_version")
        b=fixture(2);b["orders"].pop()
        self.assertEqual(self.run_batch(self.fix(b)),"hold_history_conflict")
        b=fixture(2);b["work"].pop()
        self.assertEqual(self.run_batch(self.fix(b)),"hold_work_history_conflict")
        b=fixture(2);b["orders"][0]["fee_cents"]=150
        self.assertEqual(self.run_batch(self.fix(b)),"fictional_snapshot_imported")
        self.assertIsNone(summary(self.db,1)["complete_net_cents"])
        self.assertEqual(summary(self.db)["complete_net_cents"],7698)
    def test_atomic_rollback(self):
        self.db.execute("CREATE TRIGGER simulated_failure BEFORE INSERT ON imported_work BEGIN SELECT RAISE(ABORT,'fixture failure'); END")
        self.assertEqual(self.run_batch(fixture()),"hold_transaction_rolled_back")
        self.assertEqual(summary(self.db)["status"],"no_snapshot")
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM imported_orders").fetchone()[0],0)
    def test_larger_batch(self):
        b=fixture()
        b["orders"]=[dict(order_id=f"SYN-{i}",service_id="S13",payment_ref=f"SYN-pay-{i}",gross_cents=3999,refund_cents=0,fee_cents=150) for i in range(1000)]
        b["work"]=[dict(order_id=f"SYN-{i}",stage="authoring",minutes=25) for i in range(1000)]
        self.assertEqual(self.run_batch(self.fix(b)),"fictional_snapshot_imported")
        s=summary(self.db)
        self.assertEqual(s["complete_net_cents"],3849000)
        self.assertEqual(s["manifest"]["logged_minutes"],25000)
        self.assertEqual(s["orders_without_work"],0)
    def test_demo_no_action(self):
        d=demo();self.assertEqual(d["replay"]["status"],"replay_noop")
        self.assertFalse(d["second"]["production_enabled"])
        self.assertIsNone(d["current"]["actual_metrics"])
if __name__=="__main__":unittest.main()
