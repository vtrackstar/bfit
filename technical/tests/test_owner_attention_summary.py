"""Fictional operational summaries only."""
import unittest
from datetime import date
from technical.bfit.operations import owner_attention_summary, summarize


class OwnerAttentionSummaryTests(unittest.TestCase):
    def test_overlap_counts_distinct_rows_not_events(self):
        result = owner_attention_summary(
            [{"row_number": 2, "action": "Review dispute"},
             {"row_number": 3, "action": "Delivery overdue"}],
            [{"row_number": 2}, {"row_number": 4}], [4, 5], None, None, None)
        self.assertEqual(result["distinct_workbook_rows_requiring_attention"], 4)
        self.assertEqual(result["workbook_payment_hold_rows"], 2)
        self.assertEqual(result["malformed_workbook_rows"], 2)
        self.assertEqual(result["fulfillment_actions"],
                         {"Delivery overdue": 1, "Review dispute": 1})
        self.assertIsNone(result["payment_entry_candidates"])
        self.assertIsNone(result["unlinked_questionnaire_responses"])
        self.assertIsNone(result["reminder_review_candidates"])
        self.assertFalse(result["provider_coverage_verified"])
        self.assertFalse(result["automatic_actions_authorized"])

    def test_empty_export_distinct_from_unavailable_but_not_verified_coverage(self):
        result = owner_attention_summary([], [], [],
            {"entry_review": {"entry_candidates": []}},
            {"unlinked_responses": 0}, [])
        self.assertEqual(result["distinct_workbook_rows_requiring_attention"], 0)
        self.assertEqual(result["payment_entry_candidates"], 0)
        self.assertEqual(result["unlinked_questionnaire_responses"], 0)
        self.assertEqual(result["reminder_review_candidates"], 0)
        self.assertTrue(result["payment_export_supplied"])
        self.assertTrue(result["questionnaire_export_supplied"])
        self.assertFalse(result["provider_coverage_verified"])
        self.assertFalse(result["automatic_actions_authorized"])

    def test_existing_report_exposes_summary_without_new_inputs(self):
        report = summarize([], date(2026, 12, 7))
        summary = report["owner_attention_summary"]
        self.assertEqual(summary["distinct_workbook_rows_requiring_attention"], 0)
        self.assertFalse(summary["payment_export_supplied"])
        self.assertFalse(summary["questionnaire_export_supplied"])
        self.assertIsNone(summary["reminder_review_candidates"])
        self.assertEqual(report["owner_queue"], [])
        self.assertEqual(report["payment_holds"], [])


if __name__ == "__main__":
    unittest.main()
