"""Read-only operating report from the existing private BFit Excel workbook."""
from argparse import ArgumentParser
from contextlib import closing
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation
from pathlib import Path
from posixpath import normpath
import json
import re
import sqlite3
from xml.etree import ElementTree as ET
from zipfile import ZipFile
from csv import DictReader

from .core import ROOT

XML = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
REL_ID = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"
SHEET = "Orders & Fulfillment"
FIELDS = (
    "Order ID", "Buyer ID", "Service ID", "Stripe reference", "Payment verification",
    "Payment date", "Gross collected", "Refunds", "Payment fees", "Fulfillment minutes",
    "Intake complete date", "Accepted date", "Delivery due date", "Delivered date",
    "Follow-up date", "Status", "Credits sold", "Credits used", "Subscription reference",
    "Invoice period end", "Billing type", "Dispute status", "Direct order expenses",
)
OPTIONAL = {"Dispute status", "Direct order expenses"}


def workbook_records(path):
    """Read cells from one worksheet without saving or evaluating workbook formulas."""
    with ZipFile(path) as source:
        book = ET.fromstring(source.read("xl/workbook.xml"))
        sheet = next(s for s in book.find(XML + "sheets") if s.get("name") == SHEET)
        relations = ET.fromstring(source.read("xl/_rels/workbook.xml.rels"))
        binding = next(r for r in relations if r.get("Id") == sheet.get(REL_ID))
        target = binding.attrib["Target"]
        location = target.lstrip("/") if target.startswith("/") else normpath("xl/" + target)
        if not location.startswith("xl/worksheets/") or binding.get("TargetMode") == "External":
            raise ValueError("Expected a local Excel worksheet")
        string_path = "xl/sharedStrings.xml"
        strings = []
        if string_path in source.namelist():
            strings = ["".join(t.text or "" for t in row.iter(XML + "t"))
                       for row in ET.fromstring(source.read(string_path))]
        settings = book.find(XML + "workbookPr")
        epoch = date(1904, 1, 1) if settings is not None and settings.get("date1904") in ("true", "1") else date(1899, 12, 30)
        columns = {}
        for row in ET.fromstring(source.read(location)).find(XML + "sheetData"):
            row_no = int(row.attrib["r"])
            values = {}
            unsafe_columns = set()
            for cell in row:
                column = re.match(r"[A-Z]+", cell.attrib["r"]).group()
                if row_no != 1 and column not in columns:
                    continue
                kind = cell.get("t")
                # Ledger input cells must be literal evidence, not cached formula results or Excel errors.
                if cell.find(XML + "f") is not None or kind == "e":
                    unsafe_columns.add(column)
                value = cell.findtext(XML + "v")
                if kind == "s" and value is not None:
                    value = strings[int(value)]
                elif kind == "inlineStr":
                    value = "".join(t.text or "" for t in cell.iter(XML + "t"))
                values[column] = value
            if row_no == 1:
                columns = {column: value for column, value in values.items() if value in FIELDS}
                if unsafe_columns.intersection(columns) or len(set(columns.values())) != len(columns) or set(FIELDS) - OPTIONAL - set(columns.values()):
                    raise ValueError("Missing or duplicate required ledger header")
                continue
            clean = {name: values.get(col) for col, name in columns.items()}
            if unsafe_columns.intersection(columns):
                # Keep cached identity values solely for duplicate-reference quarantine.
                # Never count the row or use formula/error cells as verified payment evidence.
                clean["_unsafe_ledger_cell"] = True
            if any(v not in (None, "") for v in clean.values()):
                yield row_no, clean, epoch


def amount(value, scale=1):
    if value in (None, ""):
        return None
    scaled = Decimal(value) * scale
    if not scaled.is_finite() or scaled < 0 or scaled > 10**12 or scaled != scaled.to_integral_value():
        raise ValueError("Expected a nonnegative amount at the recorded precision")
    return int(scaled)


def recorded_date(value, epoch):
    if value in (None, ""):
        return None
    if re.fullmatch(r"\d{4}-\d{2}-\d{2}(?:T.*)?", value):
        return date.fromisoformat(value[:10]).isoformat()
    serial = Decimal(value)
    if not serial.is_finite() or not 0 < serial <= 150000:
        raise ValueError("Invalid Excel date")
    return (epoch + timedelta(days=int(serial))).isoformat()


