import unittest
from dataclasses import replace
from technical.bfit.programming import Case,Movement,library,digest,draft,demo,feedback_review

class ProgrammingTests(unittest.TestCase):
    # All amounts are arbitrary fictional inputs for software verification, not BFIT dose recommendations.
    def setUp(self):
        _,lib=library()
        self.c=Case("SYN-case","v1","general_adult","strength","normal",("dumbbell","stable_floor"),(10,0,10,0,0,0,0),True,True,True)
        self.m=Movement("BFIT-00001",digest(lib["BFIT-00001"]),("dumbbell","stable_floor"),True,"strength","develop",4,2,8,40,90,60,2,"controlled","fictional input")
    def run_case(self,c=None,m=None,**kw):
        return draft(c or self.c,[self.m if m is None else m],**(dict(payment_verified=True,intake_accepted=True,suitability="accepted")|kw))
    # Protect reconciled direct-set totals, daily time bounds, determinism and the unapproved delivery state.
    def test_dose_and_time(self):
        r=demo()
        self.assertEqual(r["status"],"draft_for_owner_review")
        self.assertFalse(r["delivery_enabled"])
        self.assertFalse(r["owner_approved"])
        self.assertEqual(sum(x["planned_sets"] for x in r["plan"]["weekly_direct_sets"]),6)
        self.assertTrue(all(x["estimated_seconds"]<=x["available_seconds"] for x in r["plan"]["week"]))
        self.assertEqual(r,demo())
    # Accepted intake and payment fixtures cannot bypass symptom routing or synthetic-only scope.
    def test_safety_and_paid_gate(self):
        for s,status in [("pain","stop_and_hcp_review"),("uncertain","stop_and_hcp_review"),("urgent","urgent_stop_and_emergency_guidance"),("unusual_fatigue","hold_recovery_review")]:
            self.assertEqual(self.run_case(replace(self.c,safety=s))["status"],status)
        self.assertEqual(self.run_case(payment_verified=False)["status"],"hold_payment")
        self.assertEqual(self.run_case(intake_accepted=False)["status"],"hold_intake")
        self.assertEqual(self.run_case(replace(self.c,synthetic=False))["status"],"hold_nonfictional_case")
    def test_scope_equipment_and_stale_library(self):
        self.assertEqual(self.run_case(replace(self.c,population="competitive_athlete"))["status"],"hold_manual_population_or_scope")
        self.assertEqual(self.run_case(replace(self.c,equipment=()))["status"],"hold_exercise_suitability_or_unvalidated_quality")
        self.assertEqual(self.run_case(m=replace(self.m,catalog_hash="old"))["status"],"hold_stale_or_unknown_exercise")
        self.assertEqual(self.run_case(m=replace(self.m,quality="power"))["status"],"hold_exercise_suitability_or_unvalidated_quality")
    # No added work and infeasible allocation are intentional hold outcomes, not failures to generate a sale.
    def test_existing_and_schedule(self):
        self.assertEqual(self.run_case(replace(self.c,external_training_reviewed=False))["status"],"hold_external_work_or_schedule")
        self.assertEqual(self.run_case(m=replace(self.m,existing_direct_sets=5))["status"],"hold_existing_work_exceeds_ceiling")
        self.assertEqual(self.run_case(m=replace(self.m,existing_direct_sets=4))["status"],"hold_no_added_work_needed")
        self.assertEqual(self.run_case(replace(self.c,day_minutes=(0,)*7))["status"],"hold_schedule_infeasible_or_manual_reallocation")
    def test_feedback_not_automatic(self):
        args=dict(safety="normal",completion="complete",effort_matched=True,recovery="normal",setup_comparable=True)
        self.assertFalse(feedback_review(**args)["auto_progress"])
        self.assertEqual(feedback_review(**(args|{"completion":"missed"}))["status"],"hold_review_no_catchup")
        self.assertEqual(feedback_review(**(args|{"safety":"pain"}))["status"],"stop_and_hcp_review")
    # A revised intake must invalidate the prior plan fingerprint even if numerical dose is unchanged.
    def test_input_version_changes_fingerprint(self):
        a=self.run_case();b=self.run_case(replace(self.c,intake_version="v2"))
        self.assertNotEqual(a["plan_fingerprint"],b["plan_fingerprint"])

if __name__=="__main__":
    unittest.main()
