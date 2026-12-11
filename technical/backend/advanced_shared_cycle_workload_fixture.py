"""Review-only cycle workload seam. No cross-unit totals, workload advice or write authority."""
from datetime import date,timedelta
from math import isfinite
from .advanced_shared_dashboard_fixture import project
from .advanced_shared_recovery_fixture import recover
from .nine_family_server_preflight import integer

def cycle_workload(anchor,events,*,cycle_id,replay,replay_day,**kwargs):
    captured=[]
    def capture(s,h):
        r=replay(s,h);captured.append(r);return r
    base=project(anchor,events,replay=capture,**kwargs)
    a=recover(anchor,events,trusted_head=kwargs["trusted_head"],trusted_chain=kwargs["trusted_chain"])
    p=captured[0]["program"]["plan"]
    matches=[c for c in p["cycles"] if c["id"]==cycle_id]
    if len(matches)!=1:raise ValueError("cycle")
    c=matches[0];start=date.fromisoformat(c["start"]);end=date.fromisoformat(c["end"])
    days=(end-start).days+1
    if not 1<=days<=28:raise ValueError("cycle bound")
    assigned={s["date"] for s in captured[0]["ledger"]["sessions"]}
    out=[]
    for i in range(days):
        d=(start+timedelta(days=i)).isoformat()
        if d not in assigned:
            out.append(dict(date=d,coverage="no-assigned-session",metrics=[]));continue
        r=replay_day(a["scope"],a["advanced"],d)
        if r.get("status")!="fixture-workspace-report" or r.get("scope")!=a["scope"] or r.get("version")!=len(a["advanced"]) or r.get("trainingAuthorized") is not False or r["day"]["date"]!=d:raise ValueError("day scope")
        w=r["day"]["workload"]
        if w["status"]!="fixture-projection" or w["from"]!=d or w["to"]!=d or w["trainingAuthorized"] is not False:raise ValueError("workload")
        metrics=[]
        for m in w["metrics"]:
            keys=("measure","unit","context","role","protocol","basis","kind","planned","actualKnownSubtotal","actualCompleteTotal","coverage","extraKnownSubtotal","extraCompleteTotal","extraCoverage","precisionHeldRows")
            q={k:m[k] for k in keys}
            for k in ("planned","actualKnownSubtotal","actualCompleteTotal","extraKnownSubtotal","extraCompleteTotal"):
                v=q[k]
                if v is not None and (type(v) not in (int,float) or not isfinite(v) or v<0):raise ValueError("quantity")
            if not integer(q["precisionHeldRows"]):raise ValueError("precision")
            metrics.append(q)
        out.append(dict(date=d,coverage="reviewed-assignment",prescriptionRevision=w["revision"],metrics=metrics))
    return dict(status="fixture-cycle-workload",scope=base["scope"],generation=base["generation"],revision=base["revision"],digest=base["digest"],cycle=c,days=out,universalWorkloadTotal=None,pendingIncluded=False,trainingAuthorized=False,writeAuthorized=False,releaseAdmission=False)