def ledger_row(row_no, cells, epoch):
    if cells.get("_unsafe_ledger_cell"):
        raise ValueError("Ledger input contains a formula or Excel error")

    def field(name):
        return (cells.get(name) or "").strip() or None

    def day(name):
        return recorded_date(field(name), epoch)

    return (
        row_no, field("Order ID"), field("Buyer ID"), field("Service ID"),
        field("Stripe reference"), field("Payment verification") == "Verified",
        day("Payment date"), amount(field("Gross collected"), 100),
        amount(field("Refunds"), 100), amount(field("Payment fees"), 100),
        amount(field("Fulfillment minutes")), day("Intake complete date"),
        day("Accepted date"), day("Delivery due date"), day("Delivered date"),
        day("Follow-up date"), field("Status"), amount(field("Credits sold")),
        amount(field("Credits used")), field("Subscription reference"),
        day("Invoice period end"), field("Billing type"),
        int(field("Dispute status") not in (None, "None", "Won")),
        amount(field("Direct order expenses"), 100),
    )


def csv_rows(path, headers, *, optional_last=None):
    with path.open(newline="", encoding="utf-8-sig") as handle:
        rows = DictReader(handle)
        has_optional = optional_last is not None and rows.fieldnames == [*headers, optional_last]
        if rows.fieldnames != list(headers) and not has_optional:
            raise ValueError("Evidence export headers do not match the expected fields")
        for row in rows:
            if None in row or (has_optional and row[optional_last] is None) or any(
                    not row[h] or not row[h].strip() for h in headers):
                raise ValueError(f"Incomplete evidence export at CSV row {rows.line_num}")
            values = tuple(row[h].strip() for h in headers)
            yield (*values, row.get(optional_last, "").strip()) if optional_last else values


def evidence_timestamp(value):
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})", value):
        raise ValueError("Expected a payment or report timestamp with seconds and a UTC offset")
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def payment_entry_review(db, today, report_at=None):
    """Private, read-only proposals; never treat an export as authorization to write."""
    from zoneinfo import ZoneInfo
    local_zone = ZoneInfo("America/New_York")
    entries, holds = [], []
    for row in db.execute("""
        SELECT p.payment_ref, COUNT(*) AS copies,
               MIN(p.service_id) AS service_id, MIN(p.gross_cents) AS gross_cents,
               MIN(p.paid_at) AS paid_at,
               MIN(CASE WHEN p.livemode = 1 AND p.status = 'paid'
                         AND p.currency = 'usd' THEN 1 ELSE 0 END) AS all_paid
        FROM provider_payments p
        WHERE NOT EXISTS (SELECT 1 FROM ledger l WHERE l.payment_ref = p.payment_ref)
        GROUP BY p.payment_ref
        ORDER BY p.payment_ref
    """):
        ref = row["payment_ref"]
        reason = None
        if row["copies"] != 1:
            reason = "Conflicting or duplicate provider reference"
        elif not row["all_paid"]:
            reason = "Not verified live paid USD"
        elif not row["gross_cents"] or not row["paid_at"]:
            reason = "Missing positive payment amount or completion timestamp"
        else:
            timestamp = evidence_timestamp(row["paid_at"])
            local_day = timestamp.astimezone(local_zone).date()
            if local_day > today or (report_at is not None and timestamp > report_at):
                reason = "Payment timestamp after report"
        if reason:
            holds.append({"payment_ref": ref, "reason": reason})
            continue
        entries.append({
            "payment_ref": ref,
            "paid_at": row["paid_at"],
            "proposed_workbook_fields": {
                "Stripe reference": ref,
                "Service ID": row["service_id"],
                "Payment date": local_day.isoformat(),
                "Gross collected": format(Decimal(row["gross_cents"]) / 100, ".2f"),
            },
            "owner_must_confirm": [
                "Live payment and exact service mapping, including refund or dispute evidence",
                "Unique Order ID matching the questionnaire reference and stable Buyer ID",
                "Billing type, payment verification, fees, refund and fulfillment status",
            ],
        })
    return {"entry_candidates": entries, "held_references": holds,
            "writes_enabled": False, "requires_private_owner_review": True}


