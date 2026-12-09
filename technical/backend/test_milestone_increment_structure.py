"""Synthetic structural tests. Actual native programming proof remains separate."""
import copy,json,unittest
from .contracts import Hold
from .nine_family_server_preflight import KEYS
from .milestone_increment_structure import review_milestone_structure

class MilestoneStructure(unittest.TestCase):
    def pairs(self,key,x,y):
        return [[k,json.dumps(x if k==key else {})] for k in sorted(KEYS)],[[k,json.dumps(y if k==key else {})] for k in sorted(KEYS)]
    def check(self,key,x,y,mutations):
        a,b=self.pairs(key,x,y);before=copy.deepcopy((a,b))
        self.assertEqual(review_milestone_structure(a,b),dict(key=key,structureReviewed=True,nativeReplayRequired=True,writeAuthorized=False))
        self.assertEqual((a,b),before)
        for name,mutate in mutations:
            with self.subTest(case=name):
                z=copy.deepcopy(y);mutate(z)
                with self.assertRaises(Hold):review_milestone_structure(*self.pairs(key,x,z))
        z=copy.deepcopy(b);z[next(i for i,r in enumerate(z) if r[0]!=key)][1]='{"other":true}'
        with self.assertRaises(Hold):review_milestone_structure(a,z)
        with self.assertRaises(Hold):review_milestone_structure(a,b[:-1])
        with self.assertRaises(Hold):review_milestone_structure(a,b+[b[0]])
    def strength(self,push):
        profile={"setup":"fixture"}
        old={"date":"2026-12-01T12:00:00Z","reps":[2,2]}
        e=dict(date="2026-12-04T12:00:00Z",pain="no",changed=False,recovery="ready",targets=[2,2],reps=[2,2])
        if push:
            e["setup"]=profile
            x=dict(profile=profile,plan=dict(targets=[2,2],paused=False,recheck=False,milestone=False),history=[old],draft=None,entriesUpdatedAt=old["date"])
            y=copy.deepcopy(x);y["history"].append(e);y["entriesUpdatedAt"]=e["date"];y["plan"]["targets"]=[3,2]
            extra=[("timestamp",lambda z:z.update(entriesUpdatedAt=old["date"])),("pause",lambda z:z["plan"].update(paused=True)),("draft",lambda z:z.update(draft={"notes":"unfinished"}))]
        else:
            e["profile"]=profile
            x=dict(profile=profile,targets=[2,2],history=[old],attempts=[],drafts={},paused=False,recheck=False,milestone=False,singles=False)
            y=copy.deepcopy(x);y["history"].append(e);y["targets"]=[3,2]
            extra=[("pause",lambda z:z.update(paused=True)),("attempt edit",lambda z:z["attempts"].append({})),("draft",lambda z:z["drafts"].update(workout={"r1":"2"}))]
        self.check("bfit-first-pushup-v1" if push else "bfit-first-pullup-v1",x,y,extra+[
            ("prior edit",lambda z:z["history"][0].update(reps=[9,9])),
            ("pain",lambda z:z["history"][-1].update(pain="yes")),
            ("changed",lambda z:z["history"][-1].update(changed=True)),
            ("fatigue",lambda z:z["history"][-1].update(recovery="tired")),
            ("target",lambda z:z["history"][-1].update(targets=[9,9])),
            ("old date",lambda z:z["history"][-1].update(date=old["date"])),
            ("missing date",lambda z:z["history"][-1].pop("date")),
            ("profile",lambda z:z.update(profile={"setup":"other"})),
            ("extra workout",lambda z:z["history"].append(e))])
    def test_pushup(self):self.strength(True)
    def test_pullup(self):self.strength(False)
    def test_pistol(self):
        status={s:dict(recovery="normal",safeExit=True,pain=False,unsure=False) for s in ("left","right")}
        x=dict(format="bfit-pistol-journal-v1",initialProfile={"fixture":True},actions=[dict(method="begin",args=[])])
        y=copy.deepcopy(x);y["actions"] += [dict(method="begin",args=["2026-12-04","slot",status,{}]),dict(method="logSet",args=[{"quality":"controlled","pain":False}]),dict(method="finish",args=[copy.deepcopy(status),{}])]
        self.check("bfit-first-pistol-squat-v1",x,y,[
            ("profile",lambda z:z["initialProfile"].update(fixture=False)),
            ("prefix",lambda z:z["actions"][0].update(method="other")),
            ("missing finish",lambda z:z["actions"].pop()),
            ("unsafe set",lambda z:z["actions"][-2]["args"][0].update(pain=True)),
            ("partial finish",lambda z:z["actions"][-1]["args"][1].update(savePartial=True)),
            ("recovery",lambda z:z["actions"][-1]["args"][0]["right"].update(recovery="unusual")),
            ("wrong method",lambda z:z["actions"][-2].update(method="reportSafety"))])
    def test_running(self):
        x=dict(version=1,active=None,pending=None,state=dict(history=[dict(day=20000,completed=True)],paused=False))
        y=copy.deepcopy(x);y["state"]["history"].append(dict(day=20003,completed=False,check=dict(recovery="normal",symptoms="none")))
        self.check("bfit-first-5k-dev-v1",x,y,[
            ("pending",lambda z:z.update(pending={})),
            ("active",lambda z:z.update(active={})),
            ("pause",lambda z:z["state"].update(paused=True)),
            ("old day",lambda z:z["state"]["history"][-1].update(day=20000)),
            ("boolean day",lambda z:z["state"]["history"][-1].update(day=True)),
            ("symptoms",lambda z:z["state"]["history"][-1]["check"].update(symptoms="sharp")),
            ("unknown recovery",lambda z:z["state"]["history"][-1]["check"].update(recovery="unknown")),
            ("prior edit",lambda z:z["state"]["history"][0].update(completed=False)),
            ("achievement",lambda z:z["state"].update(completed=True)),
            ("invalid completion",lambda z:z["state"]["history"][-1].update(completed=1))])
