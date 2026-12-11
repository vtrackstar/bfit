"""CI-only real semantic replay, with synthetic scope and mock trusted account context."""
import json, subprocess, sys
from pathlib import Path
from .advanced_shared_admission_fixture import review, PIN, HOLD
from .nine_family_server_preflight import raw_digest, rows
from .advanced_shared_history_fixture import make_event,apply_event,make_native_event,reconstruct
root=Path(sys.argv[1]).resolve()
if root==Path(__file__).resolve().parents[2]:
    from .verify_integrated_workout_runtime import verify
    verify(Path(sys.argv[2]),root)
else:
    assert subprocess.check_output(["git","rev-parse","HEAD"],cwd=root,text=True).strip()==PIN
assert not subprocess.check_output(["git","status","--porcelain","--untracked-files=no"],cwd=root,text=True).strip()
bridge=root/"technical/advanced-tracking/durable-workspace-bridge.fixture.mjs"
scope=dict(tenant="fixture-team",subject="fixture-owner",epoch=1)
date="2027-09-01"
history=[]
native=[["bfit-first-pushup-v1",'{"completed":false}'],["bfit-weekend-warrior-v1",'{"logs":{"1-0":{"done":false,"note":"","mode":"Cardio"}}}']]
anchor=dict(format=1,scope=scope,generation=1,revision=3,native=native,advanced=[])
state=anchor
events=[]
def replay(h,c=None,d=None):
    return json.loads(subprocess.check_output(["node",str(bridge)],input=json.dumps(dict(scope=scope,history=h,command=c,readDate=d)),text=True,timeout=15))
def proposed(kind,**fields):
    return dict(id="fixture-command-"+str(len(history)+1),epoch=1,expectedVersion=len(history),type=kind,**fields)
def evaluate(c,store=False):
    global state
    checked=replay(history,c)
    if checked!=dict(status="fixture-validated",version=len(history)+1):return HOLD.copy()
    candidate=replay(history+[c])
    if candidate.get("status")!="fixture-workspace-report" or candidate.get("scope")!=scope or candidate.get("version")!=len(history)+1:return HOLD.copy()
    b=dict(build=PIN,**scope,baseVersion=len(history),commandId=c["id"],historyDigest=raw_digest(history),commandDigest=raw_digest(c),candidateDigest=raw_digest(candidate),nativeDigest=raw_digest(rows(native)))
    # Append-only replay preserves the exact history input. Historical attempts are checked below.
    args=dict(trusted_scope=dict(**scope,verified=True,sessionActive=True),trusted_control=dict(**scope,consentEnabled=True,safetyClear=True,version=len(history)),trusted_replay=dict(binding=b,scope=scope,version=len(history)+1,semanticValid=True,historyPreserved=True),native_before=native,native_after=native,history=history,command=c,candidate=candidate,fictional=True)
    verdict=review(b,**args)
    if store and verdict["status"]=="fixture-integration-reviewed":
        head=dict(scope=scope,generation=state["generation"],revision=state["revision"],digest=raw_digest(state))
        event=make_event(state,b,candidate=candidate,trusted_scope=args["trusted_scope"],trusted_control=args["trusted_control"],trusted_replay=args["trusted_replay"],trusted_head=head,command=c,fictional=True)
        state=apply_event(state,event,expected_event_digest=raw_digest(event))
        events.append(event)
    return verdict
def append(kind,**fields):
    c=proposed(kind,**fields)
    assert evaluate(c,store=True)==dict(status="fixture-integration-reviewed",writeAuthorized=False,releaseAdmission=False),kind
    history.append(c)
