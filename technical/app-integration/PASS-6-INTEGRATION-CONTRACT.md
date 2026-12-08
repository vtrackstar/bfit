# Pass 6 — integration and revision contract (2026-12-08)
Scope: isolated fictional staging, inherited Pass 5 closeout 500805cf29ef6d3166bc5b61677d634a4b096c72. No live account, client, workbook, payment, appointment, message, public or paid activation.
## Evidence joins and boundary
Use the existing restricted master, Programming Lab, approved Forms, verified Stripe and Gmail delivery records. No new spreadsheet, scheduler, entitlement or send queue. These are proposed evidence mappings; actual provider schemas and connector authorization require separate read-only verification.
| Workflow | Independent readback required | Stop if |
|---|---|---|
| Intake and acceptance | approved form response ID, stable client ID, coach acceptance, terms version, verified capacity window | missing, duplicated or cross-client link |
| Service period | verified payment/order, accepted service terms, effective timestamps/timezone, refund/dispute/cancellation | stale, unmatched, incomplete or disputed |
| Check-in | selected fields + recipient + current plan revision + explicit consent, immutable request ID | fields changed, missing consent or private access |
| Included video | original coaching obligation ID, accepted review limits, restricted footage and review evidence, unique receipt | reused proof, safety concern, incorrect allowance |
| Coaching response | human approval, matching request and feedback, claim/receipt readback | unclear delivery; reconcile rather than repeat |
| Consultation | response receipt separately from verified appointment occurrence/completion | no appointment evidence; obligation stays open |
| Revision | current accepted terms, exact prior plan, human-approved revision, confirmed delivery receipt, independent restricted artifact readback, trusted broker + native adapter | active workout, safety hold, changed predecessor, revoked rights, missing evidence |
| Workload | complete nonoverlapping source snapshot, matched task IDs, remaining estimates separately from actual time, verified deadlines | incomplete snapshot; capacity unknown |
## Decisions
P6-EV-001: symmetric evidence identity across ordinary and included coaching obligations, including same-task feedback/receipt collision. Preserve rejected bytes. No migration of old records. Ambiguous historical journals need reviewed recovery, never silent repair.
P6-EV-002: a delivered consultation response does not prove a completed consultation. Keep open and in review; unknown completion date and no inferred duration. Follow-up deadline does not inherit original video delivery due date. Preserve obligations even after service ends.
P6-EV-003: read-only coaching revision handoff reuses existing reference lifecycle; never writes active plan pointer. Current synthetic execution adapter is personalized-kind only; coached reference preview is not a coached native execution adapter. Need separately qualified coached snapshot/adapter and private entitlement boundary before actual training. No implicit plan activation from approval or delivery.
## Integration rehearsal plan
1. Use synthetic explicit source readbacks; validate stable identity, immutable terms and period, receipt uniqueness, source freshness, complete coverage and changed-source rejection.
2. Verify partial/outage responses, interrupted writes and stale readback retain last confirmed records; no automatic resends, cancellations or admissions.
3. Reuse existing claims/receipt workflow, current private broker and reference lifecycle; do not make local booleans production authority.
4. Verify exact current workbook/form/service catalog and provider permissions in a separate restricted audit. No private data in repository or CI artifacts; no unapproved provider operations or cost.
5. Retain evidence and unresolved owner decisions; real consultation completion, private coached native execution and exact accepted terms remain independent gates.
