"""Read-only fictional recovery projection. Never a readiness or medical assessment."""
from datetime import date,timedelta
from math import isfinite
from .advanced_shared_dashboard_fixture import project
from .nine_family_server_preflight import exact,integer

def recovery_trends(anchor,events,*,end_date,days,replay,**kwargs):
    if type(days) is not int or days not in (7,28) or not isinstance(end_date,str):raise ValueError("window")
    end=date.fromisoformat(end_date)
    if end.isoformat()!=end_date or not 2000<=end.year<=2100:raise ValueError("date")
    start=(end-timedelta(days=days-1)).isoformat()
    captured=[]
    def capture(s,h):
        report=replay(s,h);captured.append(report);return report
    base=project(anchor,events,replay=capture,**kwargs)
    records=captured[0]["recovery"]
    if not isinstance(records,list) or len(records)>1000:raise ValueError("recovery bounds")
    rows=[];seen=set()
    for r in records:
        if not exact(r,("date","sleep","fatigue","soreness","revision")) or not integer(r["revision"]) or r["revision"]<1:raise ValueError("record")
        d=r["date"]
        if date.fromisoformat(d).isoformat()!=d or d in seen:raise ValueError("date or duplicate")
        seen.add(d)
        sleep=r["sleep"]
        if sleep is not None and (type(sleep) not in (int,float) or not isfinite(sleep) or not 0<=sleep<=24):raise ValueError("sleep")
        if any(r[k] is not None and (type(r[k]) is not int or not 1<=r[k]<=5) for k in ("fatigue","soreness")) or all(r[k] is None for k in ("sleep","fatigue","soreness")):raise ValueError("rating")
        if start<=d<=end_date:rows.append(r)
    series=[]
    for key,unit in (("sleep","hours"),("fatigue","rating 1-5"),("soreness","rating 1-5")):
        points=[dict(date=r["date"],value=r[key]) for r in sorted(rows,key=lambda r:r["date"]) if r[key] is not None]
        series.append(dict(metric=key,unit=unit,points=points,reportedDays=len(points),unreportedDays=days-len(points),mean=round(sum(p["value"] for p in points)/len(points),2) if points and key=="sleep" else None))
    return dict(status="fixture-recovery-trends",scope=base["scope"],generation=base["generation"],revision=base["revision"],digest=base["digest"],startDate=start,endDate=end_date,days=days,series=series,optional=True,readinessScore=None,pendingIncluded=False,trainingAuthorized=False,writeAuthorized=False,releaseAdmission=False)
