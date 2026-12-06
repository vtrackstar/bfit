"""Draft paid-program rules: pure Python, no provider calls, no live authorization.

This module is a staging reference for adapters, not a workout tracker UI or
a production scheduler. Do not give it customer data in public CI.
"""
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from collections import Counter
from pathlib import Path
import json
import csv
import io
import unicodedata

LIBRARY = Path(__file__).resolve().parents[1] / "scaling" / "weekly-program-message-library.json"
DURATIONS = (4, 8, 12)
STATUSES = ("not_started", "missed", "completed", "adapted", "interrupted", "partial", "incomplete")
SOURCES = ("native", "historical", "paper", "import")
CSV_HEADER = ("session_id", "planned_week", "planned_day", "required", "status",
              "completed_on", "recorded_at", "updated_at", "entry_source",
              "timestamp_provenance", "notes")


@dataclass(frozen=True)
class Session:
    session_id: str
    required: bool = True
    working_sets: tuple = ()


@dataclass(frozen=True)
class Entry:
    session_id: str
    status: str
    completed_on: date | None = None
    entry_source: str = "native"
    adaptation_reviewed: bool = False
    work: tuple = ()
    partial_reviewed: bool = False


def working_set_credit(slots):
    """Counts are capped per exercise slot; not a physiological dose equivalence."""
    if not isinstance(slots, (tuple,list)) or not 1 <= len(slots) <= 100:
        raise ValueError("invalid work record")
    ids=set(); planned=done=0
    for s in slots:
        if (not isinstance(s,dict) or not isinstance(s.get("id"),str) or not s["id"]
            or s["id"] in ids or type(s.get("planned")) is not int or not 1<=s["planned"]<=100
            or type(s.get("done")) is not int or not 0<=s["done"]<=100):
            raise ValueError("invalid work record")
        ids.add(s["id"]); planned+=s["planned"]; done+=min(s["done"],s["planned"])
    return 1 if done==planned else 0.5 if 4*done>=3*planned else 0


def completion_review(schedule, entries, *, as_of, schedule_verified=False, partial_policy_approved=False):
    """Return an evidence review, never a fraud finding or coupon authorization.

    The caller must establish the delivered plan version and order identity.
    Entry timestamps are deliberately not an eligibility discriminator.
    """
    base = {"coupon_authorized": False, "required": None,
            "completed": None, "threshold": None, "issues": []}
    if schedule_verified is not True or type(as_of) is not date:
        return base | {"status": "needs_clarification", "issues": ["unverified_schedule"]}
    schedule, entries = list(schedule), list(entries)
    if any(not isinstance(s, Session) or not isinstance(s.session_id, str)
           or not s.session_id.strip() or type(s.required) is not bool for s in schedule):
        return base | {"status": "needs_clarification", "issues": ["invalid_schedule"]}
    ids = {s.session_id: s.required for s in schedule}
    if len(ids) != len(schedule):
        return base | {"status": "needs_clarification", "issues": ["duplicate_schedule"]}
    n = sum(ids.values())
    if n == 0:
        return base | {"status": "not_applicable", "required": 0}
    threshold = (4*n + 4)//5
    valid = [e for e in entries if isinstance(e, Entry) and isinstance(e.session_id, str)]
    counts = Counter(e.session_id for e in valid)
    issues = set()
    if len(valid) != len(entries):
        issues.add("invalid_entry")
    completed = 0
    for e in valid:
        if e.session_id not in ids:
            issues.add("unknown_session")
            continue
        if counts[e.session_id] > 1:
            issues.add("duplicate_entry")
            continue
        if e.status not in STATUSES or (e.entry_source not in SOURCES and not
                (e.entry_source == "" and e.status == "not_started")):
            issues.add("invalid_entry")
            continue
        if e.status in ("completed", "adapted"):
            if type(e.completed_on) is not date or e.completed_on > as_of:
                issues.add("completion_date_review")
                continue
            if e.work:
                try:
                    if working_set_credit(e.work)!=1:
                        issues.add("inconsistent_work_record"); continue
                except ValueError:
                    issues.add("invalid_work_record"); continue
            if e.status == "adapted" and e.adaptation_reviewed is not True:
                issues.add("adaptation_review")
                continue
            completed += int(ids[e.session_id])
        elif e.status == "partial":
            if type(e.completed_on) is not date or e.completed_on > as_of:
                issues.add("completion_date_review"); continue
            try:
                valid_partial = working_set_credit(e.work)==0.5
            except ValueError:
                valid_partial = False
            if not valid_partial or partial_policy_approved is not True or e.partial_reviewed is not True:
                issues.add("partial_work_review"); continue
            completed += 0.5 * int(ids[e.session_id])
        elif e.status == "incomplete":
            try:
                if type(e.completed_on) is not date or e.completed_on>as_of or working_set_credit(e.work)!=0:
                    issues.add("inconsistent_work_record")
            except ValueError:
                issues.add("invalid_work_record")
        elif e.completed_on is not None:
            issues.add("inconsistent_status_date")
    # An incomplete submission can be reviewed; absent rows are not
    # automatically evidence of missed workouts.
    if any(key not in counts for key, required in ids.items() if required):
        issues.add("missing_required_entries")
    status = ("needs_clarification" if issues else
              "eligible_for_owner_review" if completed >= threshold else "not_yet_eligible")
    return base | {"status": status, "required": n, "completed": completed,
                   "threshold": threshold, "issues": sorted(issues)}