append("setup",plan=dict(id="fixture-plan",label="Synthetic week",mode="season",start=date,end="2027-09-28",cycles=[dict(id="fixture-preparation",label="Preparation",kind="week",start=date,end="2027-09-07"),dict(id="fixture-development",label="Development",kind="week",start="2027-09-08",end="2027-09-14"),dict(id="fixture-taper",label="Reduced volume",kind="week",start="2027-09-15",end="2027-09-21"),dict(id="fixture-competition",label="Competition",kind="week",start="2027-09-22",end="2027-09-28")]))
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
# Interleave one existing native codec transition between actual advanced workout commands.
native_next=[native[0],["bfit-weekend-warrior-v1",'{"logs":{"1-0":{"done":true,"note":"","mode":"Cardio"}}}']]
head=dict(scope=scope,generation=state["generation"],revision=state["revision"],digest=raw_digest(state))
native_review=dict(scope=scope,generation=state["generation"],revision=state["revision"],intent="fixture-native-completion",baseDigest=raw_digest(state),nativeDigest=raw_digest(native_next),nativeScope="restored-weekend-completed-append-v1",semanticReviewed=True,consentEnabled=True,safetyClear=True)
try:make_native_event(state,native_next,intent="fixture-native-completion",trusted_head=head,trusted_review={**native_review,"consentEnabled":False},fictional=True)
except ValueError:pass
else:raise AssertionError("native consent bypass")
ne=make_native_event(state,native_next,intent="fixture-native-completion",trusted_head=head,trusted_review=native_review,fictional=True)
state=reconstruct(state,ne,expected_event_digest=raw_digest(ne))
events.append(ne)
for invalid_head,invalid_review in [(head,native_review),({**head,"revision":state["revision"],"digest":raw_digest(state)},native_review)]:
    try:make_native_event(state,native_next,intent="fixture-native-completion",trusted_head=invalid_head,trusted_review=invalid_review,fictional=True)
    except Exception as err:
        from .contracts import Hold
        if not isinstance(err,(ValueError,Hold)):raise
    else:raise AssertionError("stale native review accepted")
assert state["advanced"]==history and state["native"]==native_next
native=native_next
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
assert native==native_next and anchor["native"][0]==native[0] and anchor["native"][1]!=native[1]
assert state["advanced"]==history and state["native"]==native and state["revision"]==14
restored=anchor
for event in events:
    restored=reconstruct(restored,event,expected_event_digest=raw_digest(event))
assert restored==state and replay(restored["advanced"],d=date)==report
for altered in ({**events[0],"generation":2},{**events[0],"revision":99},{**events[0],"nextDigest":"0"*64},{**events[0],"command":{**events[0]["command"],"expectedVersion":8}}):
    try:apply_event(anchor,altered,expected_event_digest=raw_digest(altered))
    except ValueError:pass
    else:raise AssertionError("corrupt event accepted")
try:apply_event(state,events[0],expected_event_digest=raw_digest(events[0]))
except ValueError:pass
else:raise AssertionError("duplicate event accepted")
print("Shared typed history: 10 advanced and one native event reconstructed, prior records preserved, eight denials")
print("Actual pinned advanced replay: 10 review-only commands, 4 semantic denials, prior result preserved; no write authorization")

import os
if os.environ.get("BFIT_ADVANCED_PG17")=="1":
    from .advanced_shared_pg17_fixture import qualify
    rival={**anchor,"scope":{**scope,"subject":"fixture-rival"}}
    qualify(anchor,events,state,rival)
    from .advanced_shared_provider_storage_fixture import qualify_provider_storage
    qualify_provider_storage(anchor,events,state)
    qualify_provider_storage(anchor,events,state,preexisting_native=True)
    qualify_provider_storage(anchor,events,state,preexisting_native=True,mapped=True)
    from .advanced_shared_scope_binding_fixture import qualify_scope
    qualify_scope(bridge)
    from .advanced_shared_concurrency_fixture import qualify_concurrent
    # Both candidate events must share the exact old head, not merely the same revision.
    race_base=anchor
    native_index=next(i for i,e in enumerate(events) if e["domain"]=="native-delta")
    for e in events[:native_index]:
        race_base=reconstruct(race_base,e,expected_event_digest=raw_digest(e))
    winner=events[native_index]
    # Re-review the next advanced command against the original pre-native head.
    command=events[native_index+1]["command"]
    race_history=race_base["advanced"]
    assert replay(race_history,command)==dict(status="fixture-validated",version=len(race_history)+1)
    candidate=replay(race_history+[command])
    assert candidate["status"]=="fixture-workspace-report"
    binding=dict(build=PIN,**scope,baseVersion=len(race_history),commandId=command["id"],historyDigest=raw_digest(race_history),commandDigest=raw_digest(command),candidateDigest=raw_digest(candidate),nativeDigest=raw_digest(race_base["native"]))
    contender=make_event(race_base,binding,candidate=candidate,trusted_scope=dict(**scope,verified=True,sessionActive=True),trusted_control=dict(**scope,consentEnabled=True,safetyClear=True,version=len(race_history)),trusted_replay=dict(binding=binding,scope=scope,version=len(race_history)+1,semanticValid=True,historyPreserved=True),trusted_head=dict(scope=scope,generation=race_base["generation"],revision=race_base["revision"],digest=raw_digest(race_base)),command=command,fictional=True)
    assert contender["baseDigest"]==winner["baseDigest"]
    qualify_concurrent(race_base,winner,contender,rival)

