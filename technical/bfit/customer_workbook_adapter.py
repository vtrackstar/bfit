"""Read-only adapter for the BFit 4/8/12-week customer Excel masters.

No workout prescription, workbook modification, remote data collection or payment
authority. The coach confirms the actual delivered schedule, day and required flag.
Private files must never be committed to the repository.
"""
from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree as ET
from posixpath import normpath
from hashlib import sha256
import csv
import io
import json
import re

from .operations import XML, REL_ID
from .paid_program_support import CSV_HEADER, Session, review_csv_report

ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9_-]{0,79}")
WEEK = re.compile(r"Week ([1-9][0-9]*) \| Your training")
HEADER = ("Day / order", "Session ID", "Session name")


def _read_rows(source, path, strings):
    """Read literal cells only, flag formulas rather than trust cached values."""
    if source.getinfo(path).file_size > 10_000_000:
        raise ValueError("Worksheet too large")
    root = ET.fromstring(source.read(path))
    rows = []
    for row in root.find(XML+"sheetData"):
        values = {}
        for c in row:
            col = re.fullmatch(r"([A-Z]+)[0-9]+", c.get("r",""))
            if not col:
                raise ValueError("Invalid cell reference")
            kind = c.get("t")
            val = c.findtext(XML+"v") or ""
            if c.find(XML+"f") is not None:
                val = None  # formulas are not authoritative literal inputs
            elif kind == "s":
                val = strings[int(val)]
            elif kind == "inlineStr":
                val = "".join(t.text or "" for t in c.iter(XML+"t"))
            values[col.group(1)] = val
        rows.append(values)
    return rows


def read_schedule(path):
    """Identify actual schedule sections by visible title/header, not guessed tab names."""
    with ZipFile(path) as z:
        names = z.namelist()
        if len(names) != len(set(names)) or sum(x.file_size for x in z.infolist()) > 50_000_000:
            raise ValueError("Unexpected workbook structure")
        book = ET.fromstring(z.read("xl/workbook.xml"))
        rel = {r.get("Id"):r for r in ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))}
        strings = []
        if "xl/sharedStrings.xml" in names:
            strings = ["".join(t.text or "" for t in si.iter(XML+"t"))
                       for si in ET.fromstring(z.read("xl/sharedStrings.xml"))]
        weeks = {}
        identity = {}
        for sheet in book.find(XML+"sheets"):
            binding = rel[sheet.get(REL_ID)]
            target = binding.get("Target")
            loc = target.lstrip("/") if target.startswith("/") else normpath("xl/"+target)
            if binding.get("TargetMode") == "External" or not loc.startswith("xl/worksheets/"):
                raise ValueError("Expected a local worksheet")
            rows = _read_rows(z,loc,strings)
            if not rows:
                continue
            for row in rows:
                if row.get("A") in ("Program ID","Program version"):
                    key = row["A"]
                    if key in identity:
                        raise ValueError("Duplicate plan identity")
                    identity[key] = row.get("B") or ""
            title = rows[0].get("A") or ""
            match = WEEK.fullmatch(title)
            if not match:
                continue
            week = int(match.group(1))
            if week in weeks:
                raise ValueError("Duplicate week")
            headers = [i for i,r in enumerate(rows)
                       if tuple(r.get(k) for k in "ABC")==HEADER]
            if len(headers)!=1:
                raise ValueError("Missing or repeated schedule header")
            start = headers[0]+1
            stops = [i for i in range(start,len(rows)) if rows[i].get("A")=="Your exercises and activities"]
            if len(stops)!=1:
                raise ValueError("Missing schedule boundary")
            sessions = []
            for row in rows[start:stops[0]]:
                day,sid,label = (row.get(k,"") for k in "ABC")
                if not any(v not in ("",None) for v in row.values()) and None not in row.values():
                    continue
                if not isinstance(sid,str) or not ID.fullmatch(sid) or not isinstance(label,str) or not label.strip() or not isinstance(day,str) or not day.strip():
                    raise ValueError("Incomplete scheduled session")
                sessions.append({"session_id":sid,"planned_week":week,"day_label":day,"label":label})
            weeks[week]=sessions
    if len(weeks) not in (4,8,12) or sorted(weeks)!=list(range(1,len(weeks)+1)):
        raise ValueError("Expected a complete 4, 8 or 12 week master")
    sessions=[s for w in sorted(weeks) for s in weeks[w]]
    if len({s["session_id"] for s in sessions})!=len(sessions):
        raise ValueError("Repeated session ID")
    return {"identity":identity,"duration_weeks":len(weeks),"sessions":sessions}


def make_manifest(extracted, decisions, *, plan_id, plan_version, plan_instance_id, coach_verified=False):
    """Require explicit coach mapping; never infer required status from a label."""
    if coach_verified is not True or not all(isinstance(x,str) and ID.fullmatch(x)
            for x in (plan_id,plan_version,plan_instance_id)):
        raise ValueError("Coach verification and exact plan identity required")
    if extracted["identity"] != {"Program ID":plan_id,"Program version":plan_version}:
        raise ValueError("Delivered plan identity mismatch")
    sessions=extracted["sessions"]
    ids=[s["session_id"] for s in sessions]
    if not ids or len(ids)!=len(set(ids)) or set(decisions)!=set(ids):
        raise ValueError("Confirm all scheduled sessions before building the tracker")
    output=[]
    for s in sessions:
        decision=decisions[s["session_id"]]
        if (type(decision.get("required")) is not bool or type(decision.get("planned_day")) is not int
                or not 1<=decision["planned_day"]<=7):
            raise ValueError("Explicit required flag and training day needed")
        output.append({"session_id":s["session_id"],"planned_week":s["planned_week"],
                       "planned_day":decision["planned_day"],"required":decision["required"],
                       "label":s["label"]})
    if not any(s["required"] for s in output):
        raise ValueError("No required sessions; review schedule")
    manifest={"plan_id":plan_id,"plan_version":plan_version,"plan_instance_id":plan_instance_id,
              "sessions":output}
    return manifest


