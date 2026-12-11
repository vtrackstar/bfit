"""Execute pinned upstream pure policy with exact functions; never load DB or HTTP app."""
import ast, hashlib, pathlib, sys, unittest
from copy import deepcopy
from nutrition_lifecycle_review import review_nutrition_lifecycle, BASE_SYSTEMS, SURFACES, NUTRITION_CLASSES, OWN_EXPORT_CANDIDATES, BASE_CLASSES

ROOT=pathlib.Path(".qa-upstream/technical/backend")
def pinned(name,sha):
    raw=(ROOT/name).read_bytes()
    assert hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\0"+raw).hexdigest()==sha
    return ast.parse(raw,filename=name)
def execute(tree,namespace):
    exec(compile(ast.fix_missing_locations(tree),"<pinned policy>","exec"),namespace)
def policy():
    http=pinned("private_http.py","a264c0bae04c4f6e3269b784252a87d648137750")
    # Only exact original pure ID regex, ident and exact helpers; no server imports.
    nodes=[n for n in http.body if isinstance(n,ast.Import) and any(a.name=="re" for a in n.names) or isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=="ID" for t in n.targets) or isinstance(n,ast.FunctionDef) and n.name in {"ident","exact"}]
    assert len(nodes)==4
    ns={};execute(ast.Module(body=nodes,type_ignores=[]),ns)
    privacy=pinned("privacy_review.py","0a4d1fdf874019d6a5272a866d6dc14da49a35bf")
    privacy.body=[n for n in privacy.body if not (isinstance(n,ast.ImportFrom) and n.module=="private_http")]
    execute(privacy,ns)
    deletion=pinned("account_deletion_review.py","85e8fa2b093cf981a6d369678aec09247742a9c5")
    systems=[n for n in deletion.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=="SYSTEMS" for t in n.targets)]
    assert len(systems)==1
    execute(ast.Module(body=systems,type_ignores=[]),ns)
    assert ns["SYSTEMS"]==BASE_SYSTEMS and ns["CLASSES"]==BASE_CLASSES
    return ns
