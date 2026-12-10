"""Read-only assigned workout navigation seam, not an active writer."""
from .advanced_shared_dashboard_fixture import project
from .advanced_shared_insights_fixture import previous
from .advanced_shared_recovery_fixture import recover

def workout_view(anchor,events,*,date,replay,replay_day,**kwargs):
    base=project(anchor,events,replay=replay,**kwargs)
    a=recover(anchor,events,trusted_head=kwargs["trusted_head"],trusted_chain=kwargs["trusted_chain"])
    r=replay_day(a["scope"],a["advanced"],date)
    if r.get("status")!="fixture-workspace-report" or r.get("scope")!=a["scope"] or r.get("version")!=len(a["advanced"]) or r.get("trainingAuthorized") is not False or r["day"]["date"]!=date:raise ValueError("workout scope")
    w=r["day"]["workout"]
    if w["status"]!="fixture-execution-view" or w["date"]!=date:raise ValueError("assignment required")
    sessions=[]
    for s in w["sessions"]:
        lines=[]
        for l in s["lines"]:
            p=previous(anchor,events,replay=replay,protocol=l["protocol"],basis=l["basis"],kind=l["kind"],before_date=date,**kwargs)
            lines.append(dict(id=l["id"],raw=l["raw"],bouts=l["bouts"],kind=l["kind"],protocol=l["protocol"],fields=l["loggingFields"],recordedBouts=len(l["attempts"]),previousDate=p["date"],previousAttempts=p["attempts"]))
        sessions.append(dict(id=s["id"],kind=s["kind"],lifecycle=s["status"]["lifecycle"],completion=s["status"]["completion"],lines=lines))
    return dict(status="fixture-workout-preview",scope=base["scope"],generation=base["generation"],revision=base["revision"],digest=base["digest"],date=date,sessions=sessions,paused=date in r["paused"],writeAuthorized=False,trainingAuthorized=False,releaseAdmission=False)
