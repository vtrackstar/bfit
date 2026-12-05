import copy,os,unittest,json,tempfile
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import patch
import psycopg
from pathlib import Path
from .source_adapter import read_fixture
from fastapi.testclient import TestClient
from .contracts import fixture,manifest,validate,Hold
from .store import connect,migrate,ingest,summarize
from .api import app
TOKEN="fixture-only-not-a-real-secret-0000000000"
AUTH={"Authorization":"Bearer "+TOKEN}
class ContractTests(unittest.TestCase):
    def setUp(self):
        p=patch.dict(os.environ,{"BFIT_SYNTHETIC_API_TOKEN":TOKEN});p.start();self.addCleanup(p.stop)
    def test_contracts(self):
        b=fixture();validate(b)
        for group,field,value in [("invoices","gross_cents",1),("credit_events","units",999),("orders","payment_ref","SYN-pay-inv"),("training","order_id","SYN-v")]:
            c=copy.deepcopy(b);c["records"][group][0][field]=value;c["manifest"]=manifest(c["records"])
            with self.assertRaises(Hold):validate(c)
        b["records"]["marketing"][0]["email"]="bad"
        with self.assertRaises(Hold):validate(b)
    def test_file_adapter(self):
        with tempfile.TemporaryDirectory() as td:
            p=Path(td)/"fixture.json"
            p.write_text(json.dumps(fixture()))
            self.assertEqual(read_fixture(p)["revision"],1)
            p.write_text('{"environment":"synthetic","environment":"live"}')
            with self.assertRaises(Hold):read_fixture(p)
    def test_local_connection_guard(self):
        from unittest.mock import patch
        with patch.dict(os.environ,{"BFIT_SYNTHETIC_DSN":"postgresql://fixture@192.0.2.1/bfit_synthetic"}),patch("psycopg.connect") as connection:
            with self.assertRaises(RuntimeError):connect()
            connection.assert_not_called()
    def test_api(self):
        with TestClient(app) as c:
            self.assertFalse(c.get("/health").json()["production_enabled"])
            self.assertEqual(c.get("/v1/catalog").status_code,401)
            self.assertEqual(c.get("/v1/catalog",headers={"Authorization":"Bearer wrong"}).status_code,401)
            r=c.get("/v1/catalog",headers=AUTH);self.assertEqual(r.status_code,200);self.assertEqual(len(r.json()["data"]),36)
            self.assertEqual(c.post("/v1/snapshot",json={}).status_code,405)
            self.assertEqual(c.get("/v1/programming/example",headers=AUTH).status_code,200)
            self.assertEqual(c.get("/v1/bi/example",headers=AUTH).status_code,200)
            self.assertEqual(c.get("/v1/portal",headers=AUTH).status_code,200)
            self.assertEqual(c.get("/v1/catalog",headers=AUTH|{"Host":"unexpected.invalid"}).status_code,400)
            self.assertEqual(r.headers["Cache-Control"],"no-store")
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
            db.execute("ALTER ROLE bfit_fixture_reader LOGIN PASSWORD 'reader_fixture_only'")
            with self.assertRaises(psycopg.Error):db.execute("UPDATE bfit_synthetic.orders SET fee_cents=0 WHERE revision=1")
        with connect(reader=True) as reader:
            self.assertEqual(summarize(reader)["revision"],2)
            with self.assertRaises(psycopg.Error):reader.execute("DELETE FROM bfit_synthetic.orders WHERE revision=1")
        b3=fixture(3);b3["records"]["orders"][0]["fee_cents"]=150;b3["manifest"]=manifest(b3["records"])
        def submit(_):
            with connect() as db:return ingest(db,b3,fictional=True)
        with ThreadPoolExecutor(max_workers=2) as ex:
            self.assertEqual(sorted(ex.map(submit,range(2))),["fictional_snapshot_imported","replay_noop"])
        with patch.dict(os.environ,{"BFIT_SYNTHETIC_API_TOKEN":TOKEN}),TestClient(app) as c:
            r=c.get("/v1/snapshot",headers=AUTH);self.assertEqual(r.status_code,200);self.assertEqual(r.json()["data"]["revision"],3)
        with connect() as db:
            bad=copy.deepcopy(b3);bad["records"]["orders"][0]["fee_cents"]=151;bad["manifest"]=manifest(bad["records"])
            with self.assertRaises(Hold):ingest(db,bad,fictional=True)
            self.assertEqual(summarize(db)["revision"],3)
            # Privileged alteration despite trigger protection: verify digest catches same-total changes.
            class RollbackProbe(Exception):pass
            with self.assertRaises(RollbackProbe):
                with db.transaction():
                    db.execute("ALTER TABLE bfit_synthetic.marketing DISABLE TRIGGER immutable_snapshot")
                    db.execute("UPDATE bfit_synthetic.marketing SET qualified=11 WHERE revision=3")
                    with self.assertRaisesRegex(Hold,"snapshot_digest_mismatch"):summarize(db,3)
                    with self.assertRaisesRegex(Hold,"snapshot_digest_mismatch"):ingest(db,b3,fictional=True)
                    raise RollbackProbe()
            self.assertEqual(summarize(db)["revision"],3)
if __name__=="__main__":unittest.main()
