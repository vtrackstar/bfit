"""Synthetic privacy review and consent projection. Never deletes, exports or transmits actual records."""
from datetime import date,timedelta
from .private_http import ident,exact

CLASSES={"questionnaire","training","footage","feedback","financial","delivery","consent","backup"}
OWN_EXPORT={"questionnaire","training","feedback"}
def day(v):
    if not isinstance(v,str):raise ValueError("invalid date")
    d=date.fromisoformat(v)
    if d.isoformat()!=v:raise ValueError("noncanonical date")
    return d
def hold(reason):return {"status":"review","reason":reason,"execute":False,"releaseAdmission":False}
def privacy_review(request,identity,records,as_of):
    """Only server-resolved, fictional metadata; no actual legal judgment or automatic retention deadline."""
    try:
        if not exact(request,["owner","tenant","action","confirmed"]) or not ident(request["owner"]) or not ident(request["tenant"]) or request["action"] not in ("access","export","correction","deletion","retention-review") or request["confirmed"] is not True:return hold("invalid request")
        if not isinstance(identity,dict) or identity.get("verified") is not True or identity.get("fresh") is not True or identity.get("tenant")!=request["tenant"]:return hold("identity unavailable")
        action=request["action"]
        if action=="retention-review":
            if identity.get("role")!="coach" or not ident(identity.get("actor")) or request["owner"] not in identity.get("assignedClients",[]):return hold("assigned reviewer required")
        elif identity.get("role")!="client" or identity.get("actor")!=request["owner"]:return hold("owner required")
        now=day(as_of);seen=set();items=[]
        if not isinstance(records,list) or len(records)>10000:return hold("record inventory unavailable")
        for r in records:
            if not exact(r,["id","owner","tenant","class","ended","hold","needed","verified","version","recipientScope"]) or not ident(r["id"]) or r["id"] in seen or r["owner"]!=request["owner"] or r["tenant"]!=request["tenant"] or r["class"] not in CLASSES or not ident(r["version"]) or r["verified"] is not True or r["hold"] not in ("none","dispute","legal","unknown") or r["needed"] not in ("yes","no","unknown") or r["recipientScope"] not in ("owner","restricted","unknown"):return hold("inventory reconciliation required")
            seen.add(r["id"]);ended=day(r["ended"]) if r["ended"] is not None else None
            # Published v3 says REVIEW identifiable questionnaire/training records 90 days after training ends.
            # Not automatic destruction; no invented footage/financial/backup deadline.
            due=ended+timedelta(days=90) if ended is not None and r["class"] in ("questionnaire","training") else None
            review_due=due is not None and now>=due
            if action in ("access","export"):
                # An explicit own export candidate is not the full access-right response or disclosure.
                disposition="prepare-owner-review" if r["class"] in OWN_EXPORT and r["recipientScope"]=="owner" else "manual-access-review"
            elif action=="correction":disposition="review-correction"
            elif r["hold"]!="none" or r["needed"]!="no" or r["recipientScope"]=="unknown":disposition="preserve-review"
            elif action=="deletion":disposition="review-deletion"
            elif review_due:disposition="review-retention"
            else:disposition="review-policy" if due is None else "not-yet-due"
            items.append({"id":r["id"],"class":r["class"],"version":r["version"],"reviewOn":due.isoformat() if due else None,"disposition":disposition})
        return {"status":"fictional-review-plan","items":items,"execute":False,"exported":False,"deleted":False,"releaseAdmission":False}
    except (ValueError,TypeError,KeyError,OverflowError):return hold("invalid record evidence")

def project_share(source,selection,confirmation):
    """Server source stays server-side. Only explicitly consented fields are eligible for a separate private payload."""
    try:
        if not exact(source,["owner","tenant","revision","recipient","fields"]) or not all(ident(source[k]) for k in ("owner","tenant","revision","recipient")) or not exact(source["fields"],["session-count","planned-session-count","training-minutes"]):return hold("source invalid")
        for v in source["fields"].values():
            if v is not None and (type(v) is not int or v<0 or v>100000):return hold("source metric invalid")
        if not isinstance(selection,list) or not selection or len(set(selection))!=len(selection) or any(k not in source["fields"] for k in selection):return hold("selection invalid")
        payload={k:source["fields"][k] for k in selection}
        expected={"owner":source["owner"],"tenant":source["tenant"],"revision":source["revision"],"recipient":source["recipient"],"fields":payload,"consent":True}
        if not exact(confirmation,expected) or confirmation!=expected or confirmation["consent"] is not True or any(type(confirmation["fields"][k]) is not type(v) for k,v in payload.items()):return hold("exact preview and consent required")
        return {"status":"fictional-share-projection","payload":expected,"sent":False,"releaseAdmission":False}
    except (ValueError,TypeError,KeyError):return hold("invalid share evidence")