def manifest_digest(manifest):
    return sha256(json.dumps(manifest,sort_keys=True,separators=(",",":"),ensure_ascii=False).encode()).hexdigest()


def blank_report(manifest):
    """Same readable CSV header as the browser tracker; no fabricated dates or times."""
    out=io.StringIO(newline="")
    writer=csv.writer(out)
    writer.writerow(CSV_HEADER)
    for s in manifest["sessions"]:
        writer.writerow([s["session_id"],s["planned_week"],s["planned_day"],
                         str(s["required"]).lower(),"not_started","","","","","unknown",""])
    return out.getvalue()


def review_bound_report(raw, manifest, *, expected_digest, as_of, order_matched=False,
                        approved_adaptations=(),approved_partial_work=None,partial_policy_approved=False,earliest_training_date=None):
    """Use the approved private manifest, not the customer's reported totals."""
    if order_matched is not True or manifest_digest(manifest)!=expected_digest:
        return {"status":"needs_clarification","issues":["unmatched_order_or_plan"],
                "coupon_authorized":False}
    try:
        schedule=[]
        for s in manifest["sessions"]:
            slots=s.get("working_sets",[])
            if manifest.get("private_manifest_bound") is True and s["required"]:
                if (not isinstance(slots,list) or not slots or any(not isinstance(x,dict) or not isinstance(x.get("id"),str) or not x["id"] or
                    any(type(x.get(k)) is not int or not 1<=x[k]<=100 for k in ("standard","entry","recovery")) or
                    x["entry"]>x["standard"] or x["recovery"]>x["standard"] for x in slots) or len({x["id"] for x in slots})!=len(slots)):
                    raise ValueError("Invalid delivered working sets")
            elif slots:
                raise ValueError("Unbound working sets")
            schedule.append(Session(s["session_id"],s["required"],tuple(slots)))
    except (KeyError,TypeError,ValueError):
        return {"status":"needs_clarification","issues":["invalid_delivered_schedule"],"coupon_authorized":False}
    return review_csv_report(raw,schedule,as_of=as_of,schedule_verified=True,
                             approved_adaptations=approved_adaptations,approved_partial_work=approved_partial_work,partial_policy_approved=partial_policy_approved,
                             earliest_training_date=earliest_training_date)


def read_xlsx_report(path):
    """Normalize a standardized, private Sessions worksheet to the CSV contract.

    This is a report reader, not a general workbook converter. Dates must be ISO
    text; do not guess Excel serial dates or infer timestamps from file metadata.
    Formula cells are rejected. Other sheets and any external content are ignored.
    """
    with ZipFile(path) as z:
        names=z.namelist()
        if len(names)!=len(set(names)) or sum(x.file_size for x in z.infolist())>50_000_000:
            raise ValueError("Unexpected workbook structure")
        book=ET.fromstring(z.read("xl/workbook.xml"))
        sheets=[s for s in book.find(XML+"sheets") if s.get("name")=="Sessions"]
        if len(sheets)!=1:
            raise ValueError("Expected one Sessions worksheet")
        rel={r.get("Id"):r for r in ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))}
        binding=rel[sheets[0].get(REL_ID)]
        target=binding.get("Target")
        loc=target.lstrip("/") if target.startswith("/") else normpath("xl/"+target)
        if binding.get("TargetMode")=="External" or not loc.startswith("xl/worksheets/"):
            raise ValueError("Expected a local Sessions worksheet")
        strings=[]
        if "xl/sharedStrings.xml" in names:
            strings=["".join(t.text or "" for t in si.iter(XML+"t"))
                     for si in ET.fromstring(z.read("xl/sharedStrings.xml"))]
        rows=_read_rows(z,loc,strings)
    header=CSV_HEADER+(("work_evidence",) if rows and rows[0].get("L")=="work_evidence" else ())
    columns=[chr(65+i) for i in range(len(header))]
    if not rows or tuple(rows[0].get(k) for k in columns)!=header:
        raise ValueError("Sessions headers do not match the BFit report")
    out=io.StringIO(newline="")
    writer=csv.writer(out)
    writer.writerow(header)
    count=0
    for row in rows[1:]:
        if any(v is None for v in row.values()):
            raise ValueError("Use literal values, not formulas, in the report")
        if not any(row.values()):
            continue
        if any(v and k not in columns for k,v in row.items()):
            raise ValueError("Unexpected extra report column")
        values=[row.get(k,"") for k in columns]
        if values[3] in ("TRUE","1"):
            values[3]="true"
        elif values[3] in ("FALSE","0"):
            values[3]="false"
        if values[5] and not re.fullmatch(r"\d{4}-\d{2}-\d{2}",values[5]):
            raise ValueError("Enter the workout date as YYYY-MM-DD text")
        count+=1
        if count>1000:
            raise ValueError("Report too large")
        writer.writerow(values)
    return out.getvalue()