def schedule_events(start_date, duration_weeks, *, order_id, sequence_instance_id):
    """Calendar dates only. Provider adapter owns local time and pause/resume.
    Copy version is intentionally not part of the stable event identity.
    """
    if (type(start_date) is not date or type(duration_weeks) is not int
        or duration_weeks not in DURATIONS or not all(isinstance(x,str) and x.strip()
        for x in (order_id, sequence_instance_id))):
        raise ValueError("confirmed start, supported duration and stable identity required")
    return [{"key": (order_id, sequence_instance_id, kind, week),
             "week": week, "kind": kind,
             "due_local_date": (start_date + timedelta(days=7*week)).isoformat()}
            for week in range(duration_weeks+1)
            for kind in ["welcome" if week == 0 else "final" if week == duration_weeks else "weekly"]]


def greeting(name, library):
    if isinstance(name, str):
        name = name.strip()
        if 0 < len(name) <= 60 and name[0].isalpha() and all(
            unicodedata.category(c)[0] in ("L","M") or c in " .’'-" for c in name
        ):
            return "Hey " + name + ","
    return library["greetingFallback"]


def render_preview(profile, duration, week, *, name=None, tracker_verified=False,
                   paper_log_verified=False, weekly_support_verified=False, library=None):
    """Offline preview only. Commercial reward section intentionally disabled.
    No unverified feature claims, no address collection, no provider calls.
    """
    if library is None:
        library = json.loads(LIBRARY.read_text(encoding="utf-8"))
    if (type(duration) is not int or duration not in DURATIONS
        or type(week) is not int or not 0 <= week <= duration
        or profile not in library["programTips"]):
        raise ValueError("unsupported program or week")
    parts = [greeting(name, library)]
    if week == 0:
        w = library["dayOne"]
        subject = w["subject"]
        parts += [w["opening"], w["gettingStarted"]]
        if tracker_verified is True:
            parts.append(w["tracking"])
        elif paper_log_verified is True:
            parts.append(w["trackingFallback"])
        else:
            parts.append("Keep a dated record of the workouts you complete.")
        if weekly_support_verified is True:
            parts.append(w["weeklySupport"])
        parts += [w["safety"], w["close"]]
    else:
        final = week == duration
        milestone = ("final" if final else "midpoint" if week == (duration+1)//2
                     else "late" if week == duration-1 else None)
        w = library["final"] if final else library["weeks"][week-1]
        subject = f"BFit | Week {week} — {w['subject']}"
        parts += [w["opening"], library["programTips"][profile][11 if final else week-1]]
        if final or (milestone is None and week not in library["omitGeneralActionWeeks"].get(profile, [])):
            parts.append(w["action"])
        if milestone:
            parts.append(library["encouragement"][milestone]["text"])
        if final:
            parts.append(w["close"])
    parts.append(library["signature"])
    return {"subject": subject, "body": "\n\n".join(parts),
            "preview_only": True, "send_allowed": False}