from .advanced_shared_recovery_fixture import recover,review_copy

head=dict(scope=scope,generation=state["generation"],revision=state["revision"],digest=raw_digest(state))
chain=dict(anchorDigest=raw_digest(anchor),eventDigests=[raw_digest(e) for e in events])
account=dict(scope=scope,generation=state["generation"],identityRevision=1,sessionActive=True,verified=True,lifecycle="active",syncEnabled=False)
args=dict(trusted_head=head,trusted_chain=chain,trusted_account=account,fictional=True,purpose="training-export")
export=review_copy(anchor,events,**args)
assert export["writeAuthorized"] is False and export["restoreAuthorized"] is False
assert recover(export["anchor"],export["events"],trusted_head=head,trusted_chain=chain)==state
preview=review_copy(anchor,events,**{**args,"purpose":"restore-review"})
assert preview["advancedCommands"]==len(history) and preview["nativeRecords"]==len(native) and "events" not in preview and "anchor" not in preview
denials=0
for patch in (dict(fictional=False),dict(purpose="apply"),dict(trusted_account={**account,"lifecycle":"deletion-review"}),dict(trusted_account={**account,"sessionActive":False}),dict(trusted_account={**account,"verified":False}),dict(trusted_account={**account,"generation":2}),dict(trusted_account={**account,"scope":{**scope,"subject":"fixture-rival"}}),dict(trusted_head={**head,"revision":head["revision"]-1}),dict(trusted_chain={**chain,"anchorDigest":"0"*64}),dict(trusted_chain={**chain,"eventDigests":["0"*64,*chain["eventDigests"][1:]]})):
    try:review_copy(anchor,events,**{**args,**patch})
    except ValueError:denials+=1
    else:raise AssertionError("invalid recovery accepted")
try:review_copy(anchor,events[:-1],**args)
except ValueError:denials+=1
else:raise AssertionError("truncated recovery accepted")
assert denials==11
print("Mixed history recovery: paused-sync export, metadata-only restore review, exact reconstruction, 11 denials")

from .advanced_shared_dashboard_fixture import project
dash_account={k:v for k,v in account.items() if k!="syncEnabled"}
def scoped_replay(s,h):
    assert s==scope
    return replay(h)
dash_args=dict(trusted_head=head,trusted_chain=chain,trusted_account=dash_account,replay=scoped_replay,fictional=True)
summary=project(anchor,events,**dash_args)
assert summary["advanced"]==dict(completedSessions=1,partialSessions=0,missedSessions=0,completedAttemptHeads=2,partialAttemptHeads=0,recordedAttemptHeads=2)
assert summary["native"]==[dict(family="bfit-first-pushup-v1",confirmedCompletedVisits=None),dict(family="bfit-weekend-warrior-v1",confirmedCompletedVisits=1)]
assert summary["totalWorkouts"] is None and summary["pendingIncluded"] is False and summary["writeAuthorized"] is False
for patch in (dict(fictional=False),dict(trusted_account={**dash_account,"sessionActive":False}),dict(trusted_account={**dash_account,"scope":{**scope,"subject":"fixture-other"}}),dict(trusted_account={**dash_account,"generation":2}),dict(trusted_account={**dash_account,"lifecycle":"deletion-review"}),dict(trusted_head={**head,"revision":0}),dict(replay=lambda s,h:{**replay(h),"version":len(h)+1})):
    try:project(anchor,events,**{**dash_args,**patch})
    except ValueError:pass
    else:raise AssertionError("invalid dashboard accepted")
print("Mixed history dashboard: one completed advanced session, two attempt heads, one native completed visit, unsupported family unknown, seven denials")

from .advanced_shared_insights_fixture import previous
query=dict(**dash_args,protocol=first["protocol"],basis=first["basis"],kind=first["kind"],before_date="2027-09-02")
prior=previous(anchor,events,**query)
assert prior["date"]==date and len(prior["attempts"])==2
assert prior["pendingIncluded"] is False and prior["trainingAuthorized"] is False
for patch in (dict(protocol="fixture-unrelated"),dict(basis="unrelated"),dict(kind="unrelated"),dict(before_date=date)):
    missing=previous(anchor,events,**{**query,**patch})
    assert missing["date"] is None and missing["attempts"]==[]
