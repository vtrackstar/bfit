import unittest
from copy import deepcopy
from dataclasses import replace
from technical.bfit.product_manager import *
from technical.bfit.product_lifecycle import open_commitments
from technical.bfit.revenue_planning import Week,Option,review
class ManagerTests(unittest.TestCase):
    def setUp(self):
        self.db=database();self.addCleanup(self.db.close);seed(self.db);self.key="coaching:S10"
        self.g={k:True for k in GATES}
    def run_cmd(self,c):
        p=prepare(self.db,c,fictional=True)
        return apply(self.db,c,p["preview_digest"],fictional=True)
    def available(self):
        self.run_cmd(command("review_ready",self.key,1,gates=self.g))
        self.run_cmd(command("simulate_available",self.key,2,gates=self.g))
    def test_preview_and_confirmation(self):
        c=command("revise",self.key,1,terms=Terms("premium",21900))
        p=prepare(self.db,c,fictional=True)
        self.assertEqual(current(self.db,self.key)["revision"],1)
        altered=deepcopy(c);altered["terms"]["price_cents"]=22900
        with self.assertRaisesRegex(Hold,"stale_or_changed"):apply(self.db,altered,p["preview_digest"],fictional=True)
        self.assertEqual(apply(self.db,c,p["preview_digest"],fictional=True)["revision"],2)
        with self.assertRaises(Hold):apply(self.db,c,p["preview_digest"],fictional=True)
    def test_obligations_change_invalidates_preview(self):
        self.available()
        c=command("pause",self.key,3);p=prepare(self.db,c,fictional=True)
        accept(self.db,self.key,3,"SYN-contract",fictional=True)
        with self.assertRaisesRegex(Hold,"stale_or_changed"):apply(self.db,c,p["preview_digest"],fictional=True)
        self.run_cmd(c);self.run_cmd(command("retire",self.key,4))
        c=command("finalize_retirement",self.key,5,verified=True);p=prepare(self.db,c,fictional=True)
        self.assertIn("outstanding_obligations",p["blockers"])
        with self.assertRaises(Hold):apply(self.db,c,p["preview_digest"],fictional=True)
        resolve(self.db,"SYN-contract","contract_ended","SYN-evidence",fictional=True,verified=True)
        self.assertEqual(self.run_cmd(c)["state"],"retired")
    def test_unsupported_model(self):
        k="SYN-course";self.run_cmd(command("add",k,0,model="course",terms=Terms("Course",5000)))
        self.run_cmd(command("review_ready",k,1,gates=self.g))
        c=command("simulate_available",k,2,gates=self.g);p=prepare(self.db,c,fictional=True)
        self.assertIn("adapter_not_implemented",p["blockers"])
        with self.assertRaises(Hold):apply(self.db,c,p["preview_digest"],fictional=True)
    def test_missing_gate_and_nonfixture(self):
        c=command("review_ready",self.key,1,gates={})
        self.assertIn("missing_fixture_gates",prepare(self.db,c,fictional=True)["blockers"])
        with self.assertRaises(Hold):prepare(self.db,c)
        with self.assertRaises(Hold):prepare(self.db,c|{"unexpected":"field"},fictional=True)
    def test_demo(self):
        self.assertFalse(demo()["registry"]["production_enabled"])
    def test_digital_future_and_stress_components(self):
        w=Week(1000,0,0,100,0,0,10,10,0,0,0,1)
        o=Option("SYN-download","digital_download",(w,)*4,(w,)*4,True,0)
        kw=dict(working_ceiling=[120]*4,protected_minutes=[30]*4,existing_minutes=[20]*4,admin_buffer_minutes=[10]*4,
            incremental_cash_budget_cents=10000,ongoing_available_minutes=60,minimum_contribution_cents=1000,
            obligations_verified=True,nonoverlap_verified=True,fictional=True)
        self.assertEqual(review([o],**kw)["status"],"hold_future_commitment_understated")
        o=replace(o,ongoing_stress_weekly_minutes=20,stress=(replace(w,maintenance_minutes=0,support_minutes=20),)*4)
        self.assertEqual(review([o],**kw)["status"],"hold_stress_not_conservative")
if __name__=="__main__":unittest.main()
