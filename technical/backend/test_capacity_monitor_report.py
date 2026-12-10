import unittest
from datetime import datetime,timezone,timedelta
from .capacity_policy import METRICS
from .capacity_monitor_report import report

class CapacityMonitorTest(unittest.TestCase):
    def setUp(self):
        self.now=datetime(2026,12,9,18,tzinfo=timezone.utc)
        self.samples={name:dict(verified=True,scope=spec["scope"],period=spec["period"],observed_at=self.now,limit=spec["limit"] or 100,usage=0,current_cycle_confirmed=True) for name,spec in METRICS.items()}
        self.samples["database_bytes"].update(usage=300_000_000,project_id="fixture-project",source_id="fixture-meter")
        self.previous=dict(self.samples["database_bytes"],observed_at=self.now-timedelta(days=10))
    def check_safety(self,r):
        for key in ("autoUpgrade","autoDelete","autoThrottle","releaseAdmission","productionCapacityCertified"):
            self.assertIs(r[key],False)
    def test_healthy_verified(self):
        r=report(self.samples,self.previous,self.now)
        self.assertEqual(r["status"],"normal")
        self.assertTrue(r["allCurrentMeasurementsVerified"])
        self.assertFalse(r["reviewRequired"])
        self.check_safety(r)
    def test_missing(self):
        r=report({},None,self.now)
        self.assertEqual(r["status"],"unknown")
        self.assertCountEqual(r["unknownMetrics"],METRICS)
        self.assertTrue(r["reviewRequired"])
        self.check_safety(r)
    def test_forecast_warning(self):
        r=report(self.samples,dict(self.previous,usage=280_000_000),self.now)
        self.assertEqual(r["status"],"normal")
        self.assertEqual(r["forecastAlert"],"warning")
        self.assertTrue(r["reviewRequired"])
        self.check_safety(r)
    def test_missing_history(self):
        r=report(self.samples,None,self.now)
        self.assertTrue(r["reviewRequired"])
        self.assertEqual(r["storageForecast"]["state"],"unknown")
        self.check_safety(r)
    def test_limit_with_unknown(self):
        s=dict(self.samples)
        s["worker_requests"]=dict(s["worker_requests"],usage=100_000)
        del s["database_connections"]
        r=report(s,self.previous,self.now)
        self.assertEqual(r["status"],"limit")
        self.assertEqual(r["unknownMetrics"],["database_connections"])
        self.assertFalse(r["allCurrentMeasurementsVerified"])
        self.assertTrue(r["reviewRequired"])
        self.check_safety(r)
    def test_stale_and_malformed(self):
        for samples in (None,[],{"database_bytes":dict(self.samples["database_bytes"],observed_at=self.now-timedelta(days=2))}):
            r=report(samples,self.previous,self.now)
            self.assertEqual(r["status"],"unknown")
            self.assertTrue(r["reviewRequired"])
            self.check_safety(r)
if __name__=="__main__":unittest.main()