for patch in (dict(before_date="not-date"),dict(fictional=False),dict(trusted_account={**dash_account,"sessionActive":False})):
    try:previous(anchor,events,**{**query,**patch})
    except ValueError:pass
    else:raise AssertionError("invalid comparison accepted")
print("Previous performance: 2 exact prior attempts, four incomparable/absent queries, three denials; no training authorization")

from .advanced_shared_period_fixture import period
weekly=period(anchor,events,**dash_args,end_date="2027-09-07",days=7)
monthly=period(anchor,events,**dash_args,end_date="2027-09-28",days=28)
assert weekly["startDate"]==monthly["startDate"]==date
assert len(weekly["calendar"])==7 and len(monthly["calendar"])==28
assert weekly["advanced"]==monthly["advanced"]==dict(assignedSessions=1,completedSessions=1,partialSessions=0,missedSessions=0,unresolvedSessions=0,completedAttemptHeads=2,recordedAttemptHeads=2)
assert weekly["calendar"][0]["coverage"]=="assigned-sessions"
assert all(x["coverage"]=="no-assigned-session" and x["missedSessions"]==0 for x in weekly["calendar"][1:])
assert all(x["periodCompletedVisits"] is None for x in weekly["native"])
assert weekly["allProgramWorkoutTotal"] is None and weekly["pendingIncluded"] is False
outside=period(anchor,events,**dash_args,end_date="2027-08-31",days=7)
assert outside["advanced"]["assignedSessions"]==outside["advanced"]["recordedAttemptHeads"]==0
for p in (dict(days=8,end_date=date),dict(days=True,end_date=date),dict(days=7,end_date="2027-02-30"),dict(days=7,end_date="20270907"),dict(days=7,end_date="1900-01-01")):
    try:period(anchor,events,**dash_args,**p)
    except ValueError:pass
    else:raise AssertionError("invalid calendar window")
# Actual semantic replay of a correction, not a fabricated analytics row.
correction=result(1,59)
correction["correctionId"]=first["id"]
append("record",**correction)
new_head=dict(scope=scope,generation=state["generation"],revision=state["revision"],digest=raw_digest(state))
new_chain=dict(anchorDigest=raw_digest(anchor),eventDigests=[raw_digest(e) for e in events])
new_args={**dash_args,"trusted_head":new_head,"trusted_chain":new_chain}
updated=period(anchor,events,**new_args,end_date="2027-09-07",days=7)
assert updated["advanced"]["recordedAttemptHeads"]==2
assert updated["advanced"]["completedAttemptHeads"]==2
assert updated["advanced"]["completedSessions"]==0 and updated["advanced"]["unresolvedSessions"]==1
assert updated["advanced"]["missedSessions"]==0
assert updated["revision"]==weekly["revision"]+1 and updated["digest"]!=weekly["digest"]
updated_prior=previous(anchor,events,**{**query,"trusted_head":new_head,"trusted_chain":new_chain})
assert len(updated_prior["attempts"])==2
assert sorted(m["value"] for x in updated_prior["attempts"] for m in x["metrics"] if m["key"]=="load")==[59,61]
try:period(anchor,events,**dash_args,end_date="2027-09-07",days=7)
except ValueError:pass
else:raise AssertionError("stale summary admitted")
print("Training periods: 7/28-day calendar, unknown native date coverage, actual correction reopens session without double counting; six denials")

from .advanced_shared_progression_fixture import trends
def current_args():
    return {**dash_args,"trusted_head":dict(scope=scope,generation=state["generation"],revision=state["revision"],digest=raw_digest(state)),"trusted_chain":dict(anchorDigest=raw_digest(anchor),eventDigests=[raw_digest(e) for e in events])}
def trend():
    return trends(anchor,events,**current_args(),end_date="2027-09-07",days=7)