def owner_attention_summary(queue, holds, malformed, payment_report, response_report, reminders):
    """Summarize existing read-only queues; never infer live completeness or authorize actions."""
    actions = {}
    for row in queue:
        action = row["action"]
        actions[action] = actions.get(action, 0) + 1
    affected_rows = {row["row_number"] for row in queue}
    affected_rows.update(row["row_number"] for row in holds)
    affected_rows.update(malformed)
    return {
        "distinct_workbook_rows_requiring_attention": len(affected_rows),
        "workbook_payment_hold_rows": len({row["row_number"] for row in holds}),
        "malformed_workbook_rows": len(set(malformed)),
        "fulfillment_actions": dict(sorted(actions.items())),
        "payment_entry_candidates": None if payment_report is None else
            len(payment_report["entry_review"]["entry_candidates"]),
        "unlinked_questionnaire_responses": None if response_report is None else
            response_report["unlinked_responses"],
        "reminder_review_candidates": None if reminders is None else len(reminders),
        "payment_export_supplied": payment_report is not None,
        "questionnaire_export_supplied": response_report is not None,
        "provider_coverage_verified": False,
        "scope": "Workbook and supplied exports only; confirm provider coverage, freshness and exceptions privately.",
        "automatic_actions_authorized": False,
    }


def summarize(records, today, *, payments=None, questionnaires=None, reminders_at=None):
    if not isinstance(today, date):
        raise ValueError("Expected a report date")
    if reminders_at is not None and (
            reminders_at.utcoffset() is None or reminders_at.date() != today
            or payments is None or questionnaires is None):
        raise ValueError("Reminder review requires both exports and an offset-bearing timestamp on the report date")
    malformed = []
    with closing(sqlite3.connect(":memory:")) as db:
        db.row_factory = sqlite3.Row
        db.executescript((ROOT / "technical/sql/016_workbook_operations.sql").read_text(encoding="utf8"))
        db.execute("INSERT INTO report_cutoff VALUES (?)", (today.isoformat(),))
        for row_no, cells, epoch in records:
            try:
                row = ledger_row(row_no, cells, epoch)
            except (ValueError, InvalidOperation, OverflowError):
                malformed.append(row_no)
                # Keep identity keys so a malformed duplicate also holds its valid-looking twin.
                db.execute(
                    "INSERT INTO ledger(row_number,order_id,payment_ref,verified,disputed) VALUES (?,?,?,0,0)",
                    (row_no, (cells.get("Order ID") or "").strip() or None,
                     (cells.get("Stripe reference") or "").strip() or None),
                )
                continue
            db.execute("INSERT INTO ledger VALUES (" + ",".join("?" for _ in row) + ")", row)
        by_service = [dict(row) for row in db.execute(
            "SELECT * FROM receipt_rollup ORDER BY collection_month DESC, gross_cents DESC, service_id"
        )]
        month = today.isoformat()[:7]
        gross = sum(r["gross_cents"] for r in by_service if r["collection_month"] == month)
        holds = [dict(row) for row in db.execute(
            "SELECT row_number, payment_hold FROM reconciliation WHERE payment_hold IS NOT NULL ORDER BY row_number"
        )]
        buyer_counts = dict(db.execute("""
            SELECT COUNT(*) AS matched_buyers, COUNT(CASE WHEN orders > 1 THEN 1 END) AS repeat_buyers
            FROM returning_buyers
        """).fetchone())
        coaching = dict(db.execute("""
            SELECT COUNT(DISTINCT CASE WHEN period_end > :today THEN subscription_ref END) AS paid_through,
                   COUNT(DISTINCT CASE WHEN period_end > :today AND period_end <= DATE(:today, '+7 days')
                                       THEN subscription_ref END) AS period_ends_within_week
            FROM verified_orders
            WHERE subscription_ref IS NOT NULL AND disputed = 0
                AND refunds_cents < gross_cents AND paid_date <= :today
        """, {"today": today.isoformat()}).fetchone())
        provider_report = None
        if payments is not None:
            for ref, service, cents, currency, status, live, paid_at in csv_rows(
                    payments, ("payment_ref", "service_id", "gross_cents", "currency", "status", "livemode"),
                    optional_last="paid_at"):
                if live not in ("true", "false"):
                    raise ValueError("Expected true or false in payment export livemode")
                timestamp = evidence_timestamp(paid_at).astimezone(timezone.utc) if paid_at else None
                db.execute("INSERT INTO provider_payments VALUES (?,?,?,?,?,?,?)",
                           (ref, service, amount(cents), currency.lower(), status.lower(), live == "true",
                            timestamp.isoformat(timespec="microseconds") if timestamp else None))
            unlinked_payments = [dict(r) for r in db.execute(
                "SELECT * FROM unlinked_provider_payments ORDER BY payment_ref"
            )]
            provider_report = {
                "workbook_comparison": [dict(r) for r in db.execute("SELECT * FROM payment_comparison ORDER BY row_number")],
                "paid_references_missing_from_workbook": len(unlinked_payments),
                "missing_payment_reference_details": unlinked_payments,
                "entry_review": payment_entry_review(db, today, reminders_at),
            }
        response_report = None
        if questionnaires is not None:
            db.executemany("INSERT INTO questionnaire_responses VALUES (?,?,?,?)",
                           csv_rows(questionnaires, ("response_id", "order_id", "buyer_id", "service_id")))
            response_report = {
                "workbook_comparison": [dict(r) for r in db.execute("SELECT * FROM questionnaire_comparison ORDER BY row_number")],
                "unlinked_responses": db.execute("""
                    SELECT COUNT(*) FROM questionnaire_responses r
                    WHERE NOT EXISTS (SELECT 1 FROM ledger l WHERE l.order_id=r.order_id)
                """).fetchone()[0],
                "unlinked_response_details": [dict(r) for r in db.execute(
                    "SELECT * FROM unlinked_questionnaire_responses ORDER BY order_id, response_id"
                )],
            }
        queue, workload = fulfillment_queue(db, today, payments is not None, questionnaires is not None)
        reminders = None
        if reminders_at is not None:
            cutoff = reminders_at.astimezone(timezone.utc) - timedelta(hours=72)
            reminders = [dict(row) for row in db.execute("""
                SELECT row_number, service_id, due_date
                FROM questionnaire_reminder_evidence
                WHERE paid_at <= ? AND paid_date <= ?
                ORDER BY paid_at, row_number
            """, (cutoff.isoformat(timespec="microseconds"), today.isoformat()))]
    return {
        "source": SHEET, "as_of": today.isoformat(),
        # A normalized file is not a signed, complete or fresh provider snapshot.
        # Keep recorded metrics for compatibility; explicitly separate their
        # coverage from actual business-wide results and target attainment.
        "coverage": {
            "workbook": "recorded_rows_only",
            "payment_export": "supplied_unattested" if payments is not None else "not_supplied",
            "questionnaire_export": "supplied_unattested" if questionnaires is not None else "not_supplied",
            "all_source_business_revenue": "not_established",
            "actual_gross_target_gap_cents": None,
            "reminder_authorized": False,
        },
        "recorded_receipts_by_service_and_collection_month": by_service,
        "this_month": {"gross_cents": gross, "gap_to_10000_cents": max(1000000-gross, 0),
                       "gap_to_15000_cents": max(1500000-gross, 0)},
        "payment_holds": holds, "owner_queue": queue, "incomplete_rows": malformed,
        "owner_attention_summary": owner_attention_summary(queue, holds, malformed, provider_report, response_report, reminders),
        "seven_day_fulfillment_workload": workload,
        "capacity_review": {
            "recorded_open_noncoaching_orders": sum(x["open_orders"] for x in workload),
            "recorded_overdue_orders": sum(x["overdue"] for x in workload),
            "recorded_due_next_seven_days": sum(x["due_next_seven_days"] for x in workload),
            "recorded_orders_without_deadline": sum(x["no_recorded_deadline"] for x in workload),
            "known_remaining_review_credits": sum(x["remaining_recorded_review_credits"] or 0 for x in workload),
            "orders_with_unknown_review_balance": sum(x["orders_with_unknown_review_balance"] for x in workload),
            "actual_remaining_service_minutes": None,
            "reason": "Recorded noncoaching obligations only; requires measured remaining work, complete provider evidence and coaching capacity before estimating actual hours.",
        },
        "recorded_buyer_counts": buyer_counts, "recorded_coaching_commitments": coaching,
        "provider_payment_evidence": provider_report, "questionnaire_evidence": response_report,
        "questionnaire_reminder_review": reminders,
    }


