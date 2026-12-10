"""CI-only real semantic replay, with synthetic scope and mock trusted account context."""
import json, subprocess, sys
from pathlib import Path
from .advanced_shared_admission_fixture import review, PIN, HOLD
from .nine_family_server_preflight import raw_digest, rows
root=Path(sys.argv[1]).resolve()
assert subprocess.check_output(["git","rev-parse","HEAD"],cwd=root,text=True).strip()==PIN
assert not subprocess.check_output(["git","status","--porcelain","--untracked-files=no"],cwd=root,text=True).strip()
bridge=root/"technical/advanced-tracking/durable-workspace-bridge.fixture.mjs"
scope=dict(tenant="fixture-team",subject="fixture-owner",epoch=1)
date="2027-09-01"
history=[]
native=[["bfit-first-pushup-v1",'{"completed":false}']]
def replay(h,c=None,d=None):
    return json.loads(subprocess.check_output(["node",str(bridge)],input=json.dumps(dict(scope=scope,history=h,command=c,readDate=d)),text=True,timeout=15))
def proposed(kind,**fields):
    return dict(id="fixture-command-"+str(len(history)+1),epoch=1,expectedVersion=len(history),type=kind,**fields)
def evaluate(c):
    checked=replay(history,c)
    if checked!=dict(status="fixture-validated",version=len(history)+1):return HOLD.copy()
    candidate=replay(history+[c])
    if candidate.get("status")!="fixture-workspace-report" or candidate.get("scope")!=scope or candidate.get("version")!=len(history)+1:return HOLD.copy()
    b=dict(build=PIN,**scope,baseVersion=len(history),commandId=c["id"],historyDigest=raw_digest(history),commandDigest=raw_digest(c),candidateDigest=raw_digest(candidate),nativeDigest=raw_digest(rows(native)))
    # Append-only replay preserves the exact history input. Historical attempts are checked below.
    return review(b,trusted_scope=dict(**scope,verified=True,sessionActive=True),trusted_control=dict(**scope,consentEnabled=True,safetyClear=True,version=len(history)),trusted_replay=dict(binding=b,scope=scope,version=len(history)+1,semanticValid=True,historyPreserved=True),native_before=native,native_after=native,history=history,command=c,candidate=candidate,fictional=True)
def append(kind,**fields):
    c=proposed(kind,**fields)
    assert evaluate(c)==dict(status="fixture-integration-reviewed",writeAuthorized=False,releaseAdmission=False),kind
    history.append(c)
append("setup",plan=dict(id="fixture-plan",label="Synthetic week",mode="cycle",start=date,end="2027-09-07",cycles=[]))
append("save-day",date=date,raw="Session 1: Strength\nSquat 2x5 @60 kg total")
append("review-day",date=date,resolutions=[])
line=replay(history,d=date)["day"]["source"]["review"]["candidate"]["sessions"][0]["blocks"][0]["lines"][0]
row=dict(draftLineId=line["id"],exercise="fixture-squat",role="develop",quality="strength",basis="total",confirmed=True,setup=dict(sourceExercise="squat",equipment="fixture-barbell",target="fixture-quads",setType="working",loadConvention="total-external"))
append("assign-day",date=date,rows=[row],confirmed=True)
s=replay(history,d=date)["day"]["workout"]["sessions"][0]
target=dict(date=date,sessionId=s["id"],lineId=s["lines"][0]["id"])
def result(bout,load):return dict(**target,bout=bout,status="completed",values=dict(reps=5,load=load,strength_direct_set=1),correctionId=None)
assert evaluate(proposed("record",**result(1,60)))==HOLD
append("start",date=date,sessionId=s["id"])
append("record",**result(1,60))
first=replay(history,d=date)["ledger"]["attemptHeads"][0]
assert evaluate(proposed("record",**result(1,61)))==HOLD
append("pause",date=date)
assert evaluate(proposed("record",**result(2,61)))==HOLD
append("resume",date=date,confirmed=True)
append("record",**result(2,61))
append("close",date=date,sessionId=s["id"],completion="completed")
report=replay(history,d=date)
assert first in report["ledger"]["attemptHeads"]
assert len(report["ledger"]["attemptHeads"])==2
assert report["ledger"]["sessions"][0]["completion"]=="completed"
assert evaluate({**proposed("pause",date=date),"expectedVersion":0})==HOLD
assert native==[["bfit-first-pushup-v1",'{"completed":false}']]
print("Actual pinned advanced replay: 10 review-only commands, 4 semantic denials, prior result preserved; no write authorization")