initial=trend()
assert initial["series"] and all(not x["points"] and x["windowBest"] is None for x in initial["series"])
heads=replay(history,d=date)["ledger"]["attemptHeads"]
for attempt in heads:append("benchmark",attemptId=attempt["id"],conditions="matched",confirmed=True)
reviewed=trend()
series=next(x for x in reviewed["series"] if x["metric"]=="load")
assert series["unit"]=="kg" and series["direction"]=="higher"
assert series["points"]==[dict(date=date,value=61,observations=2)]
assert series["windowBest"]==61 and series["validWindowCount"]==2
assert reviewed["officialRecordCertified"] is False
# Correction supersedes a reviewed benchmark; new result requires independent review.
second=next(x for x in heads if x["bout"]==2)
fix=result(2,58);fix["correctionId"]=second["id"]
append("record",**fix)
corrected=trend()
series=next(x for x in corrected["series"] if x["metric"]=="load")
assert series["windowBest"]==59 and series["validWindowCount"]==1 and series["allHistoryPending"]==1
assert series["points"]==[dict(date=date,value=59,observations=1)]
assert trends(anchor,events,**current_args(),end_date="2027-08-31",days=28)["series"][0]["windowBest"] is None
for days in (0,31,True):
    try:trends(anchor,events,**current_args(),end_date=date,days=days)
    except ValueError:pass
    else:raise AssertionError("invalid trend window")
print("Progression charts: matched benchmark review, daily best, no false zero, actual correction invalidation, three window denials")

from .advanced_shared_workout_view_fixture import workout_view
next_date="2027-09-02"
append("copy-days",dates=[date],offset=1)
append("review-day",date=next_date,resolutions=[])
next_line=replay(history,d=next_date)["day"]["source"]["review"]["candidate"]["sessions"][0]["blocks"][0]["lines"][0]
append("assign-day",date=next_date,rows=[{**row,"draftLineId":next_line["id"]}],confirmed=True)
def scoped_day(s,h,d):
    assert s==scope
    return replay(h,d=d)
workout=workout_view(anchor,events,**current_args(),date=next_date,replay_day=scoped_day)
assert workout["sessions"][0]["lifecycle"]=="scheduled"
wl=workout["sessions"][0]["lines"][0]
assert wl["recordedBouts"]==0 and wl["bouts"]==2 and wl["previousDate"]==date
assert sorted(m["value"] for x in wl["previousAttempts"] for m in x["metrics"] if m["key"]=="load")==[58,59]
assert workout["trainingAuthorized"] is False and workout["writeAuthorized"] is False
print("Assigned workout preview: actual copied prescription, exact corrected prior values, no automatic result or training authorization")
from .advanced_shared_recovery_trends_fixture import recovery_trends
empty_recovery=recovery_trends(anchor,events,**current_args(),end_date="2027-09-07",days=7)
assert all(x["reportedDays"]==0 and x["unreportedDays"]==7 and x["mean"] is None for x in empty_recovery["series"])
assert evaluate(proposed("recovery",date=date,values=dict(sleep=None,fatigue=None,soreness=None)))==HOLD
append("recovery",date=date,values=dict(sleep=7,fatigue=3,soreness=None))
append("recovery",date=date,values=dict(sleep=8,fatigue=2,soreness=None))
append("recovery",date=next_date,values=dict(sleep=None,fatigue=None,soreness=4))
wellness=recovery_trends(anchor,events,**current_args(),end_date="2027-09-07",days=7)
assert wellness["series"]==[dict(metric="sleep",unit="hours",points=[dict(date=date,value=8)],reportedDays=1,unreportedDays=6,mean=8),dict(metric="fatigue",unit="rating 1-5",points=[dict(date=date,value=2)],reportedDays=1,unreportedDays=6,mean=None),dict(metric="soreness",unit="rating 1-5",points=[dict(date=next_date,value=4)],reportedDays=1,unreportedDays=6,mean=None)]
assert wellness["readinessScore"] is None and wellness["trainingAuthorized"] is False
assert all(x["reportedDays"]==0 for x in recovery_trends(anchor,events,**current_args(),end_date="2027-08-31",days=7)["series"])
for invalid in (dict(days=8,end_date=date),dict(days=7,end_date="not-date")):
    try:recovery_trends(anchor,events,**current_args(),**invalid)
    except ValueError:pass
    else:raise AssertionError("invalid recovery window")
