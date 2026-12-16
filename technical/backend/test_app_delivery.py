import os,unittest
from concurrent.futures import ThreadPoolExecutor
import psycopg
from .store import connect,migrate
from .contracts import Hold
from .app_delivery import record
@unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN"),"requires dedicated local PostgreSQL")
class AppDeliveryTests(unittest.TestCase):
    def test_receipt_history(self):
        with connect() as db:migrate(db)
        row=dict(tenant="fixture-app-tenant",obligation="fixture-app-obligation",revision=1,intent="fixture-app-intent",evidence_digest="a"*64,receipt="fixture-app-receipt",outcome="uncertain")
        with self.assertRaises(Hold):record(row)
        with self.assertRaises(Hold):record(dict(row,tenant="actual"),fictional=True)
        with ThreadPoolExecutor(max_workers=2) as ex:
            result=list(ex.map(lambda _:record(row,fictional=True),range(2)))
        self.assertEqual(sorted(result),["fictional_evidence_recorded","replay_noop"])
        with self.assertRaises(Hold):record(dict(row,outcome="confirmed"),fictional=True)
        with self.assertRaises(Hold):record(dict(row,revision=3,intent="fixture-gap"),fictional=True)
        with self.assertRaises(Hold):record(dict(row,revision=2,intent="fixture-retry",receipt="fixture-other"),fictional=True)
        with self.assertRaises(Hold):record(dict(row,obligation="fixture-other-obligation",intent="fixture-other-intent"),fictional=True)
        confirmed=dict(row,revision=2,intent="fixture-confirm",outcome="confirmed")
        self.assertEqual(record(confirmed,fictional=True),"fictional_evidence_recorded")
        self.assertEqual(record(confirmed,fictional=True),"replay_noop")
        with self.assertRaises(Hold):record(dict(confirmed,revision=3,intent="fixture-duplicate"),fictional=True)
        with connect() as db:
            self.assertEqual(db.execute("SELECT count(*) n FROM bfit_synthetic.app_delivery_evidence WHERE tenant=%s",(row["tenant"],)).fetchone()["n"],2)
            with self.assertRaises(psycopg.Error):db.execute("DELETE FROM bfit_synthetic.app_delivery_evidence")
            self.assertFalse(db.execute("SELECT has_table_privilege('bfit_fixture_reader','bfit_synthetic.app_delivery_evidence','SELECT') allowed").fetchone()["allowed"])
if __name__=="__main__":unittest.main()
