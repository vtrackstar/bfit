import os,unittest
from concurrent.futures import ThreadPoolExecutor
from .store import connect,migrate
from .contracts import Hold
from .app_progress import record_summary,read_summary,recovery_operation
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
    def test_durable_recovery_reservation(self):
        with connect() as db:migrate(db)
        tenant="fixture-recovery-tenant";owner="fixture-recovery-owner"
        identity=dict(tenant=tenant,actor=owner,role="client",verified=True,fresh=True,online=True)
        source=dict(tenant=tenant,owner=owner,revision="fixture-source-a",verified=True,fresh=True,fields={"session-count":2,"planned-session-count":None,"training-minutes":45})
        def req(expected,intent):
            return dict(tenant=tenant,owner=owner,expected=expected,intent=intent,sourceRevision=source["revision"],selected=["session-count"],confirmation=dict(tenant=tenant,owner=owner,expected=expected,sourceRevision=source["revision"],fields={"session-count":2},consent=True,recipient="self-only"))
        def op(action,intent=None,i=identity,o=owner):
            return recovery_operation(tenant,o,i,action,intent,fictional=True)
        def save(expected,intent):
            return record_summary(req(expected,intent),identity,source,fictional=True,require_reservation=True)
        a="fixture-recovery-a";b="fixture-recovery-b";c="fixture-recovery-c"
        self.assertEqual(op("read"),{"status":"recovery-none"})
        with self.assertRaises(Hold):save(0,a)
        self.assertEqual(op("reserve",a),{"status":"recovery-open","intent":a})
        self.assertEqual(op("reserve",a),op("read"))
        with self.assertRaises(Hold):op("reserve",b)
        other=dict(identity,actor="fixture-recovery-other")
        self.assertEqual(op("read",i=other,o=other["actor"]),{"status":"recovery-none"})
        with self.assertRaises(Hold):op("reserve",a,i=other,o=other["actor"])
        with self.assertRaises(Hold):op("abandon",a,i=other,o=other["actor"])
        self.assertEqual(op("verify",a),{"status":"recovery-unconfirmed"})
        self.assertEqual(save(0,a)["status"],"fictional_summary_recorded")
        self.assertEqual(op("abandon",a),{"status":"recovery-verified","revision":1})
        self.assertEqual(op("verify",a),{"status":"recovery-verified","revision":1})
        self.assertEqual(op("read"),{"status":"recovery-none"})
        with self.assertRaises(Hold):save(0,a)
        op("reserve",b)
        self.assertEqual(op("abandon",b),{"status":"recovery-abandoned"})
        with self.assertRaises(Hold):save(1,b)
        with self.assertRaises(Hold):op("reserve",b)
        op("reserve",c)
        def race_save():
            try:return save(1,c)["status"]
            except Hold:return "blocked"
        with ThreadPoolExecutor(max_workers=2) as pool:
            x=pool.submit(race_save);y=pool.submit(op,"abandon",c)
            saved,closed=x.result(),y.result()
        self.assertIn((saved,closed["status"]),[("blocked","recovery-abandoned"),("fictional_summary_recorded","recovery-verified")])
        self.assertEqual(read_summary(tenant,owner,identity,fictional=True)["revision"],2 if saved=="fictional_summary_recorded" else 1)
        self.assertEqual(op("read"),{"status":"recovery-none"})
        with connect() as db:
            self.assertFalse(db.execute("SELECT has_table_privilege('bfit_fixture_reader','bfit_synthetic.app_progress_recovery','SELECT') allowed").fetchone()["allowed"])
            cols=db.execute("SELECT column_name FROM information_schema.columns WHERE table_schema='bfit_synthetic' AND table_name='app_progress_recovery'").fetchall()
            self.assertEqual({r["column_name"] for r in cols},{"tenant","owner_id","intent","state"})
if __name__=="__main__":unittest.main()
