import unittest
from datetime import datetime,timezone,timedelta
from .capacity_forecast import forecast

class ForecastTest(unittest.TestCase):
    def setUp(self):
        self.now=datetime(2026,12,9,18,tzinfo=timezone.utc)
        self.current=dict(verified=True,scope="supabase-project",period="current",observed_at=self.now,usage=300_000_000,limit=500_000_000,project_id="fixture-project",source_id="fixture-meter")
        self.previous=dict(self.current,observed_at=self.now-timedelta(days=10),usage=280_000_000)
    def run_forecast(self,current=None,previous=None,**kw):
        return forecast(self.current if current is None else current,self.previous if previous is None else previous,self.now,**kw)
    def test_growth(self):
        r=self.run_forecast()
        self.assertEqual((r["state"],r["forecastBytes"],r["daysToWarning"],r["daysToAction"],r["daysToLimit"]),("estimate",360_000_000,25,63,100))
        self.assertEqual(r["projectedState"],"warning")
        self.assertFalse(r["autoUpgrade"] or r["autoDelete"] or r["releaseAdmission"])
    def test_flat_and_already_exceeded(self):
        r=self.run_forecast(previous=dict(self.previous,usage=self.current["usage"]))
        self.assertIsNone(r["daysToWarning"])
        r=self.run_forecast(current=dict(self.current,usage=500_000_000))
        self.assertEqual((r["daysToWarning"],r["daysToAction"],r["daysToLimit"]),(0,0,0))
    def test_invalid_measurements(self):
        for change in (dict(verified=False),dict(project_id="other"),dict(source_id="other"),dict(limit=1),dict(usage=True),dict(observed_at=self.now-timedelta(days=2))):
            with self.subTest(change=change):
                self.assertEqual(self.run_forecast(current=dict(self.current,**change))["state"],"unknown")
        for change in (dict(verified=False),dict(usage=310_000_000),dict(observed_at=self.now-timedelta(days=1)),dict(observed_at=self.now-timedelta(days=91)),dict(observed_at=self.now+timedelta(days=1))):
            with self.subTest(change=change):
                self.assertEqual(self.run_forecast(previous=dict(self.previous,**change))["state"],"unknown")
    def test_horizon(self):
        for h in (0,91,True,1.5):
            self.assertEqual(self.run_forecast(horizon_days=h)["state"],"unknown")
if __name__=="__main__":unittest.main()
