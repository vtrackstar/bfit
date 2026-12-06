"""Synthetic acceptance tests for the isolated support rules; no real sends."""
import json
import csv
import io
import unittest
from datetime import date, datetime, timezone, timedelta
from technical.bfit.paid_program_support import (
    Session, Entry, completion_review, schedule_events, render_preview, LIBRARY,
    review_csv_report, CSV_HEADER, working_set_credit, review_reward_offer
)


class PaidProgramSupportTests(unittest.TestCase):
    today = date(2026, 12, 6)

    def review(self, n, done, source="native", **kwargs):
        schedule = [Session(str(i)) for i in range(n)]
        entries = [Entry(str(i), "completed" if i < done else "missed",
                         self.today if i < done else None, source) for i in range(n)]
        return completion_review(schedule, entries, as_of=self.today,
                                 schedule_verified=True, **kwargs)

    def test_exact_threshold_boundaries(self):
        for n, threshold in [(12,10),(24,20),(36,29),(48,39),(60,48)]:
            for done in (threshold-1, threshold):
                with self.subTest(n=n, done=done):
                    result = self.review(n,done)
                    self.assertEqual(result["threshold"],threshold)
                    self.assertEqual(result["status"], "eligible_for_owner_review"
                                     if done == threshold else "not_yet_eligible")
                    self.assertFalse(result["coupon_authorized"])

    def test_paper_and_native_parity(self):
        self.assertEqual(self.review(36,29), self.review(36,29,"paper"))

    def test_optional_not_counted(self):
        result = completion_review([Session("a"),Session("b",False)],
                 [Entry("a","missed"),Entry("b","completed",self.today)],
                 as_of=self.today,schedule_verified=True)
        self.assertEqual((result["required"],result["completed"]),(1,0))

    def test_duplicate_and_unknown_hold(self):
        result = completion_review([Session("a")],
                 [Entry("a","completed",self.today)]*2+[Entry("b","completed",self.today)],
                 as_of=self.today,schedule_verified=True)
        self.assertEqual(result["status"],"needs_clarification")
        self.assertEqual(result["completed"],0)
        self.assertIn("duplicate_entry",result["issues"])
        self.assertIn("unknown_session",result["issues"])

    def test_adapted_requires_review(self):
        for reviewed in (True,False):
            result = completion_review([Session("a")],
                     [Entry("a","adapted",self.today,"paper",reviewed)],
                     as_of=self.today,schedule_verified=True)
            self.assertEqual(result["completed"],int(reviewed))
            self.assertEqual(result["status"],"eligible_for_owner_review"
                             if reviewed else "needs_clarification")

    def test_missing_future_and_unverified(self):
        for entries in ([],[Entry("a","completed")],
                        [Entry("a","completed",date(2026,12,7))]):
            result = completion_review([Session("a")],entries,as_of=self.today,
                                       schedule_verified=True)
            self.assertEqual(result["status"],"needs_clarification")
        self.assertEqual(completion_review([],[],as_of=self.today)["status"],"needs_clarification")
        self.assertEqual(self.review(0,0)["status"],"not_applicable")

    def test_calendar_and_stable_identity(self):
        for n in (4,8,12):
            result = schedule_events(date(2026,3,6),n,order_id="SYN-1",sequence_instance_id="A")
            self.assertEqual(len(result),n+1)
            self.assertEqual(result[0]["kind"],"welcome")
            self.assertEqual(result[1]["due_local_date"],"2026-03-13")
            self.assertEqual(result[-1]["kind"],"final")
            self.assertEqual(len({x["key"] for x in result}),n+1)
        with self.assertRaises(ValueError):
            schedule_events(self.today,7,order_id="SYN-1",sequence_instance_id="A")

    def test_all_preview_profiles_and_durations(self):
        library = json.loads(LIBRARY.read_text(encoding="utf-8"))
        count = 0
        for profile in library["programTips"]:
            for n in (4,8,12):
                for week in range(n+1):
                    for name in ("Alex", "", "A\nB", "Élodie"):
                        rendered = render_preview(profile,n,week,name=name,library=library)
                        body = rendered["body"]
                        self.assertTrue(body.endswith("Coach Bryan | BFit Training"))
                        self.assertNotIn("{{",body)
                        self.assertNotIn("25%",body)
                        self.assertFalse(rendered["send_allowed"])
                        self.assertTrue(rendered["preview_only"])
                        if name in ("","A\nB"):
                            self.assertTrue(body.startswith("Hey there,"))
                        if week == (n+1)//2:
                            self.assertIn(library["encouragement"]["midpoint"]["text"],body)
                        if week == n-1:
                            self.assertIn(library["encouragement"]["late"]["text"],body)
                        if week == n:
                            self.assertIn(library["encouragement"]["final"]["text"],body)
                        count += 1
        self.assertEqual(count,3240)

    def test_welcome_truthful_variants(self):
        profile = "premade-hypertrophy"
        default = render_preview(profile,12,0)["body"]
        self.assertNotIn("tracker",default)
        self.assertNotIn("Each week",default)
        with_tracker = render_preview(profile,12,0,tracker_verified=True,
                                      weekly_support_verified=True)["body"]
        self.assertIn("Record each workout when you finish or stop",with_tracker)
        self.assertIn("Save backups",with_tracker)
        self.assertIn("review instructions",with_tracker)
        self.assertNotIn("Record each workout when you finish or stop",default)
        self.assertNotIn("Save backups",default)
        self.assertNotIn("correct entries",with_tracker)
        self.assertNotIn("25%",with_tracker)
        self.assertIn("Each week",with_tracker)
        paper = render_preview(profile,12,0,paper_log_verified=True)["body"]
        self.assertIn("Paper is fine",paper)
        with self.assertRaises(ValueError):
            render_preview("unknown",12,0)

    def test_csv_contract_and_paper_equivalence(self):
        def report(source, required="true", duplicate=False):
            output = io.StringIO(newline="")
            writer = csv.writer(output)
            writer.writerow(CSV_HEADER)
            row = ["a","1","1",required,"completed","2026-12-01",
                   "2026-12-06T00:00:00.000Z","2026-12-06T00:00:00.000Z",
                   source,"device","A, B\nC é"]
            writer.writerow(row)
            writer.writerow(["b","1","2","false","not_started","","","","","unknown",""])
            if duplicate:
                writer.writerow(row)
            return output.getvalue()
        schedule = [Session("a"),Session("b",False)]
        def review(raw):
            return review_csv_report(raw,schedule,as_of=self.today,schedule_verified=True)
        result = review(report("paper"))
        self.assertEqual(result,review(report("native")))
        self.assertEqual(result["status"],"eligible_for_owner_review")
        self.assertFalse(result["coupon_authorized"])
        self.assertIn("required_status_mismatch",review(report("paper","false"))["issues"])
        self.assertIn("duplicate_entry",review(report("paper",duplicate=True))["issues"])
        self.assertIn("invalid_report_header",review("wrong")["issues"])

    def test_csv_untouched_required_session(self):
        raw = ",".join(CSV_HEADER)+"\n"+"a,1,1,true,not_started,,,,,unknown,\n"
        result = review_csv_report(raw,[Session("a")],as_of=self.today,schedule_verified=True)
        self.assertEqual(result["status"],"not_yet_eligible")
        self.assertEqual(result["completed"],0)

    def test_interrupted_never_earns_completion_credit(self):
        result = completion_review([Session("a")],[Entry("a","interrupted")],
                                   as_of=self.today,schedule_verified=True)
        self.assertEqual(result["completed"],0)
        self.assertEqual(result["status"],"not_yet_eligible")
        self.assertFalse(result["coupon_authorized"])

    def test_partial_weight_and_review_boundaries(self):
        work=[{"id":"a","planned":12,"done":9}]
        self.assertEqual(working_set_credit(work),0.5)
        self.assertEqual(working_set_credit([{"id":"a","planned":6,"done":12},{"id":"b","planned":6,"done":0}]),0)
        schedule=[Session(str(i)) for i in range(48)]
        entries=[Entry(str(i),"completed",self.today) if i<35 else Entry(str(i),"partial",self.today,"paper",False,work,True) if i<43 else Entry(str(i),"missed") for i in range(48)]
        r=completion_review(schedule,entries,as_of=self.today,schedule_verified=True,partial_policy_approved=True)
        self.assertEqual(r["completed"],39)
        self.assertEqual(r["status"],"eligible_for_owner_review")
        self.assertFalse(r["coupon_authorized"])
        self.assertEqual(completion_review(schedule,entries,as_of=self.today,schedule_verified=True)["status"],"needs_clarification")
        entries[42]=Entry("42","missed")
        self.assertEqual(completion_review(schedule,entries,as_of=self.today,schedule_verified=True,partial_policy_approved=True)["status"],"not_yet_eligible")

    def test_csv_partial_requires_matched_owner_evidence(self):
        work=[{"id":"a","planned":4,"done":3}]
        out=io.StringIO(); w=csv.writer(out);w.writerow(CSV_HEADER+("work_evidence",));w.writerow(["a","1","1","true","partial",self.today.isoformat(),"","","paper","unknown","",json.dumps(work)])
        raw=out.getvalue();schedule=[Session("a")]
        opts=dict(as_of=self.today,schedule_verified=True,partial_policy_approved=True)
        self.assertEqual(review_csv_report(raw,schedule,**opts)["status"],"needs_clarification")
        r=review_csv_report(raw,schedule,approved_partial_work={"a":{"completed_on":self.today.isoformat(),"work":work}},**opts)
        self.assertEqual(r["completed"],0.5)
        self.assertFalse(r["coupon_authorized"])


    def test_reward_quote_checks_exact_first_charge_renewal_restrictions_and_expiry(self):
        now=datetime(2026,12,6,15,tzinfo=timezone.utc)
        q=dict(environment="sandbox_fixture",owner_reviewed=True,eligibility_verified=True,
            coaching_accepted=True,approved_terms_verified=True,provider_mapping_verified=True,
            customer_matched=True,prior_reward_clear=True,commercial_message_permitted=True,
            buyer_id="SYN-B",customer_ref="SYN-C",approved_price_ref="SYN-P",
            order_id="SYN-O",approval_ref="SYN-A",coaching_key="coaching_premium",
            currency="usd",interval_unit="day",interval_count=30,regular_cents=19900,
            first_charge_cents=14925,percent_off=25,discount_duration="once",max_redemptions=1,
            customer_restricted=True,coaching_product_restricted=True,stacking_allowed=False,
            verified_at=now.isoformat(),issued_at=now.isoformat(),
            expires_at=(now+timedelta(days=30)).isoformat())
        for key,regular,first in (("coaching_premium",19900,14925),("coaching_elite",49900,37425)):
            result=review_reward_offer(q|{"coaching_key":key,"regular_cents":regular,"first_charge_cents":first},now=now)
            self.assertEqual(result["status"],"ready_for_owner_review")
            self.assertEqual(result["first_charge_cents"],first)
            self.assertEqual(result["renewal_cents"],regular)
            self.assertFalse(result["coupon_authorized"])
            self.assertFalse(result["send_allowed"])
        for key,value in (("environment","live"),("prior_reward_clear",False),
                ("coaching_accepted",False),("commercial_message_permitted",False),
                ("percent_off",20),("first_charge_cents",14924),("regular_cents",49900),
                ("interval_unit","month"),("discount_duration","forever"),("max_redemptions",True),
                ("customer_restricted",False),("coaching_product_restricted",False),
                ("stacking_allowed",True),("coaching_key","premade-hypertrophy"),
                ("expires_at",(now+timedelta(days=31)).isoformat()),
                ("verified_at",(now-timedelta(minutes=16)).isoformat())):
            self.assertEqual(review_reward_offer(q|{key:value},now=now)["status"],"held")
        self.assertEqual(review_reward_offer(q,now=now+timedelta(days=30))["status"],"held")
