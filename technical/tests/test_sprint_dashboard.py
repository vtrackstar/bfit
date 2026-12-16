import unittest
from technical.bfit.sprint_dashboard import build, render

class SprintDashboardTests(unittest.TestCase):
    def test_synthetic_dashboard_builds_and_is_labeled(self):
        report=build()
        self.assertEqual(len(report["analysis"]["athletes"]),3)
        self.assertEqual(set(report["analysis"]["teams"]),{"Varsity","JV"})
        self.assertIn("Synthetic demonstration only",report["notice"])
    def test_render_has_filters_and_no_external_assets(self):
        page=render(build())
        self.assertIn('id="athlete-filter"',page)
        self.assertIn('id="group-filter"',page)
        self.assertIn('id="date-filter"',page)
        self.assertIn("readiness, fatigue, injury risk",page)
        self.assertNotIn("https://",page)
        self.assertIn("Source row",page)

if __name__=="__main__": unittest.main()