print("Optional recovery: actual revised check-ins, per-field missing coverage, no composite readiness score, invalid requests denied")
workout=workout_view(anchor,events,**current_args(),date=next_date,replay_day=scoped_day)
if os.environ.get("BFIT_DASHBOARD_UI")=="1":
    output=Path("technical/advanced-dashboard-fixture/qualification-data.json")
    assert not output.exists()
    payload=dict(format=1,workout=workout,recovery={str(n):recovery_trends(anchor,events,**current_args(),end_date="2027-09-07",days=n) for n in (7,28)},periods={str(n):period(anchor,events,**current_args(),end_date="2027-09-07",days=n) for n in (7,28)},trends={str(n):trends(anchor,events,**current_args(),end_date="2027-09-07",days=n) for n in (7,28)})
    output.write_text(json.dumps(payload,ensure_ascii=False,separators=(",",":")),encoding="utf-8")

from .advanced_shared_business_metrics_fixture import contribution,aggregate
business=contribution(anchor,events,**current_args(),end_date="2027-09-07",days=7)
assert business["participated"] is True and business["advanced"]["completedAttemptHeads"]==2
assert not any(k in business for k in ("recovery","sleep","fatigue","soreness","history","calendar"))
def inventory(c):
    return dict(subject=c["scope"]["subject"],generation=c["generation"],revision=c["revision"],digest=c["digest"],analyticsConsent=True,active=True)
def rollup(cs,inv=None):
    return aggregate(cs,trusted_inventory=[inventory(x) for x in cs] if inv is None else inv,tenant=scope["tenant"],end_date="2027-09-07",days=7,fictional=True)
assert rollup([business])["suppressed"] is True
assert rollup([business])["eligibleMembers"] is None
# Synthetic population-scale fixture only; one actual replay contribution, nine distinct mock contributions.
cs=[business]+[{**business,"scope":{**scope,"subject":"fixture-cohort-"+str(i)},"digest":raw_digest([business["digest"],i])} for i in range(9)]
result=rollup(cs)
assert result["suppressed"] is False and result["activeTrainingMembers"]==10
assert result["advanced"]["assignedSessions"]==20 and result["advanced"]["unresolvedSessions"]==20
assert result["completionRate"]==0 and result["programCompletionRate"] is None and result["retentionRate"] is None and result["exportAuthorized"] is False
assert not any(k in result for k in ("scope","subject","digest","recovery","sleep","fatigue","soreness"))
inactive={**cs[-1],"participated":False,"advanced":{k:0 for k in cs[-1]["advanced"]}}
assert rollup(cs[:-1]+[inactive])["suppressed"] is True
for cs_bad,inv in [(cs+[cs[0]],None),(cs,[{**inventory(cs[0]),"analyticsConsent":False},*[inventory(x) for x in cs[1:]]]),(cs,[{**inventory(cs[0]),"revision":0},*[inventory(x) for x in cs[1:]]]),(cs,[{**inventory(cs[0]),"active":False},*[inventory(x) for x in cs[1:]]]),([{**business,"pendingIncluded":True}],None),([{**business,"scope":{**scope,"tenant":"fixture-other"}}],None),([{**business,"recovery":[] }],None),(cs,[])]:
    try:rollup(cs_bad,inv)
    except ValueError:pass
    else:raise AssertionError("invalid business cohort admitted")
print("Business activity: one actual replay contribution, mock ten-member cohort, small-cell suppression, 8 denials, no wellness or individual output")

# Fictional athletic acceptance: two daily sessions, timed sprint, strength,
# competition attempts with different wind conditions, and an independent recovery session.
# No actual owner or coached-athlete plans or measurements.
def assign_athletic_day(d,raw,review_rows):
    append("save-day",date=d,raw=raw)
    append("review-day",date=d,resolutions=[])
    lines=[l for s in replay(history,d=d)["day"]["source"]["review"]["candidate"]["sessions"] for b in s["blocks"] for l in b["lines"]]
    assert len(lines)==len(review_rows)
    append("assign-day",date=d,rows=[{**r,"draftLineId":l["id"]} for r,l in zip(review_rows,lines)],confirmed=True)
    return replay(history,d=d)["day"]["workout"]["sessions"]
def log_athletic(d,s,l,bout,values,status="completed"):
    append("record",date=d,sessionId=s["id"],lineId=l["id"],bout=bout,status=status,values=values,correctionId=None)
    return next(a for a in replay(history,d=d)["ledger"]["attemptHeads"] if a["session"]==s["id"] and a["line"]==l["id"] and a["bout"]==bout)
