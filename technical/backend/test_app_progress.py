import os,unittest
from concurrent.futures import ThreadPoolExecutor
from .store import connect,migrate
from .contracts import Hold
from .app_progress import record_summary,read_summary
@unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN"),"dedicated local PostgreSQL required")
class ProgressSummaryTests(unittest.TestCase):
    def test_opt_in_revision_and_scope(self):
        with connect() as db:migrate(db)
        tenant="fixture-progress-tenant";owner="fixture-progress-owner"
        identity=dict(tenant=tenant,actor=owner,role="client",verified=True,fresh=True,online=True,service="ended")
        source=dict(tenant=tenant,owner=owner,revision="fixture-source-a",verified=True,fresh=True,fields={"session-count":2,"planned-session-count":None,"training-minutes":45})
        def req(expected,intent,fields=None):
            selected=["session-count","planned-session-count"]
            confirmation=dict(tenant=tenant,owner=owner,sourceRevision=source["revision"],expected=expected,fields={k:source["fields"][k] for k in selected} if fields is None else fields,consent=True,recipient="self-only")
            return dict(tenant=tenant,owner=owner,expected=expected,intent=intent,sourceRevision=source["revision"],selected=selected,confirmation=confirmation)
        def save(r,i=identity,s=source):return record_summary(r,i,s,fictional=True)
        def count():
            with connect() as db:return db.execute("SELECT count(*) AS n FROM bfit_synthetic.app_progress_summary WHERE tenant=%s",(tenant,)).fetchone()["n"]
        a=req(0,"fixture-intent-a")
        self.assertEqual(read_summary(tenant,owner,identity,fictional=True)["status"],"no_summary")
        with self.assertRaises(Hold):record_summary(a,identity,source)
        for i in (dict(identity,role="coach"),dict(identity,actor="fixture-other"),dict(identity,fresh=False),dict(identity,online=False)):
            with self.assertRaises(Hold):save(a,i)
        for s in (dict(source,verified=False),dict(source,fresh=False),dict(source,revision="fixture-other")):
            with self.assertRaises(Hold):save(a,identity,s)
        with self.assertRaises(Hold):save(req(0,"fixture-intent-a",{"session-count":2,"planned-session-count":0}))
        with self.assertRaises(Hold):save(dict(a,confirmation=dict(a["confirmation"],recipient="fixture-coach")))
        self.assertEqual(count(),0)
        with ThreadPoolExecutor(max_workers=2) as pool:results=list(pool.map(lambda _:save(a),range(2)))
        self.assertEqual(sorted(x["status"] for x in results),["fictional_summary_recorded","replay_noop"])
        self.assertEqual(count(),1)
        read=read_summary(tenant,owner,identity,fictional=True)
        self.assertEqual(read["fields"],{"session-count":2,"planned-session-count":None})
        self.assertFalse(read["trainingAuthorized"]);self.assertFalse(read["sharedWithCoach"])
        with self.assertRaises(Hold):read_summary(tenant,owner,dict(identity,role="coach"),fictional=True)
        with self.assertRaises(Hold):save(req(0,"fixture-new-stale"))
        # Two devices working from same revision: exactly one can advance; no implicit merge or overwrite.
        def compete(intent):
            try:return save(req(1,intent))["status"]
            except Hold:return "conflict"
        with ThreadPoolExecutor(max_workers=2) as pool:out=list(pool.map(compete,["fixture-device-a","fixture-device-b"]))
        self.assertEqual(sorted(out),["conflict","fictional_summary_recorded"])
        self.assertEqual(count(),2)
        self.assertEqual(save(a)["status"],"replay_noop")
        self.assertEqual(read_summary(tenant,owner,identity,fictional=True)["revision"],2)
        with connect() as db:
            self.assertFalse(db.execute("SELECT has_table_privilege('bfit_fixture_reader','bfit_synthetic.app_progress_summary','SELECT') allowed").fetchone()["allowed"])
            rows=db.execute("SELECT payload FROM bfit_synthetic.app_progress_summary WHERE tenant=%s",(tenant,)).fetchall()
            self.assertTrue(all("training-minutes" not in row["payload"] for row in rows))
if __name__=="__main__":unittest.main()
