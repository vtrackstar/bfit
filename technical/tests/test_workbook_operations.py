from datetime import date, datetime
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile
from xml.etree import ElementTree as ET

from technical.bfit.operations import summarize, workbook_records, FIELDS, XML, REL_ID


class OperationalReportTests(unittest.TestCase):
    def setUp(self):
        self.epoch = date(1899, 12, 30)
        self.today = date(2026, 12, 5)

    def row(self, n, **kwargs):
        fields = {
            "Order ID": f"SYN-order-{n}", "Stripe reference": f"SYN-pay-{n}",
            "Payment verification": "Verified", "Service ID": "S13", "Buyer ID": "SYN-buyer",
            "Payment date": "2026-12-01", "Gross collected": "39.99", "Refunds": "0",
            "Payment fees": "1.50", "Fulfillment minutes": "30",
        }
        return n, fields | kwargs, self.epoch

    def test_counts_cash_and_work_without_treating_unknown_fees_as_zero(self):
        data = [self.row(2), self.row(3, **{"Payment fees": ""})]
        result = summarize(data, self.today)
        totals = result["recorded_receipts_by_service_and_collection_month"][0]
        self.assertEqual(totals["gross_cents"], 7998)
        self.assertEqual(totals["known_net_cents"], 3849)
        self.assertEqual(totals["net_per_logged_hour_cents"], 7698)
        self.assertIsNone(totals["complete_net_cents"])
        self.assertIsNone(totals["complete_contribution_cents"])
        self.assertEqual(result["recorded_buyer_counts"]["repeat_buyers"], 1)

    def test_order_contribution_deducts_direct_expenses(self):
        result = summarize([self.row(2, **{"Direct order expenses": "5.00"})], self.today)
        totals = result["recorded_receipts_by_service_and_collection_month"][0]
        self.assertEqual(totals["complete_net_cents"], 3849)
        self.assertEqual(totals["complete_contribution_cents"], 3349)

    def test_duplicate_even_when_other_row_is_malformed(self):
        rows = [self.row(2), self.row(3, **{"Stripe reference": "SYN-pay-2", "Payment fees": "unknown"})]
        result = summarize(rows, self.today)
        self.assertEqual(result["incomplete_rows"], [3])
        self.assertEqual(result["this_month"]["gross_cents"], 0)
        self.assertEqual(len(result["payment_holds"]), 2)

    def test_queue_uses_deadlines_and_does_not_remind_after_refund(self):
        rows = [
            self.row(2), self.row(3, **{"Refunds": "39.99"}),
            self.row(4, **{"Delivery due date": "2026-12-04"}),
            self.row(5, **{"Intake complete date": "2026-12-04"}),
            self.row(6, **{"Payment verification": "Failed"}),
        ]
        result = summarize(rows, self.today)
        self.assertEqual({r["row_number"]: r["action"] for r in result["owner_queue"]}, {
            2: "Review missing questionnaire", 4: "Delivery overdue", 5: "Review questionnaire",
        })
        self.assertEqual(result["payment_holds"][0]["row_number"], 6)

    def test_period_end_counts_once_and_dispute_holds_net(self):
        coaching = {"Billing type": "Monthly", "Subscription reference": "SYN-sub", "Invoice period end": "2026-12-08"}
        rows = [self.row(2, **coaching), self.row(3, **coaching), self.row(4, **{"Dispute status": "Open"})]
        result = summarize(rows, self.today)
        self.assertEqual(result["recorded_coaching_commitments"], {"paid_through": 1, "period_ends_within_week": 1})
        self.assertEqual(result["recorded_receipts_by_service_and_collection_month"][0]["incomplete_net_orders"], 1)
        self.assertIn("Review dispute", [r["action"] for r in result["owner_queue"]])

    def test_private_source_comparison_holds_mismatch_and_duplicate(self):
        with TemporaryDirectory() as directory:
            payments = Path(directory) / "payments.csv"
            payments.write_text(
                "payment_ref,service_id,gross_cents,currency,status,livemode\n"
                "SYN-pay-2,S13,3999,usd,paid,true\n"
                "SYN-pay-3,S13,3998,usd,paid,true\n"
                "SYN-orphan,S13,3999,usd,paid,true\n", encoding="utf8",
            )
            responses = Path(directory) / "questionnaires.csv"
            responses.write_text(
                "response_id,order_id,buyer_id,service_id\n"
                "SYN-r1,SYN-order-2,SYN-buyer,S13\n"
                "SYN-r1,SYN-order-3,SYN-buyer,S13\n", encoding="utf8",
            )
            result = summarize([self.row(2), self.row(3)], self.today,
                               payments=payments, questionnaires=responses)
        self.assertEqual(result["provider_payment_evidence"]["paid_references_missing_from_workbook"], 1)
        self.assertEqual(result["provider_payment_evidence"]["workbook_comparison"][1]["result"],
                         "Provider service or amount mismatch")
        self.assertTrue(all(r["result"] == "Response identity or service mismatch"
                            for r in result["questionnaire_evidence"]["workbook_comparison"]))
        self.assertEqual({r["row_number"]: r["action"] for r in result["owner_queue"]}, {
            2: "Reconcile questionnaire evidence", 3: "Reconcile Stripe evidence",
        })

    def test_accepted_programs_and_partially_delivered_video_packs_stay_visible(self):
        accepted = {"Intake complete date": "2026-12-02", "Accepted date": "2026-12-03"}
        rows = [
            self.row(2, **accepted, **{"Delivery due date": "2026-12-10"}),
            self.row(3, **accepted, **{"Billing type": "Pack", "Delivery due date": "2026-12-10",
                                      "Delivered date": "2026-12-04", "Credits sold": "3", "Credits used": "1"}),
            self.row(4, **accepted, **{"Billing type": "Pack", "Delivered date": "2026-12-04",
                                      "Credits sold": "3", "Credits used": "3"}),
            self.row(5, **accepted, **{"Delivery due date": "2026-12-20", "Refunds": "39.99"}),
            self.row(6, **accepted, **{"Delivery due date": "2026-12-10", "Status": "Delivered"}),
        ]
        result = summarize(rows, self.today)
        self.assertEqual({r["row_number"]: r["action"] for r in result["owner_queue"]}, {
            2: "Prepare program for coach review", 3: "Review private video delivery", 6: "Record delivery date",
        })
        workload = result["seven_day_fulfillment_workload"]
        self.assertEqual(sum(r["open_orders"] for r in workload), 2)
        self.assertEqual(sum(r["due_next_seven_days"] for r in workload), 2)
        self.assertEqual(workload[1]["remaining_recorded_review_credits"], 2)

    def test_unlinked_exports_show_actionable_references_without_creating_orders(self):
        with TemporaryDirectory() as directory:
            payments = Path(directory) / "payments.csv"
            payments.write_text(
                "payment_ref,service_id,gross_cents,currency,status,livemode\n"
                "SYN-pay-2,S13,3999,usd,paid,true\n"
                "SYN-duplicate,S13,3999,usd,paid,true\n"
                "SYN-duplicate,S99,3999,usd,pending,true\n"
                "SYN-missing,S13,3999,usd,paid,true\n"
                "SYN-test,S13,3999,usd,paid,false\n"
                "SYN-pending,S13,3999,usd,pending,true\n"
                "SYN-foreign,S13,3999,eur,paid,true\n",
                encoding="utf8",
            )
            responses = Path(directory) / "responses.csv"
            responses.write_text(
                "response_id,order_id,buyer_id,service_id\n"
                "SYN-shared,SYN-order-2,SYN-buyer,S13\n"
                "SYN-shared,SYN-A,SYN-buyer,S13\n"
                "SYN-shared,SYN-A,SYN-buyer,S13\n"
                "SYN-b1,SYN-B,SYN-buyer,S13\n"
                "SYN-b2,SYN-B,SYN-buyer,S13\n"
                "SYN-c1,SYN-C,SYN-buyer,S13\n",
                encoding="utf8",
            )
            result = summarize([self.row(2)], self.today, payments=payments, questionnaires=responses)
        stripe = result["provider_payment_evidence"]
        self.assertEqual(stripe["paid_references_missing_from_workbook"], 2)
        self.assertEqual(stripe["missing_payment_reference_details"], [
            {"payment_ref": "SYN-duplicate", "copies": 2, "service_id": None,
             "action": "Review duplicate Stripe evidence"},
            {"payment_ref": "SYN-missing", "copies": 1, "service_id": "S13",
             "action": "Check paid order before recording it"},
        ])
        forms = result["questionnaire_evidence"]
        self.assertEqual(forms["unlinked_responses"], 5)
        self.assertEqual(forms["unlinked_response_details"], [
            {"response_id": "SYN-shared", "order_id": "SYN-A", "action": "Review duplicate response reference"},
            {"response_id": "SYN-b1", "order_id": "SYN-B", "action": "Review multiple responses for order"},
            {"response_id": "SYN-b2", "order_id": "SYN-B", "action": "Review multiple responses for order"},
            {"response_id": "SYN-c1", "order_id": "SYN-C", "action": "Find the order before linking the response"},
        ])
        self.assertEqual(result["this_month"]["gross_cents"], 3999)
        self.assertEqual(result["owner_queue"][0]["action"], "Reconcile questionnaire evidence")

    def test_matched_response_export_suppresses_missing_questionnaire_reminder(self):
        with TemporaryDirectory() as directory:
            response = Path(directory) / "responses.csv"
            response.write_text("response_id,order_id,buyer_id,service_id\nSYN-r1,SYN-order-2,SYN-buyer,S13\n",
                                encoding="utf8")
            report = summarize([self.row(2)], self.today, questionnaires=response)
        self.assertEqual(report["owner_queue"][0]["action"], "Record matched questionnaire in workbook")

    def test_manual_reminder_requires_72_elapsed_hours_and_current_matching_evidence(self):
        paid = {"Billing type": "One-time", "Status": "Paid"}
        exceptions = {
            2: {}, 3: {}, 4: {}, 5: {"Refunds": "1"}, 6: {"Dispute status": "Open"},
            7: {"Follow-up date": "2026-12-04"}, 8: {"Billing type": "Pack"},
            9: {"Billing type": "Monthly"}, 10: {"Intake complete date": "2026-12-04"},
            11: {"Status": "In progress"}, 12: {}, 13: {}, 14: {}, 15: {},
        }
        rows = [self.row(n, **(paid | fields)) for n, fields in exceptions.items()]
        with TemporaryDirectory() as directory:
            payments = Path(directory) / "payments.csv"
            responses = Path(directory) / "responses.csv"
            stripe_rows = ["payment_ref,service_id,gross_cents,currency,status,livemode,paid_at"]
            for n in exceptions:
                timestamp = {3: "2026-12-02T17:00:00.000001Z", 15: ""}.get(n, "2026-12-02T12:00:00-05:00")
                status = "pending" if n == 12 else "paid"
                stripe_rows.append(f"SYN-pay-{n},S13,3999,usd,{status},true,{timestamp}")
            stripe_rows.append("SYN-pay-13,S13,3999,usd,paid,true,2026-12-02T17:00:00Z")
            payments.write_text("\n".join(stripe_rows), encoding="utf8")
            responses.write_text(
                "response_id,order_id,buyer_id,service_id\n"
                "SYN-r4,SYN-order-4,SYN-buyer,S13\n"
                "SYN-r14,SYN-order-14,SYN-other,S13\n", encoding="utf8",
            )
            report = summarize(rows, self.today, payments=payments, questionnaires=responses,
                               reminders_at=datetime.fromisoformat("2026-12-05T12:00:00-05:00"))
            with self.assertRaisesRegex(ValueError, "requires both exports"):
                summarize(rows, self.today, payments=payments,
                          reminders_at=datetime.fromisoformat("2026-12-05T12:00:00-05:00"))
        self.assertEqual(report["questionnaire_reminder_review"], [
            {"row_number": 2, "service_id": "S13", "due_date": None},
        ])

    def test_zero_recorded_receipts_do_not_claim_complete_business_coverage(self):
        report=summarize([],self.today)
        self.assertEqual(report["this_month"]["gross_cents"],0)
        self.assertEqual(report["coverage"]["workbook"],"recorded_rows_only")
        self.assertEqual(report["coverage"]["all_source_business_revenue"],"not_established")
        self.assertIsNone(report["coverage"]["actual_gross_target_gap_cents"])
        self.assertFalse(report["coverage"]["reminder_authorized"])
        with TemporaryDirectory() as directory:
            p=Path(directory)/"payments.csv"
            p.write_text("payment_ref,service_id,gross_cents,currency,status,livemode\n",encoding="utf8")
            r=Path(directory)/"responses.csv"
            r.write_text("response_id,order_id,buyer_id,service_id\n",encoding="utf8")
            covered=summarize([],self.today,payments=p,questionnaires=r)
            self.assertEqual(covered["coverage"]["payment_export"],"supplied_unattested")
            self.assertEqual(covered["coverage"]["questionnaire_export"],"supplied_unattested")
            self.assertIsNone(covered["coverage"]["actual_gross_target_gap_cents"])

    def test_future_payment_excluded_from_as_of_totals_and_buyer_counts(self):
        r=summarize([self.row(2),self.row(3,**{"Payment date":"2026-12-06"})],self.today)
        self.assertEqual(r["this_month"]["gross_cents"],3999)
        self.assertEqual(r["recorded_buyer_counts"]["repeat_buyers"],0)
        self.assertEqual(r["payment_holds"],[{"row_number":3,"payment_hold":"Payment date after report date"}])

    def test_unknown_video_balance_is_not_completed_or_zero_capacity(self):
        r=summarize([self.row(2,**{"Billing type":"Pack","Delivered date":"2026-12-04","Status":"Delivered","Credits sold":"3"}),
                     self.row(3,**{"Billing type":"Pack","Credits sold":"3","Credits used":"1","Delivered date":"2026-12-04"}),
                     self.row(4,**{"Billing type":"Pack","Credits sold":"3","Credits used":"4"}),
                     self.row(5,**{"Billing type":"Pack","Credits sold":"3","Refunds":"39.99"})],self.today)
        self.assertEqual(r["capacity_review"]["orders_with_unknown_review_balance"],2)
        self.assertEqual(r["capacity_review"]["known_remaining_review_credits"],2)
        self.assertEqual(r["capacity_review"]["recorded_open_noncoaching_orders"],3)
        self.assertIsNone(r["capacity_review"]["actual_remaining_service_minutes"])
        self.assertEqual([q["row_number"] for q in r["owner_queue"] if q["action"]=="Reconcile video credit balance"],[2,4])

    def test_workbook_literal_evidence_quarantines_cached_formulas_and_errors(self):
        def column(n):
            name = ""
            while n:
                n, remainder = divmod(n - 1, 26)
                name = chr(65 + remainder) + name
            return name

        with TemporaryDirectory() as directory:
            path = Path(directory) / "synthetic.xlsx"
            book = ET.Element(XML + "workbook")
            sheets = ET.SubElement(book, XML + "sheets")
            ET.SubElement(sheets, XML + "sheet", {"name": "Orders & Fulfillment", REL_ID: "rId1"})
            relations = ET.Element("Relationships")
            ET.SubElement(relations, "Relationship", {"Id": "rId1", "Target": "worksheets/sheet1.xml"})
            worksheet = ET.Element(XML + "worksheet")
            data = ET.SubElement(worksheet, XML + "sheetData")

            def add_row(n, values, unsafe=None):
                row = ET.SubElement(data, XML + "row", {"r": str(n)})
                for i, name in enumerate(FIELDS, 1):
                    if name not in values:
                        continue
                    cell = ET.SubElement(row, XML + "c", {"r": column(i) + str(n), "t": "str"})
                    if unsafe == (name, "formula"):
                        ET.SubElement(cell, XML + "f").text = "1+1"
                    if unsafe == (name, "error"):
                        cell.set("t", "e")
                    ET.SubElement(cell, XML + "v").text = values[name]
                return row

            header = add_row(1, {name: name for name in FIELDS})
            add_row(2, self.row(2)[1])
            add_row(3, self.row(3, **{"Stripe reference": "SYN-pay-2"})[1],
                    ("Gross collected", "formula"))
            add_row(4, self.row(4, **{"Payment fees": "#VALUE!"})[1],
                    ("Payment fees", "error"))
            clean_row = add_row(5, self.row(5)[1])
            # Existing workbook calculation columns are outside the literal input fields.
            cell = ET.SubElement(clean_row, XML + "c", {"r": "AZ5"})
            ET.SubElement(cell, XML + "f").text = "1+1"
            ET.SubElement(cell, XML + "v").text = "2"

            def save_fixture():
                with ZipFile(path, "w") as z:
                    z.writestr("xl/workbook.xml", ET.tostring(book))
                    z.writestr("xl/_rels/workbook.xml.rels", ET.tostring(relations))
                    z.writestr("xl/worksheets/sheet1.xml", ET.tostring(worksheet))

            save_fixture()
            before = path.read_bytes()
            report = summarize(workbook_records(path), self.today)
            self.assertEqual(report["incomplete_rows"], [3, 4])
            self.assertEqual(report["this_month"]["gross_cents"], 3999)
            self.assertEqual({x["row_number"] for x in report["payment_holds"]}, {2, 3, 4})
            self.assertEqual(path.read_bytes(), before)
            # A computed header cannot define an authoritative ledger column.
            ET.SubElement(header[0], XML + "f").text = '"Order ID"'
            save_fixture()
            with self.assertRaisesRegex(ValueError, "ledger header"):
                list(workbook_records(path))