def start_athletic(d,s):append("start",date=d,sessionId=s["id"])
def close_athletic(d,s,completion="completed"):append("close",date=d,sessionId=s["id"],completion=completion)
def benchmark_athletic(a):append("benchmark",attemptId=a["id"],conditions="matched",confirmed=True)
d3,d4,d5="2027-09-03","2027-09-04","2027-09-05"
strength={k:v for k,v in row.items() if k!="draftLineId"}
fly=dict(exercise="fixture-fly",quality="max-velocity",setup=dict(surface="fixture-track",runInM=20,timing="gates",effort="max-intent"),basis="total",role="develop",confirmed=True)
jump=dict(exercise="fixture-full-triple-jump",quality="jump-technique",setup=dict(drill="full triple jump",surface="fixture-runway",approachSteps=16,measurement="tape",environment="outdoor"),basis="total",role="practice",confirmed=True)
mobility=dict(exercise="fixture-calf",quality="mobility",setup=dict(sourceExercise="calf stretch",equipment="fixture-none",protocol="fixture-calf",loadKg=None,qualifiesAerobic=False),basis="total",role="maintain",confirmed=True)
am,pm=assign_athletic_day(d3,"Session 1: Speed\n2 x flying 10m\nSession 2: Strength\nSquat 1x5 @60 kg total",[fly,strength])
start_athletic(d3,am)
a=log_athletic(d3,am,am["lines"][0],1,dict(timed_zone=10,run_in=20,elapsed=1.2))
benchmark_athletic(a)
append("pause",date=d3)
blocked=dict(date=d3,sessionId=am["id"],lineId=am["lines"][0]["id"],bout=2,status="completed",values=dict(timed_zone=10,run_in=20,elapsed=1.1),correctionId=None)
assert evaluate(proposed("record",**blocked))==HOLD
append("resume",date=d3,confirmed=True)
a=log_athletic(d3,am,am["lines"][0],2,dict(timed_zone=10,run_in=20,elapsed=1.1))
benchmark_athletic(a);close_athletic(d3,am)
start_athletic(d3,pm)
log_athletic(d3,pm,pm["lines"][0],1,dict(reps=5,load=60,strength_direct_set=1))
close_athletic(d3,pm)
meet,=assign_athletic_day(d4,"Session 1: Meet [competition]\n3 x 1 full triple jump attempts from 16 steps",[jump])
start_athletic(d4,meet)
for bout,mark,wind in [(1,12.2,1.9),(2,12.7,2.1)]:
    benchmark_athletic(log_athletic(d4,meet,meet["lines"][0],bout,dict(jump_mark=mark,wind=wind)))
log_athletic(d4,meet,meet["lines"][0],3,{},"invalid")
close_athletic(d4,meet)
mob,=assign_athletic_day(d5,"Session 1: Mobility [recovery]\n2 x 30s static mobility calf stretch total",[mobility])
start_athletic(d5,mob)
log_athletic(d5,mob,mob["lines"][0],1,dict(hold=30))
close_athletic(d5,mob,"partial")
athletic_period=period(anchor,events,**current_args(),end_date="2027-09-07",days=7)
cal={x["date"]:x for x in athletic_period["calendar"]}
assert cal[d3]["assignedSessions"]==2 and cal[d3]["completedSessions"]==2
assert cal[d4]["completedSessions"]==1 and cal[d4]["recordedAttemptHeads"]==3 and cal[d4]["completedAttemptHeads"]==2
assert cal[d5]["partialSessions"]==1 and cal[d5]["missedSessions"]==0
perf=trends(anchor,events,**current_args(),end_date="2027-09-07",days=7)
assert next(x for x in perf["series"] if x["metric"]=="elapsed")["windowBest"]==1.1
assert next(x for x in perf["series"] if x["protocol"].endswith("-competition-jump-mark-within-threshold"))["windowBest"]==12.2
assert next(x for x in perf["series"] if x["protocol"].endswith("-competition-jump-mark-wind-aided"))["windowBest"]==12.7
assert any(x["metric"]=="jump_mark" and x["windowBest"] is None and x["allHistoryInvalid"]==1 for x in perf["series"])
assert perf["officialRecordCertified"] is False
assert recover(anchor,events,trusted_head=current_args()["trusted_head"],trusted_chain=current_args()["trusted_chain"])==state
print("Athletic acceptance: concurrent speed and strength, pause/review, competition wind separation and foul, partial recovery session, exact history reconstruction")

