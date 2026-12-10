"""Read-only synthetic dashboard period projection. No activity inference or authority."""
from datetime import date,timedelta
from .advanced_shared_dashboard_fixture import project

def period(anchor,events,*,end_date,days,replay,**kwargs):
    if type(days) is not int or days not in (7,28) or not isinstance(end_date,str):raise ValueError("period")
    end=date.fromisoformat(end_date)
    if end.isoformat()!=end_date or end.year<2000 or end.year>2100:raise ValueError("period date")
    start=end-timedelta(days=days-1)
    captured=[]
    def capture(scope,history):
        r=replay(scope,history)
        captured.append(r)
        return r
    base=project(anchor,events,replay=capture,**kwargs)
    if len(captured)!=1:raise ValueError("replay")
    report=captured[0]
    ledger=report["ledger"]
    calendar=[]
    for i in range(days):
        day=(start+timedelta(days=i)).isoformat()
        sessions=[x for x in ledger["sessions"] if x["date"]==day and x["lifecycle"]!="cancelled"]
        ids={x["id"] for x in sessions}
        heads=[x for x in ledger["attemptHeads"] if x["session"] in ids]
        closed=lambda completion:sum(x["lifecycle"]=="closed" and x["completion"]==completion for x in sessions)
        completed,partial,missed=(closed(x) for x in ("completed","partial","missed"))
        unresolved=len(sessions)-completed-partial-missed
        if unresolved<0:raise ValueError("session partition")
        calendar.append(dict(date=day,coverage="assigned-sessions" if sessions else "no-assigned-session",assignedSessions=len(sessions),completedSessions=completed,partialSessions=partial,missedSessions=missed,unresolvedSessions=unresolved,completedAttemptHeads=sum(x["status"]=="completed" for x in heads),recordedAttemptHeads=len(heads)))
    fields=("assignedSessions","completedSessions","partialSessions","missedSessions","unresolvedSessions","completedAttemptHeads","recordedAttemptHeads")
    totals={k:sum(d[k] for d in calendar) for k in fields}
    # Native rows lack qualified comparable calendar dates; do not allocate visits to periods.
    native=[dict(family=x["family"],periodCompletedVisits=None,coverage="date-mapping-not-qualified") for x in base["native"]]
    return dict(status="fixture-training-period",scope=base["scope"],generation=base["generation"],revision=base["revision"],digest=base["digest"],build=base["build"],startDate=start.isoformat(),endDate=end_date,days=days,calendar=calendar,advanced=totals,native=native,allProgramWorkoutTotal=None,pendingIncluded=False,trainingAuthorized=False,writeAuthorized=False,releaseAdmission=False)
