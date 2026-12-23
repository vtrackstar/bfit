"""Synthetic private plan metadata only. Never returns a file, URL, prescription or training entitlement."""
import json,re
from datetime import date
from .private_http import exact,strict_object,token
from .contracts import Hold
ID=re.compile(r"fixture-[a-z0-9][a-z0-9-]{0,62}\Z")
def ident(v):return isinstance(v,str) and ID.fullmatch(v) is not None
def day(v):
    if not isinstance(v,str) or date.fromisoformat(v).isoformat()!=v:raise ValueError("date")
    return v
def parse_reference(raw):
    keys=("schema","kind","planId","instanceId","revision","parentRevision","adapter")
    if not isinstance(raw,str) or len(raw)>2048:raise ValueError("reference")
    r=json.loads(raw,object_pairs_hook=strict_object)
    if not exact(r,keys) or type(r["schema"]) is not int or r["schema"]!=1 or r["kind"]!="personalized" or r["adapter"]!="fixture-personalized-adapter" or not all(ident(r[k]) for k in ("planId","instanceId","revision")) or not (r["parentRevision"] is None or ident(r["parentRevision"])) or r["parentRevision"]==r["revision"]:raise ValueError("reference")
    normalized={k:r[k] for k in keys}
    if json.dumps(normalized,separators=(",",":"))!=raw:raise ValueError("canonical reference")
    return normalized
def plan_metadata(identity,order_id,e):
    try:
        tenant,owner=identity["tenant"],identity["actor"]
        if not all(ident(x) for x in (tenant,owner,order_id)) or identity["role"]!="client" or not all(identity.get(k) is True for k in ("verified","fresh","online")):raise ValueError("identity")
        r=parse_reference(e["rawReference"])
        catalog,order,payment,intake,approval,delivery=(e[k] for k in ("catalog","order","payment","intake","approval","delivery"))
        for x in (order,payment,intake,approval,delivery):
            if any(x.get(k)!=v for k,v in (("tenant",tenant),("owner",owner),("order",order_id))):raise ValueError("binding")
        if not all(ident(order[k]) for k in ("service","terms","quote","case","intakeVersion")) or order["accepted"] is not True or order["status"]!="accepted" or type(order["total"]) is not int or not 0<order["total"]<=100000000 or order["currency"]!="USD":raise ValueError("order")
        if not all(catalog[k] is True for k in ("verified","fresh","admitted")) or catalog["service"]!=order["service"] or catalog["kind"]!="personalized" or not ident(catalog["mappingRevision"]):raise ValueError("catalog")
        if payment["provider"]!="stripe" or not all(payment[k] is True for k in ("verified","fresh","uniqueOrder")) or not ident(payment["reference"]) or payment["status"]!="paid" or payment["quote"]!=order["quote"] or type(payment["amount"]) is not int or payment["amount"]!=order["total"] or payment["currency"]!=order["currency"] or payment["refund"]!="none" or payment["dispute"]!="none" or day(payment["paidDay"])<day(order["acceptedDay"]):raise ValueError("payment")
        if intake["case"]!=order["case"] or intake["version"]!=order["intakeVersion"] or intake["accepted"] is not True or intake["safety"]!="clear":raise ValueError("intake")
        if approval["case"]!=intake["case"] or approval["intakeVersion"]!=intake["version"] or approval["service"]!=order["service"] or approval["terms"]!=order["terms"] or approval["humanApproved"] is not True or approval["verified"] is not True or not ident(approval["approvalId"]) or json.dumps(approval["reference"],separators=(",",":"))!=e["rawReference"] or not token(approval["snapshotHash"]) or day(approval["approvedDay"])<max(day(intake["acceptedDay"]),day(payment["paidDay"])):raise ValueError("approval")
        if not all(delivery[k] is True for k in ("verified","fresh","restricted","isolatedCopy","readback")) or delivery["recipient"]!=owner or delivery["publicOrigin"] is not False or delivery["privateCache"] is not False or delivery["right"]!="verified" or not ident(delivery["record"]) or json.dumps(delivery["reference"],separators=(",",":"))!=e["rawReference"] or delivery["snapshotHash"]!=approval["snapshotHash"] or delivery["approvalId"]!=approval["approvalId"] or day(delivery["deliveredDay"])<day(approval["approvedDay"]):raise ValueError("delivery")
        return dict(status="fictional-reference-eligible",reference=r,approval=approval["approvalId"],snapshotHash=approval["snapshotHash"],terms=order["terms"],mappingRevision=catalog["mappingRevision"],releaseAdmission=False,deliveryEnabled=False)
    except (KeyError,TypeError,ValueError,AttributeError):raise Hold("private_plan_review")
