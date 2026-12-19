"""Sprint test CSV contract and descriptive analysis; in-memory synthetic fixtures only.

This module validates coach-supplied observations without persisting athlete data.
It never infers missing splits, environmental conditions, device accuracy or training
readiness. Comparisons are restricted to matching protocol and test context.
"""
from __future__ import annotations
from collections import defaultdict
from csv import DictReader, DictWriter, Error as CsvError
from dataclasses import dataclass, asdict
from datetime import date
from decimal import Decimal, InvalidOperation
from hashlib import sha256
from io import StringIO

REQUIRED = ("athlete_id", "test_date", "protocol_id", "protocol_version", "distance_m", "total_time_s")
OPTIONAL = ("athlete_name", "group", "session_id", "start_type", "rep_number", "split_distance_m",
            "split_order", "split_time_s", "surface", "context", "source", "source_device")
FIELDS = REQUIRED + OPTIONAL
START_TYPES = {"standing", "flying", "other"}
MAX_ROWS = 10000
MAX_TEXT = 200


def _text(value, limit=MAX_TEXT):
    return isinstance(value, str) and bool(value.strip()) and len(value.strip()) <= limit


def _number(value, *, positive=True):
    try:
        n = Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError):
        return None
    if not n.is_finite() or (n <= 0 if positive else n < 0):
        return None
    return n


def _iso_day(value):
    try:
        return isinstance(value, str) and date.fromisoformat(value).isoformat() == value
    except (TypeError, ValueError):
        return False


@dataclass(frozen=True)
class SprintObservation:
    athlete_id: str
    athlete_name: str | None
    group: str | None
    test_date: str
    session_id: str | None
    protocol_id: str
    protocol_version: str
    distance_m: str
    total_time_s: str
    start_type: str
    rep_number: int | None
    split_distance_m: str | None
    split_order: int | None
    split_time_s: str | None
    surface: str | None
    context: str | None
    source: str | None
    source_device: str | None
    source_row: int
    raw: dict


def _positive_int(value):
    try:
        n = int(value)
        return n if str(n) == str(value).strip() and n > 0 else None
    except (ValueError, TypeError):
        return None


def _row_error(row):
    for field in REQUIRED:
        if not _text(row.get(field)):
            return f"missing_or_invalid_{field}"
    if not _iso_day(row["test_date"]):
        return "invalid_test_date_use_YYYY_MM_DD"
    if _number(row["distance_m"]) is None:
        return "invalid_distance_m"
    if _number(row["total_time_s"]) is None:
        return "invalid_total_time_s"
    for field in OPTIONAL:
        value = row.get(field)
        if value not in (None, "") and not _text(value):
            return f"invalid_{field}"
    start = row.get("start_type") or "other"
    if start not in START_TYPES:
        return "invalid_start_type"
    if row.get("rep_number") and _positive_int(row["rep_number"]) is None:
        return "invalid_rep_number"
    has_split = bool(row.get("split_distance_m") or row.get("split_order") or row.get("split_time_s"))
    if has_split:
        if _number(row.get("split_distance_m")) is None:
            return "invalid_split_distance_m"
        if _positive_int(row.get("split_order")) is None:
            return "invalid_split_order"
        if _number(row.get("split_time_s")) is None:
            return "invalid_split_time_s"
        if _number(row["split_distance_m"]) > _number(row["distance_m"]):
            return "split_exceeds_total_distance"
    return None


def preview_csv(text):
    """Return row-level accepted/rejected preview. No writes or external dependencies."""
    out = dict(status="preview_only", accepted=[], rejected=[], duplicate_rows=[],
               persisted=False, auto_rank=False, auto_prescribe=False)
    if not isinstance(text, str) or len(text.encode("utf-8")) > 5_000_000:
        return out | {"status": "hold_invalid_or_oversized_csv"}
    try:
        reader = DictReader(StringIO(text))
        if not reader.fieldnames or len(reader.fieldnames) != len(set(reader.fieldnames)):
            return out | {"status": "hold_invalid_headers"}
        if set(reader.fieldnames) - set(FIELDS) or not set(REQUIRED).issubset(reader.fieldnames):
            return out | {"status": "hold_unknown_or_missing_headers"}
        seen = set()
        for row_no, row in enumerate(reader, start=2):
            if row_no > MAX_ROWS + 1:
                return out | {"status": "hold_row_limit"}
            raw = dict(row)
            if None in raw:
                out["rejected"].append({"source_row": row_no, "reason": "too_many_columns", "raw": raw})
                continue
            err = _row_error(raw)
            if err:
                out["rejected"].append({"source_row": row_no, "reason": err, "raw": raw})
                continue
            identity = tuple((raw.get(k) or "").strip() for k in
                ("athlete_id", "test_date", "session_id", "protocol_id", "protocol_version", "rep_number",
                 "split_order"))
            if identity in seen:
                out["duplicate_rows"].append({"source_row": row_no, "reason": "duplicate_observation_identity", "raw": raw})
                continue
            seen.add(identity)
            out["accepted"].append(SprintObservation(
                athlete_id=raw["athlete_id"].strip(), athlete_name=(raw.get("athlete_name") or "").strip() or None,
                group=(raw.get("group") or "").strip() or None, test_date=raw["test_date"],
                session_id=(raw.get("session_id") or "").strip() or None, protocol_id=raw["protocol_id"].strip(),
                protocol_version=raw["protocol_version"].strip(), distance_m=str(_number(raw["distance_m"])),
                total_time_s=str(_number(raw["total_time_s"])), start_type=raw.get("start_type") or "other",
                rep_number=_positive_int(raw["rep_number"]) if raw.get("rep_number") else None,
                split_distance_m=str(_number(raw["split_distance_m"])) if raw.get("split_distance_m") else None,
                split_order=_positive_int(raw["split_order"]) if raw.get("split_order") else None,
                split_time_s=str(_number(raw["split_time_s"])) if raw.get("split_time_s") else None,
                surface=(raw.get("surface") or "").strip() or None, context=(raw.get("context") or "").strip() or None,
                source=(raw.get("source") or "").strip() or None, source_device=(raw.get("source_device") or "").strip() or None,
                source_row=row_no, raw=raw))
    except (CsvError, UnicodeError):
        return out | {"status": "hold_csv_parse_error"}
    return out


