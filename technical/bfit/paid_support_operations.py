"""Read-only support enrollment and claim reconciliation against existing workbook.

Input snapshots must be privately matched to provider evidence by the owner.
No network, writes to the master, trigger install, or customer email.
"""
from collections import Counter
import json
from pathlib import Path
from datetime import datetime, date, time, timezone, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from .operations import workbook_records, ledger_row
from .paid_program_support import schedule_events, render_preview
from .customer_workbook_adapter import manifest_digest, review_bound_report


CATALOG = Path(__file__).resolve().parents[2] / "config" / "bfit-program-catalog.json"

def catalog_profile_review(catalog_id, profile_id, duration_weeks):
    """Catalog identity is separate from private Stripe service mapping.
    New programs remain excluded until independently released and catalogued.
    """
    catalog = json.loads(CATALOG.read_text(encoding="utf-8"))
    matches = [(p["id"],g["weeks"]) for g in catalog["groups"] for p in g["items"]
               if p["id"] == catalog_id]
    return len(matches) == 1 and matches[0] == (profile_id,duration_weeks)


def order_index(records):
    """Keep duplicate order/payment references visible rather than picking a winner."""
    rows=list(records)
    order_counts=Counter((c.get("Order ID") or "").strip() for _,c,_ in rows)
    ref_counts=Counter((c.get("Stripe reference") or "").strip() for _,c,_ in rows)
    result={}
    for number,c,epoch in rows:
        oid=(c.get("Order ID") or "").strip()
        ref=(c.get("Stripe reference") or "").strip()
        if not oid:
            continue
        if order_counts[oid]!=1 or not ref or ref_counts[ref]!=1:
            result[oid]={"hold":"duplicate_or_missing_identity"}
            continue
        try:
            r=ledger_row(number,c,epoch)
        except (ValueError,ArithmeticError):
            result[oid]={"hold":"invalid_ledger_row"}
            continue
        result[oid]={"order_id":r[1],"buyer_id":r[2],"service_id":r[3],"payment_ref":r[4],
                     "verified":r[5],"paid_date":r[6],"gross_cents":r[7],"refund_cents":r[8],
                     "delivered_date":r[14],"status":r[16],"billing_type":r[21],"disputed":bool(r[22])}
    return result


def read_private_orders(path):
    return order_index(workbook_records(path))


