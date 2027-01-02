import unittest,sqlite3
from dataclasses import replace
from contextlib import closing
from technical.bfit.coach_registry import *
from technical.bfit import universal_builder as b,cohort_value as cv,integration_contract as ic
class ConsolidatedTests(unittest.TestCase):
    # Test scope, version immutability and fixture-only status separately from actual approval.
    def test_registry(self):
        with closing(database()) as db:
            d=fixture();register(db,d,fictional=True)
            self.assertFalse(rule_review(db,d.decision_id,d.version,d.population,d.quality)["actual_owner_approved"])
            self.assertEqual(rule_review(db,d.decision_id,d.version,"hybrid",d.quality)["status"],"hold_missing_or_out_of_scope_decision")
            with self.assertRaises(sqlite3.IntegrityError):db.execute("UPDATE decisions SET status='retired'")
            p=replace(d,version="v2",status="provisional")
            register(db,p,fictional=True)
            self.assertEqual(rule_review(db,p.decision_id,p.version,p.population,p.quality)["status"],"hold_unreviewed_decision")
    # Protect signed change and missing/noncomparable measurement behavior, not a performance forecast.
    def test_outcomes(self):
        a=Outcome("SYN-a","p","v1","same","time","seconds","lower","2026-01-01","10",True)
        z=replace(a,day="2026-02-01",value="9")
        self.assertEqual(compare(a,z,fictional=True)["change"],"-1")
        self.assertIsNone(compare(a,replace(z,value=None),fictional=True)["change"])
        self.assertEqual(compare(a,replace(z,context="different"),fictional=True)["status"],"hold_noncomparable")
    # Coverage of every declared adapter is a data-contract check, not validation of physiological prescriptions.
    def test_all_adapters(self):
        r=b.example()
        self.assertEqual(r["status"],"draft_for_owner_review")
        self.assertEqual({s["modality"] for s in r["plan"]["sessions"]},set(b.MODALITIES))
        self.assertFalse(r["delivery_enabled"])
        self.assertIn("not for training",b.render(r["plan"]))
    # Independent modality, timing, safety, complete-week and concurrent-review requirements must all be enforced.
    def test_builder_gates(self):
        raw=dict(case_id="SYN-case",intake_version="v1",population="general_adult",goal="fixture",phase=None,safety="normal",weeks=1,day_minutes=[1]*7,equipment=["floor"],context="single_quality",external_reviewed=True,scope_reviewed=True,synthetic=True)
        s=b.Session("SYN-s",1,1,"mobility","practice",{"mobility_static":20},"fixture",20,10,10,("floor",),"SYN-mobility","v1",effort="fixture",rationale="fixture")
        with closing(database()) as db:
            register(db,fixture("mobility"),fictional=True)
            kw=dict(suitability="accepted",payment_verified=True,intake_accepted=True,cross_quality_reviewed=True)
            self.assertEqual(b.assemble(db,raw,[s],**kw)["status"],"draft_for_owner_review")
            self.assertEqual(b.assemble(db,raw,[replace(s,measures={"strength_direct_sets":2})],**kw)["status"],"hold_invalid_modality_dose_equipment_or_timing")
            self.assertEqual(b.assemble(db,raw,[replace(s,work_seconds=100)],**kw)["status"],"hold_daily_time_budget")
            self.assertEqual(b.assemble(db,raw|{"safety":"pain"},[s],**kw)["status"],"stop_and_hcp_review")
            self.assertEqual(b.assemble(db,raw|{"weeks":2},[s],**kw)["status"],"hold_unplanned_week")
            self.assertEqual(b.assemble(db,raw,[s],**(kw|{"cross_quality_reviewed":False}))["status"],"hold_concurrent_work_review")
    def test_cohort(self):
        r=cv.demo()
        self.assertIsNone(r["cohort"]["lifetime_value"])
        self.assertEqual(r["cohort"]["retention"],[1,.85,.75])
        self.assertEqual(r["capacity"]["status"],"hold_future_overcapacity")
        self.assertEqual(cv.analyze(cv.Cohort("SYN-x",10,(10,9,10),(1,1,1),(0,0,0),0,True,True))["status"],"hold_non_nested_cohort")
    def test_integration(self):
        e=ic.Event("sandbox","fixture","SYN-event","hash",True)
        self.assertEqual(ic.replay_review([e,e])["duplicates"],1)
        self.assertEqual(ic.replay_review([e,replace(e,payload_digest="other")])["status"],"hold_conflicting_duplicate")
        self.assertEqual(ic.replay_review([replace(e,environment="live")])["status"],"hold_unverified_or_live_event")
        r=ic.delivery_review(payment_verified=True,intake_accepted=True,safety="normal",plan_digest="a",review_digest="b",recipient_verified=True,scope_verified=True)
        self.assertEqual(r["status"],"hold_stale_review")
        self.assertFalse(r["delivery_enabled"])
if __name__=="__main__":unittest.main()