def protocol_key(o):
    """Only these matching test conditions are eligible for direct comparison."""
    return (o.protocol_id, o.protocol_version, o.distance_m, o.start_type, o.surface, o.context)


def _stats(values):
    nums = sorted(Decimal(v) for v in values)
    if not nums:
        return None
    avg = sum(nums) / Decimal(len(nums))
    variance = sum((x-avg) ** 2 for x in nums) / Decimal(len(nums))
    sd = variance.sqrt()
    cv = (sd / avg * 100) if avg else None
    return {"count": len(nums), "best_s": str(nums[0]), "mean_s": str(avg.quantize(Decimal("0.001"))),
            "median_s": str((nums[(len(nums)-1)//2] + nums[len(nums)//2]) / 2),
            "range_s": str(nums[-1]-nums[0]), "cv_percent": str(cv.quantize(Decimal("0.01"))) if cv is not None else None}


def _effort_identity(o):
    return (o.athlete_id, o.test_date, o.session_id, o.protocol_id, o.protocol_version, o.rep_number)

def _unique_efforts(items):
    """A multi-split effort may occupy several rows; count its total time once."""
    seen = set()
    out = []
    for item in sorted(items, key=lambda x: (x.source_row, x.split_order or 0)):
        key = _effort_identity(item)
        if key not in seen:
            seen.add(key)
            out.append(item)
    return out


def analyze(observations):
    """Descriptive summaries grouped by comparable protocol; no composite athlete score."""
    rows = list(observations)
    athletes = defaultdict(list)
    teams = defaultdict(list)
    for o in rows:
        athletes[o.athlete_id].append(o)
        teams[o.group or "Unassigned"].append(o)
    def profile(items):
        groups = defaultdict(list)
        for o in items:
            groups[protocol_key(o)].append(o)
        return [{"protocol": dict(zip(("protocol_id","protocol_version","distance_m","start_type","surface","context"), key)),
                 "efforts": _stats([x.total_time_s for x in _unique_efforts(group)]),
                 "split_profile": [{"split_order": order, "split_distance_m": split[0].split_distance_m,
                     "times_s": _stats([x.split_time_s for x in split])}
                    for order in sorted({x.split_order for x in group if x.split_order})
                    for split in [[x for x in group if x.split_order == order]]]}
                for key, group in sorted(groups.items(), key=lambda item: str(item[0]))]
    athlete_views = {}
    for athlete_id, items in sorted(athletes.items()):
        athlete_views[athlete_id] = {"display_name": next((x.athlete_name for x in items if x.athlete_name), None),
            "groups": sorted({x.group for x in items if x.group}), "observations": len(items),
            "protocol_profiles": profile(items), "history": [asdict(x) for x in sorted(items,key=lambda x:(x.test_date,x.source_row))]}
    team_views = {}
    for group, items in sorted(teams.items()):
        comparable = defaultdict(list)
        for o in items: comparable[protocol_key(o)].append(o)
        team_views[group] = {"athletes": len({x.athlete_id for x in items}), "observations": len(items),
            "protocol_profiles": [{"protocol": dict(zip(("protocol_id","protocol_version","distance_m","start_type","surface","context"),key)),
                "athletes_tested": len({x.athlete_id for x in group_rows}),
                "effort_distribution": _stats([x.total_time_s for x in _unique_efforts(group_rows)])}
                for key,group_rows in sorted(comparable.items(),key=lambda item:str(item[0]))]}
    return {"status":"descriptive_analysis_only","athletes":athlete_views,"teams":team_views,
            "comparison_rule":"protocol, version, distance, start type, surface and context must match",
            "not_inferred":["readiness","fatigue","injury risk","training prescription","causal improvement","device accuracy"]}


def export_csv(observations):
    """Export original imported columns and values with source row; no private file writes."""
    output = StringIO()
    writer = DictWriter(output, fieldnames=("source_row",) + FIELDS, extrasaction="ignore")
    writer.writeheader()
    for o in observations:
        writer.writerow({"source_row":o.source_row, **o.raw})
    return output.getvalue()
