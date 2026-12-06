"""Fictional normalized payment evidence only; no provider or workbook writes."""
import tempfile
import unittest
from datetime import date
from pathlib import Path
from technical.bfit.operations import summarize, evidence_timestamp


class PaymentEntryReviewTests(unittest.TestCase):
    def test_only_unique_live_paid_positive_timestamped_unlinked_rows_proposed(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "payments.csv"
            path.write_text(
                "payment_ref,service_id,gross_cents,currency,status,livemode,paid_at\n"
                "fictional_paid,S13,3999,usd,paid,true,2026-12-06T02:00:00Z\n"
                "fictional_test,S13,3999,usd,paid,false,2026-12-06T02:00:00Z\n"
                "fictional_pending,S13,3999,usd,pending,true,2026-12-06T02:00:00Z\n"
                "fictional_duplicate,S13,3999,usd,paid,true,2026-12-06T02:00:00Z\n"
                "fictional_duplicate,S14,3999,usd,paid,true,2026-12-06T02:00:00Z\n"
                "fictional_missing_time,S13,3999,usd,paid,true,\n"
                "fictional_zero,S13,0,usd,paid,true,2026-12-06T02:00:00Z\n"
                "fictional_future,S13,3999,usd,paid,true,2026-12-07T12:00:00Z\n"
                "fictional_other_currency,S13,3999,eur,paid,true,2026-12-06T02:00:00Z\n"
                "fictional_recorded,S13,3999,usd,paid,true,2026-12-06T02:00:00Z\n",
                encoding="utf8")
            existing = [(2, {"Stripe reference": "fictional_recorded"}, date(1899, 12, 30))]
            report = summarize(existing, date(2026, 12, 6), payments=path)
            review = report["provider_payment_evidence"]["entry_review"]
            self.assertFalse(review["writes_enabled"])
            self.assertTrue(review["requires_private_owner_review"])
            self.assertEqual(len(review["entry_candidates"]), 1)
            fields = review["entry_candidates"][0]["proposed_workbook_fields"]
            self.assertEqual(fields, {"Stripe reference": "fictional_paid",
                                      "Service ID": "S13", "Payment date": "2026-12-05",
                                      "Gross collected": "39.99"})
            self.assertEqual(len(review["held_references"]), 7)
            self.assertNotIn("fictional_recorded", str(review))
            self.assertNotIn("Buyer ID", fields)
            self.assertNotIn("Payment verification", fields)
            self.assertEqual(report["this_month"]["gross_cents"], 0)

    def test_future_same_day_rejected_when_exact_report_time_known(self):
        with tempfile.TemporaryDirectory() as directory:
            payments = Path(directory) / "payments.csv"
            responses = Path(directory) / "responses.csv"
            payments.write_text("payment_ref,service_id,gross_cents,currency,status,livemode,paid_at\n"
                                "fictional_later,S13,3999,usd,paid,true,2026-12-06T22:00:00Z\n",
                                encoding="utf8")
            responses.write_text("response_id,order_id,buyer_id,service_id\n", encoding="utf8")
            review = summarize([], date(2026, 12, 6), payments=payments, questionnaires=responses,
                               reminders_at=evidence_timestamp("2026-12-06T09:00:00-05:00")
                               )["provider_payment_evidence"]["entry_review"]
            self.assertEqual(review["entry_candidates"], [])
            self.assertEqual(review["held_references"][0]["reason"], "Payment timestamp after report")

    def test_empty_export_produces_no_entries_or_holds(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "payments.csv"
            path.write_text("payment_ref,service_id,gross_cents,currency,status,livemode\n", encoding="utf8")
            review = summarize([], date(2026, 12, 6), payments=path)["provider_payment_evidence"]["entry_review"]
            self.assertEqual(review["entry_candidates"], [])
            self.assertEqual(review["held_references"], [])


if __name__ == "__main__":
    unittest.main()
