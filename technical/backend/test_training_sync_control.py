import os,unittest
from .store import connect,migrate
from .contracts import Hold
from .training_sync_control import control,export_latest
from .training_sync_receipt import operate
from .training_sync_snapshot import commit_reviewed
@unittest.skipUnless(os.environ.get("BFIT_SYNTHETIC_DSN"),"isolated PostgreSQL required")
class TrainingSyncControlTests(unittest.TestCase):
    def test_controls_and_recovery(self):
        with connect() as db:migrate(db)
        tenant="fixture-control-tenant";owner="fixture-control-owner";identity=dict(tenant=tenant,actor=owner,role="client",verified=True,fresh=True,online=True)
        other="fixture-control-other";foreign=dict(identity,actor=other)
        def ctl(op):return control(tenant,owner,identity,op,fictional=True)
        def binding(intent):return dict(subject=owner,intent=intent,baseDigest="a"*64,localDigest="b"*64,remoteDigest="c"*64)
        def op(intent,action):return operate(tenant,owner,identity,binding(intent),action,fictional=True)
        a="fixture-control-a";b="fixture-control-b";rows=[["bfit-first-pushup-v1",'{"history":[1]}']]
        def review(binding,prior,candidate):return dict(binding=binding,verified=True,observedHistoryPreserved=True)
        op(a,"reserve")
        commit_reviewed(tenant,owner,identity,intent=a,expected=0,rows=rows,review=review,fictional=True)
        op(b,"reserve")
        self.assertEqual(ctl("read")["pending"]["intent"],b)
        self.assertIsNone(control(tenant,other,foreign,"read",fictional=True)["pending"])
        self.assertEqual(ctl("pause")["state"],"paused")
        self.assertIsNone(ctl("read")["pending"])
        self.assertEqual(op(b,"readback")["status"],"already-abandoned")
        with self.assertRaises(Hold):op("fixture-control-c","reserve")
        with self.assertRaises(Hold):commit_reviewed(tenant,owner,identity,intent=b,expected=1,rows=rows,review=review,fictional=True)
        self.assertEqual(export_latest(tenant,owner,identity,fictional=True)["snapshot"]["payload"],rows)
        self.assertEqual(export_latest(tenant,other,foreign,fictional=True)["snapshot"]["status"],"no_snapshot")
        self.assertFalse(ctl("request-deletion")["deleted"])
        self.assertEqual(ctl("pause")["state"],"deletion-review")
        self.assertEqual(ctl("read")["revision"],2)
        with self.assertRaises(Hold):control(tenant,owner,foreign,"read",fictional=True)

    def test_resume_requires_current_consent_revision(self):
        with connect() as db:migrate(db)
        tenant="fixture-resume-tenant";owner="fixture-resume-owner"
        identity=dict(tenant=tenant,actor=owner,role="client",verified=True,fresh=True,online=True)
        def ctl(op,expected=None):return control(tenant,owner,identity,op,expected=expected,fictional=True)
        with self.assertRaises(Hold):ctl("resume",0)
        self.assertEqual(ctl("pause")["revision"],1)
        with self.assertRaises(Hold):ctl("resume",2)
        self.assertEqual(ctl("resume",1)["state"],"not-paused")
        with self.assertRaises(Hold):ctl("resume",1)
        self.assertEqual(ctl("pause")["revision"],3)
        self.assertEqual(ctl("request-deletion")["revision"],4)
        with self.assertRaises(Hold):ctl("resume",4)
        self.assertEqual(ctl("read")["state"],"deletion-review")
