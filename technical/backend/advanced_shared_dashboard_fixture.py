"""CI-only dashboard projection. No production API, analytics export, or write authority."""
import json
from .advanced_shared_recovery_fixture import recover
from .nine_family_server_preflight import integer,raw_digest,exact
from .advanced_shared_admission_fixture import PIN

def project(anchor,events,*,trusted_head,trusted_chain,trusted_account,replay,fictional=False):
    if fictional is not True or not callable(replay):raise ValueError("fixture only")
    s=trusted_head["scope"]
    if not exact(trusted_account,("scope","generation","identityRevision","verified","sessionActive","lifecycle")) or trusted_account["scope"]!=s or not integer(trusted_account["generation"]) or trusted_account["generation"]!=trusted_head["generation"] or not integer(trusted_account["identityRevision"]) or trusted_account["verified"] is not True or trusted_account["sessionActive"] is not True or trusted_account["lifecycle"]!="active":raise ValueError("account")
    a=recover(anchor,events,trusted_head=trusted_head,trusted_chain=trusted_chain)
    report=replay(a["scope"],a["advanced"])
    if not isinstance(report,dict) or report.get("status")!="fixture-workspace-report" or report.get("scope")!=s or report.get("version")!=len(a["advanced"]) or report.get("trainingAuthorized") is not False:raise ValueError("replay")
    ledger=report["ledger"]
    if ledger["status"]!="fixture-report":raise ValueError("ledger")
    sessions=ledger["sessions"];attempts=ledger["attemptHeads"]
    if len({v["id"] for v in sessions})!=len(sessions) or len({(v["session"],v["line"],v["bout"]) for v in attempts})!=len(attempts):raise ValueError("duplicate record")
    if any(v["session"] not in {x["id"] for x in sessions} or v["tenant"]!=s["tenant"] or v["subject"]!=s["subject"] for v in attempts):raise ValueError("foreign attempt")
    completed=sum(x["lifecycle"]=="closed" and x["completion"]=="completed" for x in sessions)
    partial=sum(x["lifecycle"]=="closed" and x["completion"]=="partial" for x in sessions)
    missed=sum(x["lifecycle"]=="closed" and x["completion"]=="missed" for x in sessions)
    native=[]
    for k,raw in a["native"]:
        # Only the structurally qualified Weekend Warrior family is counted.
        # Other stored families remain unknown, never implicitly zero.
        v=json.loads(raw)
        count=None
        if k=="bfit-weekend-warrior-v1":
            logs=v.get("logs") if isinstance(v,dict) else None
            if not isinstance(logs,dict):raise ValueError("native logs")
            count=sum(isinstance(x,dict) and x.get("done") is True and not x.get("interrupted") for x in logs.values())
        native.append(dict(family=k,confirmedCompletedVisits=count))
    return dict(status="fixture-dashboard",scope=s,generation=a["generation"],revision=a["revision"],digest=raw_digest(a),build=PIN,advanced=dict(completedSessions=completed,partialSessions=partial,missedSessions=missed,completedAttemptHeads=sum(x["status"]=="completed" for x in attempts),partialAttemptHeads=sum(x["status"]=="partial" for x in attempts),recordedAttemptHeads=len(attempts)),native=native,totalWorkouts=None,pendingIncluded=False,writeAuthorized=False,releaseAdmission=False)
