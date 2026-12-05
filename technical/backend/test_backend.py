import copy,os,unittest
from fastapi.testclient import TestClient
from .contracts import fixture,manifest,validate,Hold
from .store import connect,migrate,ingest,summarize
from .api import app
class ContractTests(unittest.TestCase):
    def test_contracts(self):
        b=fixture();validate(b)
        for group,field,value in [("invoices","gross_cents",1),("credit_events","units",999),("orders","payment_ref","SYN-pay-inv"),("training","order_id","SYN-v")]:
            c=copy.deepcopy(b);c["records"][group][0][field]=value;c["manifest"]=manifest(c["records"])
            with self.assertRaises(Hold):validate(c)
        b["records"]["marketing"][0]["email"]="bad"
        with self.assertRaises(Hold):validate(b)
    def test_api(self):
        with TestClient(app) as c:
            self.assertFalse(c.get("/health").json()["production_enabled"])
            r=c.get("/v1/catalog");self.assertEqual(r.status_code,200);self.assertEqual(len(r.json()["data"]),36)
            self.assertEqual(c.post("/v1/snapshot",json={}).status_code,405)
            self.assertEqual(c.get("/v1/programming/example").status_code,200)
            self.assertEqual(c.get("/v1/bi/example").status_code,200)
@unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN"),"requires dedicated local PostgreSQL")
class DatabaseTests(unittest.TestCase):
    def test_end_to_end(self):
        with connect() as db:
            self.assertIn(migrate(db),("applied","already_applied"));self.assertEqual(migrate(db),"already_applied")
            b=fixture();self.assertEqual(ingest(db,b,fictional=True),"fictional_snapshot_imported")
            self.assertEqual(ingest(db,b,fictional=True),"replay_noop")
            s=summarize(db);self.assertEqual(s["manifest"]["gross_cents"],31899);self.assertIsNone(s["complete_net_cents"])
            self.assertEqual(s["locked_list_mrr_cents"],19900)
            b2=fixture(2);b2["records"]["subscriptions"][0]["locked_monthly_cents"]=20000;b2["records"]["invoices"][0]["gross_cents"]=20000;b2["manifest"]=manifest(b2["records"])
            with self.assertRaises(Hold):ingest(db,b2,fictional=True)
            self.assertEqual(summarize(db)["revision"],1)
            b2=fixture(2);b2["records"]["orders"][0]["fee_cents"]=150;b2["manifest"]=manifest(b2["records"])
            self.assertEqual(ingest(db,b2,fictional=True),"fictional_snapshot_imported")
            self.assertEqual(summarize(db)["complete_net_cents"],30899)
            self.assertIsNone(summarize(db,1)["complete_net_cents"])
        with TestClient(app) as c:
            r=c.get("/v1/snapshot");self.assertEqual(r.status_code,200);self.assertEqual(r.json()["data"]["revision"],2)
if __name__=="__main__":unittest.main()