# Four explicit planning blocks, selected training dates, no real athlete data.
from .advanced_shared_cycle_workload_fixture import cycle_workload
def phase(id):return cycle_workload(anchor,events,**current_args(),cycle_id=id,replay_day=scoped_day)
before_phase=phase("fixture-preparation")
assert len(before_phase["days"])==7
def workload_row(p,d,measure):
    return next(m for x in p["days"] if x["date"]==d for m in x["metrics"] if m["measure"]==measure)
fast=workload_row(before_phase,d3,"max_velocity_fast_zone")
assert fast["planned"]==fast["actualCompleteTotal"]==20
run_in=workload_row(before_phase,d3,"sprint_run_in")
assert run_in["planned"]==run_in["actualCompleteTotal"]==40
m=workload_row(before_phase,d5,"mobility_static")
assert m["planned"]==60 and m["actualKnownSubtotal"]==30 and m["actualCompleteTotal"] is None
dev,taper,comp="2027-09-08","2027-09-15","2027-09-22"
dev_session,=assign_athletic_day(dev,"Session 1: Strength\nSquat 2x5 @65 kg total",[strength])
start_athletic(dev,dev_session)
for b in (1,2):log_athletic(dev,dev_session,dev_session["lines"][0],b,dict(reps=5,load=65,strength_direct_set=1))
# Extra work remains separate from original prescription.
append("adjust",date=dev,sessionId=dev_session["id"],lineId=dev_session["lines"][0]["id"],bout=2,reason="extra-set",raw=None,reviewRow=None,confirmed=True)
dev_current=replay(history,d=dev)["day"]["workout"]["sessions"][0]
extra=next(l for l in dev_current["lines"] if l["id"]!=dev_session["lines"][0]["id"])
log_athletic(dev,dev_current,extra,1,dict(reps=5,load=65,strength_direct_set=1))
close_athletic(dev,dev_current)
reduced,=assign_athletic_day(taper,"Session 1: Strength\nSquat 2x5 @65 kg total",[strength])
old_raw=replay(history,d=taper)["day"]["source"]["raw"]
old_line=replay(history,d=taper)["day"]["source"]["review"]["candidate"]["sessions"][0]["blocks"][0]["lines"][0]
append("revise-day",date=taper,priorRevision=1,raw="Session 1: Strength\nSquat 1x5 @65 kg total",resolutions=[],rows=[{**strength,"draftLineId":old_line["id"]}],confirmed=True)
revised=replay(history,d=taper)["day"]
assert revised["priorRevisions"][0]["raw"]==old_raw and revised["workout"]["sessions"][0]["id"]==reduced["id"]
assert revised["workload"]["metrics"][0]["planned"]==1
new_session=revised["workout"]["sessions"][0]
start_athletic(taper,new_session)
log_athletic(taper,new_session,new_session["lines"][0],1,dict(reps=5,load=65,strength_direct_set=1))
close_athletic(taper,new_session)
final_meet,=assign_athletic_day(comp,"Session 1: Meet [competition]\n1 x 1 full triple jump attempts from 16 steps",[jump])
start_athletic(comp,final_meet)
benchmark_athletic(log_athletic(comp,final_meet,final_meet["lines"][0],1,dict(jump_mark=12.4,wind=1.1)))
close_athletic(comp,final_meet)
development=workload_row(phase("fixture-development"),dev,"strength_direct_sets")
assert development["planned"]==development["actualCompleteTotal"]==2 and development["extraCompleteTotal"]==1
reduced_work=workload_row(phase("fixture-taper"),taper,"strength_direct_sets")
assert reduced_work["planned"]==reduced_work["actualCompleteTotal"]==1
assert phase("fixture-preparation")["days"]==before_phase["days"]
assert phase("fixture-taper")["universalWorkloadTotal"] is None
long_summary=period(anchor,events,**current_args(),end_date="2027-09-28",days=28)
assert long_summary["calendar"][21]["completedSessions"]==1
long_trend=trends(anchor,events,**current_args(),end_date="2027-09-28",days=28)
assert next(x for x in long_trend["series"] if x["protocol"].endswith("-competition-jump-mark-within-threshold"))["windowBest"]==12.4
try:phase("fixture-nonexistent")
except ValueError:pass
else:raise AssertionError("invalid cycle")
assert recover(anchor,events,trusted_head=current_args()["trusted_head"],trusted_chain=current_args()["trusted_chain"])==state
print("Four-block season: exact earlier workload preserved; planned, actual and extra volume separate; reviewed reduced prescription, competition progression, 28-day reconstruction")
