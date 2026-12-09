"""Structural milestone continuity for isolated durable transaction rehearsal.
This is necessary but NOT sufficient proof of programming correctness.
No database writes, runtime authorization, or provider integration.
"""
import json
from datetime import datetime
from .initial_nine_link_durable import require,hash_value
from .contracts import Hold

MILESTONE_KEYS=frozenset(("bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-pistol-squat-v1","bfit-first-5k-dev-v1"))

def equal(a,b):
    return hash_value(a)==hash_value(b)

def appended(a,b):
    require(isinstance(a,list) and isinstance(b,list) and len(b)==len(a)+1 and equal(a,b[:-1]),"exact prior history required")
    require(isinstance(b[-1],dict),"invalid appended workout")
    return b[-1]

def date(v):
    require(isinstance(v,str) and len(v)<=40,"workout timestamp required")
    try:
        d=datetime.fromisoformat(v.replace("Z","+00:00"))
        require(d.tzinfo is not None,"timezone required")
        return d
    except (ValueError,TypeError) as e:raise Hold("invalid workout timestamp") from e

def review_milestone_structure(old,new):
    a,b=dict(old),dict(new)
    require(len(a)==len(old)==len(b)==len(new)==9 and a.keys()==b.keys(),"exact nine-record inventory required")
    changed=[k for k in a if a[k]!=b[k]]
    require(len(changed)==1 and changed[0] in MILESTONE_KEYS,"one milestone change required")
    key=changed[0]
    try:
        x,y=json.loads(a[key]),json.loads(b[key])
        require(isinstance(x,dict) and isinstance(y,dict),"invalid milestone record")
        if key=="bfit-first-pushup-v1":
            require(not x.get("plan",{}).get("paused") and not y.get("plan",{}).get("paused") and not x.get("plan",{}).get("recheck") and not y.get("plan",{}).get("recheck"),"safety or recheck requires review")
            require(not x.get("plan",{}).get("milestone") and not y.get("plan",{}).get("milestone"),"achievement transition requires review")
            e=appended(x["history"],y["history"])
            require(e.get("pain")=="no" and e.get("changed") is False and e.get("recovery")=="ready" and equal(x.get("profile"),e.get("setup")) and equal(y.get("profile"),e.get("setup")) and equal(x["plan"]["targets"],e.get("targets")),"stable native setup required")
            require(date(e.get("date"))==date(y.get("entriesUpdatedAt")),"completion timestamp mismatch")
            require(not y.get("resumeFields") and y.get("draft") is None,"unfinished workout requires review")
            require(all(equal(x.get(k),y.get(k)) for k in set(x)|set(y) if k not in {"history","plan","entriesUpdatedAt","resumeFields","draft"}),"unrelated state changed")
        elif key=="bfit-first-pullup-v1":
            require(not any(s.get(k) for s in (x,y) for k in ("paused","recheck","milestone","singles","pending")),"separate milestone or safety review required")
            e=appended(x["history"],y["history"])
            date(e.get("date"))
            require(e.get("pain")=="no" and e.get("changed") is False and e.get("recovery")=="ready" and equal(x.get("profile"),e.get("profile")) and equal(y.get("profile"),e.get("profile")) and equal(x.get("targets"),e.get("targets")),"stable native setup required")
            require(equal(x.get("attempts"),y.get("attempts")) and equal(x.get("archivedDrafts"),y.get("archivedDrafts")) and not y.get("drafts",{}).get("workout"),"prior attempts or unfinished workout changed")
        elif key=="bfit-first-pistol-squat-v1":
            require(set(x)==set(y)=={"format","initialProfile","actions"} and x["format"]==y["format"]=="bfit-pistol-journal-v1" and equal(x["initialProfile"],y["initialProfile"]),"exact initial journal profile required")
            h,j=x["actions"],y["actions"]
            require(isinstance(h,list) and isinstance(j,list) and len(h)<len(j)<=5000 and equal(h,j[:len(h)]),"exact journal prefix required")
            tail=j[len(h):]
            require(3<=len(tail)<=22 and all(isinstance(v,dict) and set(v)=={"method","args"} and isinstance(v["args"],list) for v in tail),"bounded workout journal required")
            require([v["method"] for v in tail]==["begin"]+["logSet"]*(len(tail)-2)+["finish"],"only one complete workout action sequence allowed")
            start,end=tail[0]["args"],tail[-1]["args"]
            require(len(start)==4 and len(end)==2 and isinstance(start[0],str),"invalid workout boundary")
            datetime.strptime(start[0],"%Y-%m-%d")
            def normal_status(v):
                return isinstance(v,dict) and set(v)=={"left","right"} and all(isinstance(s,dict) and s.get("recovery")=="normal" and not any(s.get(k) for k in ("pain","unsure","urgent","emergency")) and s.get("safeExit") is True for s in v.values())
            require(normal_status(start[2]) and normal_status(end[0]),"normal bilateral status required")
            require(isinstance(start[3],dict) and not start[3].get("confirmReduced") and isinstance(end[1],dict) and not any(end[1].get(k) for k in ("savePartial","forceIncomplete")),"reduced or partial workout requires review")
            for v in tail[1:-1]:
                require(len(v["args"])==1 and isinstance(v["args"][0],dict),"invalid set action")
                r=v["args"][0]
                require(not any(r.get(k) for k in ("pain","unsure","urgent","emergency")) and r.get("quality")=="controlled","separate set safety review required")
            return dict(key=key,structureReviewed=True,nativeReplayRequired=True,writeAuthorized=False)
        else:
            require(isinstance(x.get("state"),dict) and isinstance(y.get("state"),dict) and x.get("version")==y.get("version")==1,"native running state required")
            require(all(s.get("active") is None and s.get("pending") is None and not s["state"].get("paused") and not s["state"].get("reentryNeeded") for s in (x,y)),"unfinished practice or safety review required")
            a_state,b_state=x["state"],y["state"]
            e=appended(a_state["history"],b_state["history"])
            day=e.get("day")
            require(type(day) is int and day>=0 and (not a_state["history"] or type(a_state["history"][-1].get("day")) is int and day>a_state["history"][-1]["day"]),"running chronology required")
            check=e.get("check")
            require(isinstance(check,dict) and check.get("recovery")=="normal" and check.get("symptoms")=="none" and type(e.get("completed")) is bool,"normal recovery evidence required")
            require(not any(s.get("returnEpoch") is not None or s.get("completion") or s.get("completed") for s in (a_state,b_state)),"return or achievement requires separate review")
            require(all(equal(x.get(k),y.get(k)) for k in set(x)|set(y) if k!="state"),"unrelated running record changed")
            return dict(key=key,structureReviewed=True,nativeReplayRequired=True,writeAuthorized=False)
        require(not x["history"] or date(e["date"])>date(x["history"][-1]["date"]),"workout chronology required")
        return dict(key=key,structureReviewed=True,nativeReplayRequired=True,writeAuthorized=False)
    except (ValueError,TypeError,KeyError,AttributeError) as e:
        raise Hold("invalid milestone structure") from e
