"""Read-only benchmark charts from pinned replay; no official records or prescriptions."""
from datetime import date,timedelta
from math import isfinite
from .advanced_shared_dashboard_fixture import project
from .nine_family_server_preflight import integer
def trends(anchor,events,*,end_date,days,replay,**kwargs):
    if type(days) is not int or days not in (7,28,90) or not isinstance(end_date,str):raise ValueError("window")
    end=date.fromisoformat(end_date)
    if end.isoformat()!=end_date or not 2000<=end.year<=2100:raise ValueError("date")
    start=(end-timedelta(days=days-1)).isoformat()
    captured=[]
    def capture(s,h):
        r=replay(s,h);captured.append(r);return r
    base=project(anchor,events,replay=capture,**kwargs)
    perf=captured[0]["performance"]
    if perf["status"]!="fixture-report" or perf["officialRecordCertified"] is not False or perf["trainingAuthorized"] is not False:raise ValueError("benchmark authority")
    units={"jump_mark":"m","elapsed":"s","load":"kg","reps":"repetitions","distance":"m","hold":"s"}
    out=[];seen=set()
    for series in perf["series"]:
        key=(series["protocol"],series["version"])
        metric=series["metric"]
        if key in seen or not integer(series["version"]) or series["version"]<1 or units.get(metric)!=series["unit"]:raise ValueError("series")
        seen.add(key);daily={};occurrences=set()
        direction="lower" if metric=="elapsed" else "higher"
        for p in series["history"]:
            d=p["date"];v=p["value"]
            if date.fromisoformat(d).isoformat()!=d or type(v) not in (int,float) or not isfinite(v) or v<=0 or p["occurrence"] in occurrences:raise ValueError("measurement")
            occurrences.add(p["occurrence"])
            if start<=d<=end_date:daily.setdefault(d,[]).append(v)
        best=min if direction=="lower" else max
        points=[dict(date=d,value=best(v),observations=len(v)) for d,v in sorted(daily.items())]
        out.append(dict(protocol=key[0],version=key[1],metric=metric,unit=series["unit"],context=series["context"],direction=direction,points=points,windowBest=best([x["value"] for x in points]) if points else None,validWindowCount=sum(x["observations"] for x in points),allHistoryPending=series["pendingCount"],allHistoryInvalid=series["invalidCount"]))
    return dict(status="fixture-progression",scope=base["scope"],generation=base["generation"],revision=base["revision"],digest=base["digest"],startDate=start,endDate=end_date,series=out,missingDays="no point; never zero",pendingIncluded=False,officialRecordCertified=False,trainingAuthorized=False,writeAuthorized=False,releaseAdmission=False)