def enrollment_review(order, evidence, *, now):
    """Fresh provider evidence plus confirmed delivered plan; no inferred start."""
    def hold(reason):
        return {"status":"held","reason":reason,"events":[],"send_allowed":False}
    if not order or order.get("hold") or not isinstance(evidence,dict):
        return hold("unmatched_or_conflicting_order")
    if order.get("billing_type")!="One-time":
        return hold("ineligible_or_unknown_billing_type")
    if not isinstance(now,datetime) or now.utcoffset() is None:
        return hold("invalid_review_time")
    required=("order_id","buyer_id","service_id","payment_ref")
    if any(not order.get(k) or order[k]!=evidence.get(k) for k in required):
        return hold("order_identity_mismatch")
    if (order.get("verified") is not True or order.get("disputed") or
        type(order.get("gross_cents")) is not int or order["gross_cents"]<=0 or
        order.get("refund_cents")!=0 or evidence.get("payment_state")!="paid" or
        evidence.get("gross_cents")!=order["gross_cents"] or
        evidence.get("currency")!="usd" or evidence.get("livemode") is not True or
        evidence.get("refund_cents")!=0 or evidence.get("disputed") is not False):
        return hold("payment_not_reconciled")
    if (order.get("status")!="Delivered" or not order.get("delivered_date")
        or evidence.get("eligible_service") is not True or evidence.get("recipient_verified") is not True
        or evidence.get("plan_verified") is not True or evidence.get("start_confirmed") is not True
        or evidence.get("sequence_approved") is not True
        or evidence.get("service_catalog_mapping_verified") is not True):
        return hold("delivery_or_approval_missing")
    if evidence.get("support_opt_out") is not False or evidence.get("paused") is not False or evidence.get("safety_hold") is not False:
        return hold("opt_out_pause_or_safety_hold")
    try:
        checked=datetime.fromisoformat(evidence["verified_at"].replace("Z","+00:00"))
        if checked.utcoffset() is None or not timedelta(0)<=now-checked<=timedelta(minutes=15):
            return hold("stale_provider_evidence")
        start=date.fromisoformat(evidence["start_date"])
        delivered=date.fromisoformat(order["delivered_date"])
        paid=date.fromisoformat(order["paid_date"])
        tz=ZoneInfo(evidence.get("timezone") or "America/New_York")
        if not paid<=delivered<=start or delivered>now.astimezone(tz).date():
            return hold("inconsistent_dates")
        if not catalog_profile_review(evidence.get("catalog_id"),evidence.get("profile_id"),
                                      evidence.get("duration_weeks")):
            return hold("catalog_profile_duration_mismatch")
        events=schedule_events(start,evidence["duration_weeks"],order_id=order["order_id"],
                               sequence_instance_id=evidence["sequence_instance_id"])
        for event in events:
            local=date.fromisoformat(event["due_local_date"])
            due=datetime.combine(local,time(10),tzinfo=tz)
            event["due_at_utc"]=due.astimezone(timezone.utc).isoformat()
            # Validate the versioned profile, but never return a live send action.
            preview=render_preview(evidence["profile_id"],evidence["duration_weeks"],event["week"])
            event["subject_preview"]=preview["subject"]
            event["send_allowed"]=False
    except (KeyError,ValueError,TypeError,OverflowError,ZoneInfoNotFoundError):
        return hold("invalid_schedule_or_profile")
    return {"status":"ready_for_owner_review","events":events,"send_allowed":False}


def claim_review(order, claim, manifest, raw_report, *, expected_digest, as_of,
                 approved_adaptations=(),approved_partial_work=None,partial_policy_approved=False):
    """Form counts are informational. Match against actual plan and verified purchase."""
    def hold(reason):
        return {"status":"needs_clarification","issues":[reason],"coupon_authorized":False}
    if not order or order.get("hold") or not isinstance(claim,dict) or not isinstance(manifest,dict) or any(
            not order.get(k) or claim.get(k)!=order[k]
            for k in ("order_id","buyer_id","service_id","payment_ref")):
        return hold("unmatched_order")
    if (order.get("verified") is not True or order.get("disputed") is not False or order.get("refund_cents")!=0
        or order.get("billing_type")!="One-time" or type(order.get("gross_cents")) is not int or order["gross_cents"]<=0
        or claim.get("gross_cents")!=order["gross_cents"] or claim.get("payment_state")!="paid"
        or claim.get("livemode") is not True or claim.get("currency")!="usd"
        or claim.get("refund_cents")!=0 or claim.get("disputed") is not False
        or claim.get("safety_hold") is not False
        or order.get("status")!="Delivered" or not order.get("delivered_date")
        or claim.get("paid_rechecked") is not True or claim.get("eligible_service") is not True
        or claim.get("purchase_email_matched") is not True or claim.get("attested") is not True
        or claim.get("plan_instance_id")!=manifest.get("plan_instance_id")
        or claim.get("plan_version")!=manifest.get("plan_version")):
        return hold("unverified_claim_evidence")
    try:
        delivered=date.fromisoformat(order["delivered_date"])
        paid=date.fromisoformat(order["paid_date"])
        if type(as_of) is not date or not paid<=delivered<=as_of:
            return hold("invalid_delivery_date")
    except (ValueError,TypeError,KeyError):
        return hold("invalid_delivery_date")
    result=review_bound_report(raw_report,manifest,expected_digest=expected_digest,
                               as_of=as_of,order_matched=True,approved_adaptations=approved_adaptations,
                               approved_partial_work=approved_partial_work,partial_policy_approved=partial_policy_approved,
                               earliest_training_date=delivered)
    return result  # optional feedback and self-reported totals never determine eligibility


