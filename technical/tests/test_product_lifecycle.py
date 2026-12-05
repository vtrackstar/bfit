import unittest,sqlite3
from dataclasses import replace
from technical.bfit.product_lifecycle import *
from technical.bfit.portfolio import inventory
class LifecycleTests(unittest.TestCase):
    def setUp(self):
        self.db=database();self.addCleanup(self.db.close);seed(self.db)
        self.key="coaching:S10";self.g={k:True for k in GATES}
    def go(self,key=None,state=None,terms=None,**kwargs):
        key=key or self.key
        return change(self.db,key,current(self.db,key)["revision"],state=state,terms=terms,reason="fixture",fictional=True,**kwargs)
    def available(self,key=None):
        self.go(key,"review_ready",gates=self.g);self.go(key,"simulated_available",gates=self.g)
    def test_seed_no_sales(self):
        r=report(self.db);self.assertEqual(len(r["products"]),36)
        self.assertEqual({x["product_key"]:x["terms"]["price_cents"] for x in r["products"]},{k:v["price_cents"] for k,v in inventory().items()})
        self.assertTrue(all(not x["sales_enabled"] and x["state"]=="proposed" for x in r["products"]))
    def test_configuration_and_unknown_adapter(self):
        k="SYN-download";add(self.db,k,"digital_download",Terms("Template",1900),reason="fixture",fictional=True)
        self.go(k,"review_ready",gates=self.g)
        with self.assertRaisesRegex(Hold,"adapter_not_implemented"):self.go(k,"simulated_available",gates=self.g)
        with self.assertRaises(Hold):add(self.db,k,"course",Terms("Course",1000),reason="fixture",fictional=True)
    def test_gates_and_stale(self):
        with self.assertRaises(Hold):self.go(state="review_ready",gates={})
        with self.assertRaises(Hold):self.go(state="simulated_available",gates=self.g)
        self.go(state="review_ready",gates=self.g)
        with self.assertRaisesRegex(Hold,"stale"):change(self.db,self.key,1,state="retiring",reason="fixture",fictional=True)
    def test_price_revision_protects_contract(self):
        self.available();accept(self.db,self.key,3,"SYN-old",fictional=True)
        old=Terms(**json.loads(current(self.db,self.key)["terms_json"]))
        self.go(state="proposed",terms=replace(old,price_cents=21900))
        with self.assertRaises(Hold):accept(self.db,self.key,4,"SYN-too-early",fictional=True)
        self.available();accept(self.db,self.key,6,"SYN-new",fictional=True)
        rows=list(self.db.execute("SELECT * FROM commitments ORDER BY revision"))
        self.assertEqual([json.loads(r["locked_terms_json"])["price_cents"] for r in rows],[19900,21900])
    def test_pause_and_retire(self):
        self.available();accept(self.db,self.key,3,"SYN-old",fictional=True)
        self.go(state="paused")
        with self.assertRaises(Hold):accept(self.db,self.key,4,"SYN-other",fictional=True)
        self.go(state="retiring")
        with self.assertRaisesRegex(Hold,"outstanding"):self.go(state="retired",obligations_verified=True)
        with self.assertRaises(Hold):resolve(self.db,"SYN-old","contract_ended","SYN-proof",fictional=True)
        resolve(self.db,"SYN-old","contract_ended","SYN-proof",fictional=True,verified=True)
        self.go(state="retired",obligations_verified=True)
        with self.assertRaises(Hold):self.go(state="review_ready",gates=self.g)
        with self.assertRaises(sqlite3.IntegrityError):self.db.execute("DELETE FROM commitments")
    def test_credit_terms_preserved(self):
        k="video:video-exercise-3";self.available(k);accept(self.db,k,3,"SYN-pack",fictional=True)
        old=Terms(**json.loads(current(self.db,k)["terms_json"]))
        self.go(k,"proposed",terms=replace(old,credits=5))
        row=self.db.execute("SELECT locked_terms_json FROM commitments WHERE commitment_id='SYN-pack'").fetchone()
        self.assertEqual(json.loads(row[0])["credits"],3)
    def test_invalid_and_duplicate(self):
        with self.assertRaises(Hold):add(self.db,"SYN-bad","affiliate",Terms("Referral",99),reason="fixture",fictional=True)
        self.available();accept(self.db,self.key,3,"SYN-once",fictional=True)
        with self.assertRaises(Hold):accept(self.db,self.key,3,"SYN-once",fictional=True)
        with self.assertRaises(sqlite3.IntegrityError):self.db.execute("UPDATE product_revisions SET state='retired'")
if __name__=="__main__":unittest.main()
