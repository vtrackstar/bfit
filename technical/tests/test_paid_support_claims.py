import sqlite3
import unittest
from technical.bfit.integration_contract import (
    prepare_paid_support_store,reserve_paid_support,finish_paid_support,
    reserve_paid_reward,finish_paid_reward,reconcile_paid_support_receipt,reconcile_paid_reward_receipt,
)


class PaidSupportClaimsTests(unittest.TestCase):
    def setUp(self):
        self.db=sqlite3.connect(":memory:")
        prepare_paid_support_store(self.db)
        self.addCleanup(self.db.close)
        self.event=dict(environment="sandbox",order_id="SYN-1",sequence_instance_id="A",
                        kind="weekly",week_index=1,duration_weeks=4,snapshot_ready=True)
        self.reward=dict(environment="sandbox",buyer_id="SYN-B",campaign_id="C",
                         order_id="SYN-1",completion_reviewed=True,owner_approved=True,
                         paid_verified=True,coaching_accepted=True,terms_verified=True,
                         prior_reward_clear=True)

    def test_support_duplicate_and_uncertain(self):
        first=reserve_paid_support(self.db,**self.event)
        self.assertTrue(first["sandbox_reserved"])
        self.assertFalse(first["send_allowed"])
        key=("SYN-1","A","weekly",1)
        self.assertEqual(finish_paid_support(self.db,key=key),"uncertain")
        self.assertEqual(reserve_paid_support(self.db,**self.event)["status"],"reconcile_existing_claim")
        self.assertEqual(finish_paid_support(self.db,key=key,receipt="SYN-R"),"hold_missing_or_resolved_claim")

    def test_support_verified_and_sent(self):
        self.assertEqual(reserve_paid_support(self.db,**(self.event|{"environment":"live"}))["status"],"hold_unverified_event")
        self.assertEqual(reserve_paid_support(self.db,**(self.event|{"snapshot_ready":False}))["status"],"hold_unverified_event")
        self.assertTrue(reserve_paid_support(self.db,**self.event)["sandbox_reserved"])
        self.assertEqual(finish_paid_support(self.db,key=("SYN-1","A","weekly",1),receipt="SYN-R"),"sent")
        self.assertEqual(reserve_paid_support(self.db,**self.event)["status"],"already_sent")

    def test_reward_every_gate_and_one_per_buyer(self):
        for field in ("completion_reviewed","owner_approved","paid_verified","coaching_accepted","terms_verified","prior_reward_clear"):
            self.assertEqual(reserve_paid_reward(self.db,**(self.reward|{field:False}))["status"],"hold_unverified_reward")
        self.assertEqual(reserve_paid_reward(self.db,**(self.reward|{"environment":"live"}))["status"],"hold_unverified_reward")
        first=reserve_paid_reward(self.db,**self.reward)
        self.assertTrue(first["sandbox_reserved"])
        self.assertFalse(first["coupon_authorized"])
        self.assertEqual(finish_paid_reward(self.db,buyer_id="SYN-B",campaign_id="C",receipt="SYN-R"),"issued")
        self.assertEqual(reserve_paid_reward(self.db,**(self.reward|{"order_id":"SYN-2"}))["status"],"already_issued")

    def test_uncertain_reward_no_reissue(self):
        reserve_paid_reward(self.db,**self.reward)
        self.assertEqual(finish_paid_reward(self.db,buyer_id="SYN-B",campaign_id="C"),"uncertain")
        self.assertEqual(reserve_paid_reward(self.db,**(self.reward|{"order_id":"SYN-2"}))["status"],"reconcile_existing_claim")


    def test_prior_sequence_held_even_if_week_is_different(self):
        self.assertTrue(reserve_paid_support(self.db,**self.event)["sandbox_reserved"])
        for changes in ({"sequence_instance_id":"B"}, {"sequence_instance_id":"B","kind":"welcome","week_index":0}):
            result=reserve_paid_support(self.db,**(self.event|changes))
            self.assertEqual(result["status"],"hold_prior_sequence")
            self.assertFalse(result["send_allowed"])
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM paid_support_claims").fetchone()[0],1)

    def test_uncertain_support_only_positive_exact_receipt_can_reconcile(self):
        reserve_paid_support(self.db,**self.event)
        key=("SYN-1","A","weekly",1)
        finish_paid_support(self.db,key=key)
        evidence=dict(environment="sandbox",key=key,receipt="SYN-receipt",owner_reviewed=True,exact_match=True)
        for changes in ({"environment":"live"},{"owner_reviewed":False},{"exact_match":False},{"receipt":""}):
            self.assertEqual(reconcile_paid_support_receipt(self.db,**(evidence|changes)),"hold_unverified_receipt")
        self.assertEqual(reconcile_paid_support_receipt(self.db,**evidence),"sent")
        self.assertEqual(reconcile_paid_support_receipt(self.db,**evidence),"already_reconciled")
        self.assertEqual(reserve_paid_support(self.db,**self.event)["status"],"already_sent")
        self.assertTrue(reserve_paid_support(self.db,**(self.event|{"week_index":2}))["sandbox_reserved"])
        self.assertEqual(reconcile_paid_support_receipt(self.db,**(evidence|{"key":("SYN-1","A","weekly",2)})),"hold_conflicting_or_missing_claim")
        self.assertEqual(self.db.execute("SELECT state FROM paid_support_claims WHERE week_index=2").fetchone()[0],"reserved")

    def test_parallel_new_sequences_only_one_can_reserve(self):
        from concurrent.futures import ThreadPoolExecutor
        from tempfile import TemporaryDirectory
        from pathlib import Path
        from contextlib import closing
        with TemporaryDirectory() as tmp:
            path=Path(tmp)/"claims.sqlite"
            with closing(sqlite3.connect(path)) as db:
                prepare_paid_support_store(db)
            def claim(seq):
                with closing(sqlite3.connect(path)) as db:
                    return reserve_paid_support(db,**(self.event|{"sequence_instance_id":seq}))
            with ThreadPoolExecutor(2) as pool:
                outcomes=list(pool.map(claim,["A","B"]))
            self.assertCountEqual([r["status"] for r in outcomes],["reserved","hold_prior_sequence"])
            self.assertTrue(all(not r["send_allowed"] for r in outcomes))

    def test_direct_result_cannot_reuse_receipt_for_another_claim(self):
        for w in (1,2):
            reserve_paid_support(self.db,**(self.event|{"week_index":w}))
        self.assertEqual(finish_paid_support(self.db,key=("SYN-1","A","weekly",1),receipt="SYN-one"),"sent")
        self.assertEqual(finish_paid_support(self.db,key=("SYN-1","A","weekly",2),receipt="SYN-one"),"hold_missing_or_resolved_claim")
        self.assertEqual(self.db.execute("SELECT state FROM paid_support_claims WHERE week_index=2").fetchone()[0],"reserved")
        reserve_paid_reward(self.db,**self.reward)
        reserve_paid_reward(self.db,**(self.reward|{"buyer_id":"SYN-B2"}))
        self.assertEqual(finish_paid_reward(self.db,buyer_id="SYN-B",campaign_id="C",receipt="SYN-reward"),"issued")
        self.assertEqual(finish_paid_reward(self.db,buyer_id="SYN-B2",campaign_id="C",receipt="SYN-reward"),"hold_missing_or_resolved_claim")

    def test_reward_prior_campaign_and_positive_receipt_reconciliation(self):
        reserve_paid_reward(self.db,**self.reward)
        self.assertEqual(reserve_paid_reward(self.db,**(self.reward|{"campaign_id":"D"}))["status"],"hold_prior_campaign")
        finish_paid_reward(self.db,buyer_id="SYN-B",campaign_id="C")
        e=dict(environment="sandbox",buyer_id="SYN-B",campaign_id="C",order_id="SYN-1",
               receipt="SYN-positive",owner_reviewed=True,exact_match=True)
        self.assertEqual(reconcile_paid_reward_receipt(self.db,**(e|{"order_id":"SYN-2"})),"hold_conflicting_or_missing_claim")
        for patch in ({"environment":"live"},{"owner_reviewed":False},{"exact_match":False}):
            self.assertEqual(reconcile_paid_reward_receipt(self.db,**(e|patch)),"hold_unverified_receipt")
        self.assertEqual(reconcile_paid_reward_receipt(self.db,**e),"issued")
        self.assertEqual(reconcile_paid_reward_receipt(self.db,**e),"already_reconciled")
        self.assertEqual(reserve_paid_reward(self.db,**self.reward)["status"],"already_issued")
        reserve_paid_reward(self.db,**(self.reward|{"buyer_id":"SYN-B2"}))
        self.assertEqual(reconcile_paid_reward_receipt(self.db,**(e|{"buyer_id":"SYN-B2"})),"hold_conflicting_or_missing_claim")