def prepare_dispatch_review(order, evidence, manifest, *, expected_digest, now, existing_events=()):
    """Bridge approved private delivery evidence to the existing Apps Script dry run.

    No writes, no live authorization. The digest and identity must originate in
    the privately matched order record, not a submitted report. Existing event
    states must be supplied from the approved claim/receipt authority.
    """
    def hold(reason):
        return {"status":"held","reason":reason,"events":[],"enrollments":[],"send_allowed":False}
    review=enrollment_review(order,evidence,now=now)
    if review["status"]!="ready_for_owner_review":
        return hold(review["reason"])
    if not isinstance(manifest,dict) or not isinstance(expected_digest,str) or len(expected_digest)!=64:
        return hold("missing_delivered_manifest")
    try:
        if (manifest_digest(manifest)!=expected_digest or
            any(not isinstance(manifest.get(k),str) or not manifest[k].strip() or manifest[k]!=evidence.get(k)
                for k in ("plan_id","plan_version","plan_instance_id")) or
            evidence.get("approved_manifest_digest")!=expected_digest or
            evidence.get("delivery_binding_verified") is not True or
            evidence.get("event_inventory_complete") is not True):
            return hold("unverified_delivery_binding")
        sessions=manifest["sessions"]
        if (not isinstance(sessions,list) or not sessions or
            any(not isinstance(s,dict) or not isinstance(s.get("session_id"),str) or not s["session_id"].strip()
                or type(s.get("required")) is not bool or type(s.get("planned_week")) is not int for s in sessions) or
            len({s["session_id"] for s in sessions})!=len(sessions) or
            {s["planned_week"] for s in sessions if s["required"]}!=set(range(1,evidence["duration_weeks"]+1))):
            return hold("invalid_delivered_schedule")
        start=datetime.combine(date.fromisoformat(evidence["start_date"]),time.min,
                               tzinfo=ZoneInfo(evidence.get("timezone") or "America/New_York"))
        oid=order["order_id"]; seq=evidence["sequence_instance_id"]
        states={}
        for e in existing_events:
            if e["order_id"]!=oid: continue
            if e["sequence_instance_id"]!=seq:
                return hold("prior_sequence_requires_reconciliation")
            key=(e["kind"],e["week_index"])
            if key in states or e["state"] not in ("queued","reserved","sent","uncertain","suppressed"):
                return hold("conflicting_event_inventory")
            states[key]=e["state"]
        events=[]
        valid_keys={(e["kind"],e["week"]) for e in review["events"]}
        if set(states)-valid_keys:
            return hold("conflicting_event_inventory")
        for e in review["events"]:
            key=(e["kind"],e["week"])
            events.append({"order_id":oid,"sequence_instance_id":seq,"kind":key[0],
                           "week_index":key[1],"due_at_utc":e["due_at_utc"],
                           "state":states.get(key,"queued"),
                           "copy_approved":evidence.get("copy_approved") is True,
                           "links_verified":evidence.get("links_verified") is True,
                           "promotional":False,"send_allowed":False})
        enrollment={"order_id":oid,"sequence_instance_id":seq,"payment_state":"paid","eligible":True,
                    "recipient_verified":True,"delivered":True,"start_confirmed":True,
                    "support_opt_out":False,"paused":False,"safety_hold":False,"verified_at":evidence["verified_at"],
                    "start_at_utc":start.astimezone(timezone.utc).isoformat(),"duration_weeks":evidence["duration_weeks"],
                    "sequence_approved":True}
    except (KeyError,TypeError,ValueError,OverflowError,ZoneInfoNotFoundError):
        return hold("invalid_dispatch_evidence")
    return {"status":"ready_for_dry_run","events":events,"enrollments":[enrollment],"send_allowed":False}
