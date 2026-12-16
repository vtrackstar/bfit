import unittest
from .privacy_review import privacy_review,project_share
class PrivacyReviewTests(unittest.TestCase):
    def setUp(self):
        self.r=dict(owner="fixture-owner",tenant="fixture-tenant",action="retention-review",confirmed=True)
        self.coach=dict(actor="fixture-coach",tenant=self.r["tenant"],role="coach",verified=True,fresh=True,assignedClients=[self.r["owner"]])
        self.client=dict(actor=self.r["owner"],tenant=self.r["tenant"],role="client",verified=True,fresh=True,service="ended")
        self.base=dict(id="fixture-training",owner=self.r["owner"],tenant=self.r["tenant"],**{"class":"training"},ended="2026-09-08",hold="none",needed="no",verified=True,version="fixture-r1",recipientScope="owner")
    def review(self,records=None,day="2026-12-07",action="retention-review",identity=None):
        return privacy_review(dict(self.r,action=action),identity or self.coach,[self.base] if records is None else records,day)
    def test_review_not_delete(self):
        self.assertEqual(self.review(day="2026-12-06")["items"][0]["disposition"],"not-yet-due")
        q=self.review();self.assertEqual(q["items"][0]["reviewOn"],"2026-12-07");self.assertEqual(q["items"][0]["disposition"],"review-retention")
        self.assertFalse(q["deleted"]);self.assertFalse(q["execute"])
        for kind in ("footage","financial","backup","consent","delivery","feedback"):
            q=self.review([dict(self.base,**{"class":kind})])
            self.assertIsNone(q["items"][0]["reviewOn"]);self.assertEqual(q["items"][0]["disposition"],"review-policy")
    def test_holds_and_unknown(self):
        for patch in (dict(hold="dispute"),dict(hold="legal"),dict(hold="unknown"),dict(needed="yes"),dict(needed="unknown"),dict(recipientScope="unknown")):
            q=self.review([self.base|patch],action="deletion",identity=self.client)
            self.assertEqual(q["items"][0]["disposition"],"preserve-review")
        self.assertEqual(self.review(action="deletion",identity=self.client)["items"][0]["disposition"],"review-deletion")
    def test_owner_access_independent_of_service(self):
        q=self.review(action="export",identity=self.client)
        self.assertEqual(q["items"][0]["disposition"],"prepare-owner-review");self.assertFalse(q["exported"])
        q=self.review([dict(self.base,**{"class":"financial"})],action="access",identity=self.client)
        self.assertEqual(q["items"][0]["disposition"],"manual-access-review")
        self.assertEqual(self.review(action="correction",identity=self.client)["items"][0]["disposition"],"review-correction")
        self.assertEqual(self.review(action="export")["status"],"review")
        self.assertEqual(self.review(identity=dict(self.coach,assignedClients=[]))["status"],"review")
    def test_inventory_conflicts(self):
        for patch in (dict(owner="fixture-other"),dict(tenant="fixture-other"),dict(verified=False),dict(ended="2026-02-30"),dict(raw="not-approved")):
            self.assertEqual(self.review([self.base|patch])["status"],"review")
        self.assertEqual(self.review([self.base,self.base])["status"],"review")
    def test_share_minimization(self):
        source=dict(owner=self.r["owner"],tenant=self.r["tenant"],revision="fixture-r1",recipient=self.coach["actor"],fields={"session-count":2,"planned-session-count":None,"training-minutes":45})
        preview=dict(owner=source["owner"],tenant=source["tenant"],revision=source["revision"],recipient=source["recipient"],fields={"session-count":2,"planned-session-count":None},consent=True)
        keys=list(preview["fields"]);q=project_share(source,keys,preview)
        self.assertEqual(q["payload"],preview);self.assertNotIn("training-minutes",q["payload"]["fields"]);self.assertFalse(q["sent"])
        for patch in (dict(consent=False),dict(recipient="fixture-other"),dict(revision="fixture-r2"),dict(fields={"session-count":2,"planned-session-count":0}),dict(fields={"session-count":2,"planned-session-count":None,"training-minutes":45})):
            self.assertEqual(project_share(source,keys,preview|patch)["status"],"review")
        self.assertEqual(project_share(source,keys+keys,preview)["status"],"review")
if __name__=="__main__":unittest.main()
