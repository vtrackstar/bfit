# BFit business continuity and recovery runbook
2026-12-13 | Draft planning and synthetic tabletop only | companion to [business sustainability standard](BFIT-BUSINESS-SUSTAINABILITY-AND-SCALABILITY-STANDARD.md) and [technical scalability standard](BFIT-TECHNICAL-AND-SCALABILITY-STANDARD.md).
No production recovery, backup or incident response authorization, assignment of a family member, credential disclosure, paid provider change or live customer communication. Private operational inventory, contacts, actual contracts, credentials and incident records never in public GitHub.

## 1. Critical operations and fallback
Owner accountable until an authorized backup is appointed. Backup status UNKNOWN, not available by assumption. Maintain private dependency register and authority matrix: function, primary/backup, supported access, customer obligations and deadlines, recovery time objective (RTO: acceptable interruption), recovery point objective (RPO: tolerable data loss), escalation and evidence. Approve objectives based on contracts, safety, provider limits and verified restore before claiming service levels. Candidate priorities below are review order, not promised response times.
| Function | Fallback if unavailable | Resume evidence |
|---|---|---|
| Account/access and tenant isolation | Pause affected access/writes; protect remaining scopes | Verified identity, permission and revocation checks |
| Workout/nutrition history and sync | Preserve local records and queued writes; no destructive reset or guessed merge | Independently verified history, duplicate/conflict replay, tenant isolation |
| Stripe payments/fulfillment | Pause affected new admissions; reconcile receipts, outstanding orders/refunds and obligations | Independent processor/bank/ledger reconciliation and replay checks |
| Coaching commitments and support | Authorized qualified backup only; otherwise communicate delays and review lawful alternatives | Capacity, due dates, scope and client communication confirmed |
| School or athlete concern workflow | Only institution-approved personnel/processes; no assumption BFit monitors emergencies | Institution confirms routing, access, privacy and safeguarding; no school activation here |
| Public hub/storefront | Preserve stable links and information; stop broken checkout path where authorized | Verified hosted routes, accurate pricing and terms |
| Finance and taxes | Preserve source records, pause discretionary actions on discrepancies | Reconciled operating cash, restricted balances, statutory deadlines reviewed |

## 2. Incident procedure
1. Record detection time, affected scope, source and known facts; never log secrets or raw athlete records in public issues. Determine impact and whether there is immediate safety or security concern; use applicable emergency or institutional procedure.
2. Contain through explicitly authorized controls; preserve evidence, prevent duplicate payments/writes and unintended data access. Do not delete records to conceal discrepancy. Stop affected discretionary expansion, not automatically all service.
3. Identify authorized decision-maker, qualified backup and existing customer obligations. If unavailable, hold actions requiring them; no shared credentials or implied family authority. Review applicable notification obligations with qualified counsel and contracted institutions.
4. Diagnose using independent source records and approved runbooks. Restore only to isolated environment first where possible; verify backup age, integrity, schema/version, record identity, access isolation and recoverable gaps. No blind overwrite of production or replay of stale/duplicate data.
5. Record measured elapsed recovery and last recoverable point against approved objectives. Verify independent records and permissions; if evidence missing, hold. Owner/authorized incident lead approves staged resumption; monitor for recurrence and document lessons and follow-up.
6. Communicate accurate scope, known impact, next update and authorized alternatives to affected people when appropriate. Do not promise unverified recovery deadlines, clinical monitoring or continuous availability.

## 3. Founder absence exercises
| Duration | Proposed operating response |
|---|---|
| One day | Existing self-service features continue if healthy; preserve support/fulfillment commitments, review deadlines, suspend new discretionary decisions if no authorized backup. |
| One week | Inventory all due coaching, delivery, refund, payment and support obligations; qualified backup with scoped access where approved; otherwise communicate, pause new admissions and evaluate lawful delivery/refund arrangements. |
| One month | Reassess ability to fulfill all active commitments and renewal terms, cash reserve and statutory deadlines; approved continuity lead or managed service reduction/exit, with customer records export and notice where appropriate. |
No actual backup appointed, customer contacted, service suspended or access granted. Test against synthetic commitment calendar, then owner-approved real operational exercise with private data minimization. No unpaid productive work or credential sharing.

## 4. Tabletop and isolated restoration qualification
[Continuity helper](../technical/bfit/continuity.py), [tests](../technical/tests/test_continuity.py). Run python -m unittest discover -s technical/tests -p test_continuity.py -v. Seven local tests passed: missing authority on founder absence, outage RTO/RPO limits, unresolved cash mismatch, departing staff access check, privacy communications hold, successful isolated SQLite backup restore, corrupt backup rejection and live-use hold. Isolated drill backs up two fictional receipts, adds one later record, restores and checks integrity, exact record digest and explicit query filter; reports one post-backup record not restored. It does not exercise Supabase, actual provider recovery, production RLS, encrypted backup transport or sync replay. No real recovery time/loss measured; illustrative 60/10-minute tabletop values are test inputs only. Recovery gates are evidence prompts, not action authority.
Future operational drills: provider-specific sandbox restore, independent record count/history/hash and RLS authorization, credential revocation, offline queue replay, payment webhook deduplication and reconciliation, simulated 1/7/30-day absence against calendar, actual scoped backup role, notification exercise and business cash stress. Capture date, scope, inputs, expected/actual result, evidence, PASS/FAIL/HOLD, owner, remediation, retest and approved recovery objectives privately. Retest on material changes and proposed periodic review; no new scheduled task.
