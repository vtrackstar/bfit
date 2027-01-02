import unittest
import sqlite3
from dataclasses import replace
from technical.bfit.training_data import *
class TrainingDataTests(unittest.TestCase):
    def setUp(self):
        self.db=database();self.addCleanup(self.db.close)
        self.r=Record("SYN-case","v1","v1","recreational","fictional",None,4,"normal",True,True)
        self.e=Exposure("a","strength_direct_sets",2,"develop","squat/direct","planned")
    def record(self,entries=None,r=None):
        return record_plan(self.db,r or self.r,entries or [(1,1,self.e)],fictional_reviewed=True)
    # Protect separation of planned, external, comparable actual, explicit missed zero and unlogged NULL values.
    def test_distinct_units_and_unknown(self):
        r=demo()
        rows=r["weekly"]["rows"]
        strength=next(x for x in rows if x["week"]==1 and x["measure"]=="strength_direct_sets")
        mobility=next(x for x in rows if x["measure"]=="mobility_static")
        aerobic=next(x for x in rows if x["measure"]=="aerobic_qualifying_time")
        self.assertEqual((strength["planned_amount"],strength["external_reported_amount"],strength["comparable_logged_actual"]),(2,2,2))
        self.assertIsNone(mobility["comparable_logged_actual"])
        self.assertEqual(aerobic["comparable_logged_actual"],0)
        self.assertEqual(r["review"]["status"],"hold_missing_actuals")
    def test_invalid_measure_phase_and_safety(self):
        self.assertEqual(self.record([(1,1,replace(self.e,measure="generic_load"))])["status"],"hold_invalid_or_duplicate_exposure")
        self.assertEqual(self.record(r=replace(self.r,population="competitive_athlete"))["status"],"hold_unverified_record_or_safety")
        self.assertEqual(self.record(r=replace(self.r,safety="pain"))["status"],"hold_unverified_record_or_safety")
    # A revised plan must have a different fingerprint; direct mutation of an existing exposure is prohibited.
    def test_immutable_and_revision(self):
        a=self.record();b=self.record(r=replace(self.r,plan_version="v2"))
        self.assertNotEqual(a["fingerprint"],b["fingerprint"])
        with self.assertRaises(sqlite3.IntegrityError):self.db.execute("UPDATE exposure_rows SET amount=10")
    # Same numeric amount under a different setup is not comparable performance evidence.
    def test_feedback_and_context(self):
        self.record()
        self.assertEqual(review_week(self.db,"SYN-case","v1",1)["status"],"hold_missing_actuals")
        record_actual(self.db,"SYN-case","v1","a",amount=2,status="completed",context="different setup",effort="matched",recovery="normal",safety="normal",fictional=True)
        r=weekly_report(self.db,"SYN-case","v1")["rows"][0]
        self.assertIsNone(r["comparable_logged_actual"])
        self.assertEqual(r["noncomparable_actual_rows"],1)
        self.assertEqual(review_week(self.db,"SYN-case","v1",1)["status"],"hold_review_no_catchup")
    # A safety report must remain visible even when another planned exposure has no actual record.
    def test_pain_priority(self):
        self.record([(1,1,self.e),(1,2,replace(self.e,key="b"))])
        record_actual(self.db,"SYN-case","v1","a",amount=1,status="partial",context="squat/direct",effort="unknown",recovery="unknown",safety="pain",fictional=True)
        self.assertEqual(review_week(self.db,"SYN-case","v1",1)["status"],"stop_and_hcp_review")
    # The database must reject an actual observation attached to an external rather than planned exposure.
    def test_external_not_actual(self):
        self.record([(1,1,self.e),(1,2,replace(self.e,key="b",source="external"))])
        with self.assertRaises(sqlite3.IntegrityError):
            record_actual(self.db,"SYN-case","v1","b",amount=2,status="completed",context="squat/direct",effort="matched",recovery="normal",safety="normal",fictional=True)
    # An explicitly reviewed alternative remains unapproved and requires a new dose review.
    def test_substitution_no_auto(self):
        _,lib=library()
        kw=dict(source_hash=digest(lib["BFIT-00001"]),target_hash=digest(lib["BFIT-00002"]),relationship="partial",
            retained="controlled resistance",changed="different movement and muscle emphasis",equipment_verified=True,suitability_verified=True,fictional=True)
        r=substitution_review("BFIT-00001","BFIT-00002",**kw)
        self.assertEqual(r["status"],"alternative_for_coach_review")
        self.assertFalse(r["auto_substitute"])
        self.assertTrue(r["requires_new_dose_review"])
        self.assertEqual(substitution_review("BFIT-00001","BFIT-00002",**(kw|{"equipment_verified":False}))["status"],"hold_unverified_suitability")
if __name__=="__main__":unittest.main()
