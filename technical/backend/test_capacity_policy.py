import unittest
from datetime import datetime,timezone,timedelta
from .capacity_policy import assess,METRICS
class CapacityPolicyTest(unittest.TestCase):
    def test_boundaries_and_no_auto_spend(self):
        now=datetime(2026,12,9,18,tzinfo=timezone.utc)
        for name,spec in METRICS.items():
            limit=spec["limit"] or 100
            sample=dict(verified=True,scope=spec["scope"],period=spec["period"],observed_at=now,limit=limit,current_cycle_confirmed=True)
            for usage,state in ((0,"normal"),(limit*70//100-1,"normal"),(limit*70//100,"warning"),(limit*85//100-1,"warning"),(limit*85//100,"action"),(limit-1,"action"),(limit,"limit"),(limit+1,"limit")):
                r=assess(name,dict(sample,usage=usage),now);self.assertEqual(r["state"],state);self.assertFalse(r["autoUpgrade"])
            for overrides in (dict(verified=False),dict(scope="other"),dict(period="other"),dict(observed_at=now-timedelta(days=2)),dict(observed_at=now+timedelta(seconds=1)),dict(usage=True),dict(usage=-1),dict(limit=0)):
                self.assertEqual(assess(name,dict(sample,usage=0,**overrides) if "usage" not in overrides else dict(sample,**overrides),now)["state"],"unknown")
            if spec["period"]=="billing-cycle":
                self.assertEqual(assess(name,dict(sample,usage=0,current_cycle_confirmed=False),now)["state"],"unknown")
        self.assertEqual(assess("worker_requests",dict(verified=True,scope="cloudflare-account",period="utc-day",observed_at=datetime(2026,12,8,23,59,tzinfo=timezone.utc),limit=100000,usage=0),datetime(2026,12,9,0,1,tzinfo=timezone.utc))["state"],"unknown")
if __name__=="__main__":unittest.main()