def fulfillment_queue(db, today, compare_payments, compare_responses):
    params = {"today": today.isoformat(), "compare_payments": compare_payments,
              "compare_responses": compare_responses}
    queue = [dict(row) for row in db.execute("""
        WITH review AS (
            SELECT row_number, service_id, due_date, work_type,
                CASE
                    WHEN disputed THEN 'Review dispute'
                    WHEN refunds_cents IS NULL THEN 'Reconcile refunds'
                    WHEN closed THEN NULL
                    WHEN work_type = 'Video review' AND available_credits IS NULL THEN 'Reconcile video credit balance'
                    WHEN :compare_payments AND provider_result <> 'Matched' THEN 'Reconcile Stripe evidence'
                    WHEN work_type = 'Coaching' AND period_end IS NULL THEN 'Verify paid coaching period'
                    WHEN :compare_responses AND work_type <> 'Coaching' AND undelivered
                         AND questionnaire_result IS NOT NULL AND questionnaire_result <> 'Matched'
                         AND questionnaire_result <> 'No matching response reference' THEN 'Reconcile questionnaire evidence'
                    WHEN :compare_responses AND work_type <> 'Coaching' AND undelivered
                         AND questionnaire_result = 'No matching response reference'
                         AND (intake_date IS NOT NULL OR accepted_date IS NOT NULL) THEN 'Reconcile questionnaire evidence'
                    WHEN status = 'Delivered' AND delivered_date IS NULL THEN 'Record delivery date'
                    WHEN follow_up_date <= :today THEN 'Follow-up due'
                    WHEN NOT undelivered OR work_type = 'Coaching' THEN NULL
                    WHEN accepted_date IS NOT NULL AND (intake_date IS NULL OR accepted_date < intake_date
                         OR intake_date < paid_date OR accepted_date > :today) THEN 'Reconcile acceptance dates'
                    WHEN due_date < :today THEN 'Delivery overdue'
                    WHEN due_date <= DATE(:today, '+2 days') THEN 'Delivery due soon'
                    WHEN :compare_responses AND questionnaire_result = 'Matched'
                         AND intake_date IS NULL THEN 'Record matched questionnaire in workbook'
                    WHEN intake_date IS NULL AND paid_date <= DATE(:today, '-3 days') THEN 'Review missing questionnaire'
                    WHEN intake_date IS NOT NULL AND accepted_date IS NULL THEN 'Review questionnaire'
                    WHEN accepted_date IS NOT NULL AND due_date IS NULL THEN 'Record delivery deadline'
                    WHEN accepted_date IS NOT NULL AND work_type = 'Video review' THEN 'Review private video delivery'
                    WHEN accepted_date IS NOT NULL THEN 'Prepare program for coach review'
                END AS action
            FROM fulfillment_evidence WHERE paid_date <= :today
        )
        SELECT row_number, service_id, due_date, work_type, action FROM review
        WHERE action IS NOT NULL ORDER BY due_date IS NULL, due_date, row_number
    """, params)]
    workload = [dict(row) for row in db.execute("""
        SELECT service_id, work_type, COUNT(*) AS open_orders,
               COUNT(CASE WHEN due_date < :today THEN 1 END) AS overdue,
               COUNT(CASE WHEN due_date BETWEEN :today AND DATE(:today, '+7 days') THEN 1 END) AS due_next_seven_days,
               COUNT(CASE WHEN due_date IS NULL THEN 1 END) AS no_recorded_deadline,
               SUM(CASE WHEN work_type = 'Video review' THEN available_credits END) AS remaining_recorded_review_credits,
               COUNT(CASE WHEN work_type = 'Video review' AND available_credits IS NULL THEN 1 END) AS orders_with_unknown_review_balance
        FROM fulfillment_evidence
        WHERE NOT closed AND undelivered AND work_type <> 'Coaching' AND paid_date <= :today
        GROUP BY service_id, work_type ORDER BY service_id, work_type
    """, params)]
    return queue, workload


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("workbook", type=Path, help="Local copy of the current private .xlsx file")
    parser.add_argument("--as-of", type=date.fromisoformat)
    parser.add_argument("--payments", type=Path, help="Optional private normalized Stripe evidence CSV")
    parser.add_argument("--questionnaires", type=Path, help="Optional private normalized response evidence CSV")
    parser.add_argument("--reminders-at", type=evidence_timestamp,
                        help="Report timestamp with UTC offset for manual 72-hour reminder review")
    args = parser.parse_args()
    today = args.as_of or (args.reminders_at.date() if args.reminders_at else date.today())
    print(json.dumps(summarize(workbook_records(args.workbook), today, payments=args.payments,
                               questionnaires=args.questionnaires, reminders_at=args.reminders_at), indent=2))


if __name__ == "__main__":
    main()