class Lifecycle(unittest.TestCase):
    def setUp(self):
        self.ns=policy()
        self.owner="fixture-owner";self.tenant="fixture-tenant"
        self.ctx=dict(owner=self.owner,tenant=self.tenant,actor="fixture-operator",role="operator",verified=True,fresh=True,fictional=True,deletionPending=True,accountFenced=False,controlRevision=2,inventoryRevision=3)
        self.coverage={k:"verified-empty" for k in BASE_SYSTEMS}
        self.extra={k:"verified-empty" for k in SURFACES}
        self.inventory=[]
        self.records=[]
        self.args=dict(context=self.ctx,coverage=self.coverage,inventory=self.inventory,nutrition_coverage=self.extra,nutrition_inventory=self.records,as_of="2026-12-11",privacy_review=self.ns["privacy_review"])
    def record(self,kind="nutrition-records",surface="nutrition-local",**patch):
        self.extra[surface]="verified-reviewed"
        row=dict(id="fixture-record-"+str(len(self.records)+1),owner=self.owner,tenant=self.tenant,**{"class":kind},ended="2026-01-01",hold="none",needed="no",verified=True,version="fixture-v1",recipientScope="owner",surface=surface)
        row.update(patch);self.records.append(row);return row
    def extend(self):
        # Test-only extension of actual pinned class policy, not production patch or authority.
        self.ns["CLASSES"]=self.ns["CLASSES"]|NUTRITION_CLASSES
        self.ns["OWN_EXPORT"]=self.ns["OWN_EXPORT"]|OWN_EXPORT_CANDIDATES
    def review(self,**patch):return review_nutrition_lifecycle(**(self.args|patch))
    def test_original_rejects_new_class(self):
        self.record()
        self.assertEqual(self.review()["status"],"review-required")
    def test_explicit_coverage(self):
        self.extend();self.record();self.record("nutrition-preferences")
        self.record("nutrition-records","nutrition-sync")
        self.record("nutrition-backup","nutrition-backup")
        self.record("nutrition-sharing","nutrition-coach-sharing",recipientScope="restricted")
        self.record("nutrition-reminders","nutrition-reminders",recipientScope="restricted")
        r=self.review();self.assertEqual(r["status"],"metadata-ready-for-shared-review")
        self.assertEqual(r["totalRecords"],6);self.assertEqual(r["nutritionCounts"]["nutrition-local"],2)
        self.assertTrue(r["requiresSharedAdmission"])
        self.assertFalse(any(r[k] for k in ("execute","deleted","exported","accessFenced","releaseAdmission")))
        self.assertNotIn("fixture-owner",str(r))
        self.ctx["inventoryRevision"]+=1;self.assertNotEqual(self.review()["evidenceDigest"],r["evidenceDigest"])
    def test_unresolved_or_hold(self):
        self.extend();r=self.record(hold="legal")
        self.assertEqual(self.review()["status"],"review-blocked")
        r["hold"]="none";self.extra["nutrition-backup"]="unresolved"
        self.assertEqual(self.review()["status"],"review-blocked")
        self.extra["nutrition-backup"]="verified-empty";self.coverage["provider-auth"]="unresolved"
        self.assertEqual(self.review()["status"],"review-blocked")
    def test_missing_contradictory_and_wrong_owner(self):
        self.extend();r=self.record()
        self.assertEqual(self.review(nutrition_coverage={})["status"],"review-required")
        self.extra["nutrition-local"]="verified-empty";self.assertEqual(self.review()["status"],"review-required")
        self.extra["nutrition-local"]="verified-reviewed";self.extra["nutrition-sync"]="verified-reviewed"
        self.assertEqual(self.review()["status"],"review-required")
        self.extra["nutrition-sync"]="verified-empty";r["owner"]="fixture-other"
        self.assertEqual(self.review()["status"],"review-required")
        r["owner"]=self.owner;r["class"]="nutrition-backup";self.assertEqual(self.review()["status"],"review-required")
    def test_stale_identity_and_duplicates(self):
        self.extend();r=self.record()
        for change in (dict(fresh=False),dict(verified=False),dict(accountFenced=True),dict(deletionPending=False),dict(fictional=False),dict(role="client"),dict(controlRevision=True)):
            self.assertEqual(self.review(context=self.ctx|change)["status"],"review-required")
        self.records.append(deepcopy(r));self.assertEqual(self.review()["status"],"review-required")
    def test_existing_retention_and_owner_export_policy(self):
        self.extend();r=self.record();b=self.record("nutrition-backup","nutrition-backup")
        records=[{k:v for k,v in row.items() if k!="surface"} for row in self.records]
        records.append(dict(records[0],id="fixture-training",**{"class":"training"}))
        identity=dict(actor=self.owner,tenant=self.tenant,role="client",verified=True,fresh=True)
        request=dict(owner=self.owner,tenant=self.tenant,action="export",confirmed=True)
        plan=self.ns["privacy_review"](request,identity,records,"2026-12-11")
        self.assertEqual([i["disposition"] for i in plan["items"]],["prepare-owner-review","manual-access-review","prepare-owner-review"])
        self.assertEqual([i["reviewOn"] for i in plan["items"]],[None,None,"2026-04-01"])
        request["action"]="retention-review";identity.update(role="coach",actor="fixture-coach",assignedClients=[self.owner])
        plan=self.ns["privacy_review"](request,identity,records,"2026-12-11")
        self.assertEqual([i["disposition"] for i in plan["items"]],["review-policy","review-policy","review-retention"])
    def test_fabricated_plan_refused(self):
        self.extend();self.record()
        self.assertEqual(self.review(privacy_review=lambda *a:dict(status="fictional-review-plan",execute=False,releaseAdmission=False,items=[]))["status"],"review-required")
    def test_preservation_mismatch_refused(self):
        self.extend();self.record(hold="dispute")
        def bad(*args):
            result=self.ns["privacy_review"](*args)
            result["items"][0]["disposition"]="review-deletion"
            return result
        self.assertEqual(self.review(privacy_review=bad)["status"],"review-required")
if __name__=="__main__":unittest.main()
