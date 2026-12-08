from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
import unittest

from technical.bfit.integration_contract import (
    Event, prepare_notification_store, record_notification_result, reserve_notification, reconcile_notification_receipt,
)


class NotificationClaimTests(unittest.TestCase):
    def test_distinct_provider_events_cannot_both_send_for_the_same_order(self):
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / "sandbox.sqlite"
            with closing(sqlite3.connect(path)) as db:
                prepare_notification_store(db)

            def claim(number):
                with closing(sqlite3.connect(path)) as db:
                    return reserve_notification(
                        db, Event("sandbox", "stripe", f"SYN-{number}", str(number), True),
                        order_id="SYN-order", kind="acknowledgement", paid_verified=True,
                    )

            with ThreadPoolExecutor(2) as workers:
                results = list(workers.map(claim, [1, 2]))
            self.assertCountEqual([r["status"] for r in results], ["reserved", "reconcile_existing_claim"])
            self.assertFalse(claim(1)["send_allowed"])
            with closing(sqlite3.connect(path)) as db:
                winning_event = db.execute("SELECT event_id FROM notification_claims").fetchone()[0]
                self.assertEqual(record_notification_result(
                    db, order_id="SYN-order", kind="acknowledgement", event_id=winning_event
                ), "uncertain")
                with closing(sqlite3.connect(":memory:")) as restored:
                    db.backup(restored)
                    self.assertEqual(restored.execute("SELECT state FROM notification_claims").fetchone()[0],
                                     "uncertain")
            self.assertFalse(claim(2)["send_allowed"])

    def test_live_events_and_matched_responses_are_held(self):
        with closing(sqlite3.connect(":memory:")) as db:
            prepare_notification_store(db)
            for mode, matched in (("live", False), ("sandbox", True), ("sandbox", None)):
                result = reserve_notification(
                    db, Event(mode, "stripe", "SYN-evt", "hash", True),
                    order_id="SYN-order", kind="questionnaire_reminder", paid_verified=True,
                    response_matched=matched,
                )
                self.assertFalse(result["send_allowed"])


    def test_uncertain_notification_reconcile_never_reopens_claim(self):
        with closing(sqlite3.connect(":memory:")) as db:
            prepare_notification_store(db)
            event=Event("sandbox","stripe","SYN-evt","hash",True)
            self.assertTrue(reserve_notification(db,event,order_id="SYN-order",kind="acknowledgement",paid_verified=True)["send_allowed"])
            record_notification_result(db,order_id="SYN-order",kind="acknowledgement",event_id="SYN-evt")
            evidence=dict(environment="sandbox",order_id="SYN-order",kind="acknowledgement",
                event_id="SYN-evt",receipt="SYN-positive",owner_reviewed=True,exact_match=True)
            self.assertEqual(reconcile_notification_receipt(db,**(evidence|{"owner_reviewed":False})),"hold_unverified_receipt")
            self.assertEqual(reconcile_notification_receipt(db,**(evidence|{"environment":"live"})),"hold_unverified_receipt")
            self.assertEqual(reconcile_notification_receipt(db,**(evidence|{"event_id":"other"})),"hold_conflicting_or_missing_claim")
            self.assertEqual(reconcile_notification_receipt(db,**evidence),"sent")
            self.assertEqual(reconcile_notification_receipt(db,**evidence),"already_reconciled")
            self.assertEqual(reserve_notification(db,event,order_id="SYN-order",kind="acknowledgement",paid_verified=True)["status"],"already_sent")

    def test_direct_notification_receipt_cannot_be_reused(self):
        with closing(sqlite3.connect(":memory:")) as db:
            prepare_notification_store(db)
            for n in (1,2):
                reserve_notification(db,Event("sandbox","stripe",f"SYN-{n}",str(n),True),
                    order_id=f"SYN-order-{n}",kind="acknowledgement",paid_verified=True)
            self.assertEqual(record_notification_result(db,order_id="SYN-order-1",kind="acknowledgement",event_id="SYN-1",receipt="SYN-R"),"sent")
            self.assertEqual(record_notification_result(db,order_id="SYN-order-2",kind="acknowledgement",event_id="SYN-2",receipt="SYN-R"),"hold_missing_or_resolved_claim")
