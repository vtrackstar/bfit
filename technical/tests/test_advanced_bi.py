import unittest
from dataclasses import replace
from technical.bfit.advanced_bi import MonthlyDemand,ChannelOption,seasonal_review,marketing_mix,demo
from technical.bfit.training_data import MEASURES
from technical.bfit.universal_builder import MODALITIES
class AdvancedBITests(unittest.TestCase):
    def test_measure_inventory(self):
        self.assertEqual(len(MEASURES),21)
        self.assertEqual(set().union(*MODALITIES.values()),set(MEASURES))
    def test_seasonal_baseline(self):
        self.assertEqual(seasonal_review([])["status"],"hold_insufficient_annual_history")
        r=demo()["seasonal"]
        self.assertEqual(r["status"],"fictional_seasonal_scenario")
        self.assertEqual(r["forecast"]["month"],"2026-01")
        self.assertEqual(r["mae"],0)
        flat=[MonthlyDemand(f"{2023+i//12}-{i%12+1:02d}",20) for i in range(36)]
        self.assertEqual(seasonal_review(flat)["status"],"hold_no_validated_seasonal_advantage")
        flat[-1]=replace(flat[-1],shock=True)
        self.assertEqual(seasonal_review(flat)["status"],"hold_shock_or_incomparable_history")
    def test_marketing_constraints(self):
        a=ChannelOption("SYN-a",60,0,2,1500,5,True)
        b=ChannelOption("SYN-b",30,500,1,1500,5,True)
        kw=dict(minutes_budget=120,cash_budget_cents=1000,fulfillment_slots=4,fictional=True)
        r=marketing_mix([a,b],**kw)
        self.assertEqual(r["selection"],{"SYN-a":2,"SYN-b":0})
        self.assertEqual(r["incremental_contribution_cents"],6000)
        self.assertFalse(r["auto_spend"])
        self.assertEqual(marketing_mix([replace(a,incremental_evidence_verified=False)],**kw)["status"],"hold_unverified_incremental_evidence")
if __name__=="__main__":unittest.main()
