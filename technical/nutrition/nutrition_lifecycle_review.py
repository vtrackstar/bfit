"""Fictional metadata-only extension of the existing account inventory review.
No database, discovery, access revocation, deletion, export or provider operation.
The existing account-deletion authority must admit classes and surfaces explicitly.
"""
import hashlib
import json
import re

BASE_SYSTEMS={"training-sync","local-device","provider-auth","stripe","forms","mail","drive","backup"}
# These are coverage obligations, not new storage services.
SURFACES={
    "nutrition-local":{"nutrition-records","nutrition-preferences"},
    "nutrition-sync":{"nutrition-records","nutrition-preferences"},
    "nutrition-backup":{"nutrition-backup"},
    "nutrition-coach-sharing":{"nutrition-sharing"},
    "nutrition-reminders":{"nutrition-reminders"},
}
NUTRITION_CLASSES=set().union(*SURFACES.values())
OWN_EXPORT_CANDIDATES={"nutrition-records","nutrition-preferences"}
BASE_CLASSES={"questionnaire","training","footage","feedback","financial","delivery","consent","backup"}
STATES={"verified-empty","verified-reviewed","unresolved"}
FIELDS={"id","owner","tenant","class","ended","hold","needed","verified","version","recipientScope"}
def ident(x):return isinstance(x,str) and re.fullmatch(r"fixture-[a-z0-9-]{1,55}",x) is not None
def exact(x,keys):return isinstance(x,dict) and set(x)==set(keys)
def rev(x):return type(x) is int and 0<=x<=2**53-1
def denied(reason):
    return dict(status="review-required",reason=reason,execute=False,deleted=False,exported=False,accessFenced=False,releaseAdmission=False)
def review_nutrition_lifecycle(*,context,coverage,inventory,nutrition_coverage,nutrition_inventory,as_of,privacy_review):
    """Trusted fictional metadata only. Missing subsystem evidence never means empty.
    Output counts/digest only; actual shared review/fence remains separate.
    """
    try:
        if not isinstance(context,dict) or not all(ident(context.get(k)) for k in ("owner","tenant","actor")) or context.get("role")!="operator" or context.get("verified") is not True or context.get("fresh") is not True or context.get("fictional") is not True or context.get("deletionPending") is not True or context.get("accountFenced") is not False or not all(rev(context.get(k)) for k in ("controlRevision","inventoryRevision")) or not callable(privacy_review):
            return denied("fresh operator review required")
        owner,tenant=context["owner"],context["tenant"]
        if not exact(coverage,BASE_SYSTEMS) or not exact(nutrition_coverage,SURFACES) or any(v not in STATES for v in [*coverage.values(),*nutrition_coverage.values()]):
            return denied("complete subsystem coverage required")
        if not isinstance(inventory,list) or not isinstance(nutrition_inventory,list) or len(inventory)+len(nutrition_inventory)>10000:
            return denied("inventory unavailable")
        combined=[];seen=set();counts={s:0 for s in SURFACES}
        for raw in inventory:
            if not exact(raw,FIELDS) or raw["class"] not in BASE_CLASSES or not ident(raw["id"]) or raw["id"] in seen:
                return denied("base inventory mismatch")
            seen.add(raw["id"]);combined.append(dict(raw))
        for raw in nutrition_inventory:
            if not exact(raw,FIELDS|{"surface"}) or raw["surface"] not in SURFACES or raw["class"] not in SURFACES[raw["surface"]] or not ident(raw["id"]) or raw["id"] in seen or raw["owner"]!=owner or raw["tenant"]!=tenant or raw["verified"] is not True:
                return denied("nutrition inventory mismatch")
            seen.add(raw["id"]);counts[raw["surface"]]+=1
            combined.append({k:v for k,v in raw.items() if k!="surface"})
        for surface,state in nutrition_coverage.items():
            if state=="verified-empty" and counts[surface]!=0 or state=="verified-reviewed" and counts[surface]==0:
                return denied("coverage contradicts inventory")
        # Reuse the existing privacy decision rules; caller supplies the explicitly extended
        # diagnostic reviewer. Do not misclassify nutrition as training to obtain approval.
        plan=privacy_review(dict(owner=owner,tenant=tenant,action="deletion",confirmed=True),dict(actor=owner,tenant=tenant,role="client",verified=True,fresh=True),combined,as_of)
        if plan.get("status")!="fictional-review-plan" or plan.get("execute") is not False or plan.get("releaseAdmission") is not False:
            return denied("shared privacy review required")
        items=plan.get("items")
        if not isinstance(items,list) or len(items)!=len(combined) or {i["id"] for i in items}!=seen:
            return denied("shared plan inventory mismatch")
        by_id={r["id"]:r for r in combined}
        for item in items:
            if item["class"]!=by_id[item["id"]]["class"] or item["version"]!=by_id[item["id"]]["version"]:
                return denied("shared plan version mismatch")
            record=by_id[item["id"]]
            if item["disposition"]=="review-deletion" and (record["hold"]!="none" or record["needed"]!="no" or record["recipientScope"]=="unknown"):
                return denied("shared plan would discard preserved evidence")
            if item["class"] in NUTRITION_CLASSES and item["reviewOn"] is not None:
                return denied("nutrition retention rule not admitted")
        blocked=any(v=="unresolved" for v in [*coverage.values(),*nutrition_coverage.values()]) or any(i["disposition"]!="review-deletion" for i in items)
        evidence=dict(owner=owner,tenant=tenant,controlRevision=context["controlRevision"],inventoryRevision=context["inventoryRevision"],coverage=coverage,nutritionCoverage=nutrition_coverage,inventory=inventory,nutritionInventory=nutrition_inventory,asOf=as_of)
        digest=hashlib.sha256(json.dumps(evidence,sort_keys=True,ensure_ascii=False,separators=(",",":")).encode()).hexdigest()
        return dict(status="review-blocked" if blocked else "metadata-ready-for-shared-review",nutritionCounts=counts,totalRecords=len(combined),preservedRecords=sum(i["disposition"]!="review-deletion" for i in items),evidenceDigest=digest,requiresSharedAdmission=True,execute=False,deleted=False,exported=False,accessFenced=False,releaseAdmission=False)
    except (ValueError,TypeError,KeyError,AttributeError,OverflowError):
        return denied("invalid lifecycle evidence")
