import sqlite3
import unittest
from technical.bfit.integration_contract import (
    prepare_paid_support_store,reserve_paid_support,finish_paid_support,
    reserve_paid_reward,finish_paid_reward,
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
