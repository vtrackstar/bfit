"""CI-only cohort activity contract. No telemetry, personal wellness, commerce or live export."""
from datetime import date,timedelta
from .nine_family_server_preflight import exact,integer,hex_digest,ident,raw_digest
from .advanced_shared_period_fixture import period
MIN_COHORT=10
FIELDS=("assignedSessions","completedSessions","partialSessions","missedSessions","unresolvedSessions","completedAttemptHeads","recordedAttemptHeads")
def contribution(anchor,events,*,end_date,days,replay,**kwargs):
    p=period(anchor,events,end_date=end_date,days=days,replay=replay,**kwargs)
    # Individual contribution stays inside trusted aggregation, never exported.
    return dict(scope=p["scope"],generation=p["generation"],revision=p["revision"],digest=p["digest"],startDate=p["startDate"],endDate=p["endDate"],days=days,advanced=p["advanced"],participated=any(d["completedSessions"] or d["partialSessions"] or d["completedAttemptHeads"] for d in p["calendar"]),pendingIncluded=False)
def aggregate(contributions,*,trusted_inventory,tenant,end_date,days,fictional=False):
    if fictional is not True or not ident(tenant) or type(days) is not int or days not in (7,28) or not isinstance(contributions,list) or len(contributions)>1000 or not isinstance(trusted_inventory,list) or len(trusted_inventory)!=len(contributions):raise ValueError("cohort boundary")
    end=date.fromisoformat(end_date)
    if end.isoformat()!=end_date or not 2000<=end.year<=2100:raise ValueError("date")
    start=(end-timedelta(days=days-1)).isoformat()
    expected={}
    for i in trusted_inventory:
        if not exact(i,("subject","generation","revision","digest","analyticsConsent","active")) or not ident(i["subject"]) or i["subject"] in expected or not integer(i["generation"]) or not integer(i["revision"]) or not hex_digest(i["digest"]) or i["analyticsConsent"] is not True or i["active"] is not True:raise ValueError("inventory")
        expected[i["subject"]]=i
    seen=set();totals={k:0 for k in FIELDS};active=0
    for c in contributions:
        if not exact(c,("scope","generation","revision","digest","startDate","endDate","days","advanced","participated","pendingIncluded")) or not exact(c["scope"],("tenant","subject","epoch")) or c["scope"]["tenant"]!=tenant or c["scope"]["epoch"]!=1 or c["scope"]["subject"] in seen or c["startDate"]!=start or c["endDate"]!=end_date or c["days"]!=days or c["pendingIncluded"] is not False or type(c["participated"]) is not bool:raise ValueError("contribution")
        sub=c["scope"]["subject"];i=expected.get(sub)
        if i is None or any(c[k]!=i[k] for k in ("generation","revision","digest")):raise ValueError("stale or foreign contribution")
        seen.add(sub);v=c["advanced"]
        if not exact(v,FIELDS) or any(not integer(v[k]) for k in FIELDS) or v["assignedSessions"]!=sum(v[k] for k in ("completedSessions","partialSessions","missedSessions","unresolvedSessions")) or v["completedAttemptHeads"]>v["recordedAttemptHeads"]:raise ValueError("count")
        if c["participated"]!=bool(v["completedSessions"] or v["partialSessions"] or v["completedAttemptHeads"]):raise ValueError("participation")
        active+=c["participated"]
        for k in FIELDS:totals[k]+=v[k]
    if seen!=set(expected):raise ValueError("coverage")
    # Conservative suppression of the entire cohort if either active/inactive nonzero cell is small.
    # Not an anonymity guarantee: production also needs fixed cohorts, query controls, consent and policy review.
    n=len(seen);suppressed=n<MIN_COHORT or any(0<x<MIN_COHORT for x in (active,n-active))
    return dict(status="fixture-business-aggregate",metricVersion=1,startDate=start,endDate=end_date,days=days,suppressed=suppressed,eligibleMembers=None if suppressed else n,activeTrainingMembers=None if suppressed else active,advanced=None if suppressed else {k:totals[k] for k in ("assignedSessions","completedSessions","partialSessions","missedSessions","unresolvedSessions")},completionRate=None if suppressed or not totals["assignedSessions"] else round(totals["completedSessions"]/totals["assignedSessions"],4),allProgramWorkoutTotal=None,programCompletionRate=None,retentionRate=None,pendingIncluded=False,exportAuthorized=False,releaseAdmission=False)