def review_csv_report(raw, schedule, *, as_of, schedule_verified=False,
                      approved_adaptations=(), approved_partial_work=None, partial_policy_approved=False,
                      earliest_training_date=None):
    """Read standardized tracker CSV in memory; private caller must match order/version.

    Canonical schedule determines required status; report metadata cannot override it.
    Notes and timestamp patterns do not affect the decision. No coupon/send authority.
    """
    def hold(reason):
        return {"status": "needs_clarification", "issues": [reason],
                "required": None, "completed": None, "threshold": None,
                "coupon_authorized": False}
    if not isinstance(raw, str) or len(raw) > 3_000_000:
        return hold("invalid_report")
    schedule = list(schedule)
    if any(not isinstance(s, Session) for s in schedule):
        return hold("invalid_schedule")
    expected = {s.session_id: s.required for s in schedule}
    prescribed = {s.session_id:s.working_sets for s in schedule}
    if earliest_training_date is not None and (type(earliest_training_date) is not date or earliest_training_date>as_of):
        return hold("invalid_delivery_date")
    entries = []
    approved = set(approved_adaptations)
    approved_partial_work = approved_partial_work or {}
    if not isinstance(approved_partial_work,dict):
        return hold("invalid_owner_review")
    try:
        reader = csv.reader(io.StringIO(raw.removeprefix("\ufeff"), newline=""), strict=True)
        header = tuple(next(reader, []))
        if header not in (CSV_HEADER, CSV_HEADER + ("work_evidence",)):
            return hold("invalid_report_header")
        for row in reader:
            if len(row) != len(header) or len(entries) >= 1000:
                return hold("invalid_report_row")
            data = dict(zip(header, row))
            sid = data["session_id"]
            required = data["required"]
            if required not in ("true", "false") or (sid in expected and
                (required == "true") != expected[sid]):
                return hold("required_status_mismatch")
            day = data["completed_on"]
            trained = date.fromisoformat(day) if day else None
            if trained is not None and trained.isoformat() != day:
                return hold("invalid_completion_date")
            if trained is not None and earliest_training_date is not None and trained<earliest_training_date:
                return hold("training_date_before_delivery")
            work = json.loads(data["work_evidence"]) if data.get("work_evidence") else []
            # Owner approval is exact evidence, not a customer-supplied Boolean or total.
            # For paper logs the owner can transcribe the reviewed evidence separately.
            approval = approved_partial_work.get(sid)
            if not work and data["status"]=="partial" and isinstance(approval,dict):
                work=approval.get("work",[])
            slots=prescribed.get(sid,())
            if slots and (work or data["status"]=="partial"):
                if not isinstance(work,list) or len(work)!=len(slots) or any(not isinstance(w,dict) for w in work):
                    return hold("work_prescription_mismatch")
                for slot in slots:
                    matches=[w for w in work if w.get("id")==slot["id"]]
                    if len(matches)!=1 or matches[0].get("mode") not in ("standard","entry","recovery"):
                        return hold("work_prescription_mismatch")
                    w=matches[0]
                    if type(w.get("planned")) is not int or w["planned"]!=slot[w["mode"]]:
                        return hold("work_prescription_mismatch")
                if data["status"] in ("completed","adapted") and ((data["status"]=="adapted")!=any(w["mode"]!="standard" for w in work)):
                    return hold("work_adaptation_mismatch")
            reviewed = (isinstance(approval,dict) and approval.get("completed_on")==day
                        and approval.get("work")==work and bool(work))
            entries.append(Entry(sid, data["status"], trained, data["entry_source"],
                                 sid in approved, work, reviewed))
    except (csv.Error, ValueError, OverflowError):
        return hold("invalid_report_row")
    return completion_review(schedule, entries, as_of=as_of,
                             schedule_verified=schedule_verified,partial_policy_approved=partial_policy_approved)


def review_reward_offer(quote, *, now):
    """Validate a normalized, privately reviewed test quote; never issue a code.

    The proposed initial reward is one first-charge discount per accepted
    customer. Actual provider identity, scope, expiry and prior redemption
    evidence are required independently; a dictionary is not that evidence.
    """
    def hold(reason):
        return {"status":"held","reason":reason,"coupon_authorized":False}
    if not isinstance(quote,dict) or not isinstance(now,datetime) or now.utcoffset() is None:
        return hold("invalid_review")
    prices={"coaching_premium":19900,"coaching_elite":49900}
    key=quote.get("coaching_key")
    if not isinstance(key,str) or key not in prices:
        return hold("coaching_offer")
    price=prices[key]
    first=price*75//100
    if quote.get("environment")!="sandbox_fixture" or not all(
            quote.get(k) is True for k in ("owner_reviewed","eligibility_verified",
            "coaching_accepted","approved_terms_verified","provider_mapping_verified",
            "customer_matched","prior_reward_clear","commercial_message_permitted")):
        return hold("unverified_offer")
    if not all(isinstance(quote.get(k),str) and quote[k].strip() for k in
            ("buyer_id","customer_ref","approved_price_ref","order_id","approval_ref")):
        return hold("missing_identity")
    if (quote.get("currency")!="usd" or quote.get("interval_unit")!="day"
        or type(quote.get("interval_count")) is not int or quote["interval_count"]!=30
        or type(quote.get("regular_cents")) is not int or quote["regular_cents"]!=price
        or type(quote.get("first_charge_cents")) is not int or quote["first_charge_cents"]!=first
        or type(quote.get("percent_off")) is not int or quote["percent_off"]!=25
        or quote.get("discount_duration")!="once"
        or type(quote.get("max_redemptions")) is not int or quote["max_redemptions"]!=1
        or quote.get("customer_restricted") is not True
        or quote.get("coaching_product_restricted") is not True
        or quote.get("stacking_allowed") is not False):
        return hold("incorrect_discount_terms")
    try:
        checked,issued,expires=(datetime.fromisoformat(quote[k].replace("Z","+00:00"))
                               for k in ("verified_at","issued_at","expires_at"))
        if any(t.utcoffset() is None for t in (checked,issued,expires)):
            return hold("invalid_dates")
        if not timedelta(0)<=now-checked<=timedelta(minutes=15):
            return hold("stale_evidence")
        if issued>now or now>=expires or expires-issued!=timedelta(days=30):
            return hold("incorrect_expiry")
    except (KeyError,AttributeError,TypeError,ValueError,OverflowError):
        return hold("invalid_dates")
    return {"status":"ready_for_owner_review","coaching_key":key,"first_charge_cents":first,
            "renewal_cents":price,"currency":"usd","renewal_interval_days":30,
            "expires_at":expires.isoformat(),"coupon_authorized":False,"send_allowed":False}
