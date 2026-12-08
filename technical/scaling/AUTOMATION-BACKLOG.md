# BFit automation and scaling backlog

Updated December 5, 2026. This is a Work handoff, not permission to deploy untested workflows or alter accepted customer terms.

## Reuse the working systems

PR #85 merged at fa1000219fcacfe6b7685cd28ce3d214ec73a9fe after six passing PR workflows. The hosted Hub and Tiiny journeys were subsequently verified. The 34 active one-time links (28 programs and six video reviews), 36 active prices, nine post-payment forms and one coaching inquiry were confirmed. Premium is $199 and Elite is $499 every 30 days. Coaching requires the questionnaire and owner acceptance before payment. Both existing email workflows are active and passed owner-only fictional tests. Preserve their one-action design and verify actual free-plan limits.

Reuse the existing private Acquisition Workbook, Programming Lab, Forms, Apps Script and [PR #69 evidence](https://github.com/vtrackstar/bfit/pull/69). Earlier inquiry-first and longer billing assumptions are superseded.

## Owner's technology preference — Dec 5, 2026

Prioritize pivot tables, SQL and Python before new JavaScript. Work should deliver functional improvements and owner-readable examples, not another architecture plan. Use pivot tables in the existing private workbook for order, fulfillment, revenue, exception and capacity summaries; reconcile the underlying records before trusting totals. Use SQL for joins, unique identities, duplicate detection, payment/refund reconciliation, status and time-window queries. Use Python for validation, transformations, program draft preparation, capacity and profitability calculations, tests and reusable reporting. Keep Zapier as the existing event/email automation layer. Reuse already installed scripts and existing Python/SQL modules; introduce new JavaScript/Apps Script only if a specific necessary integration cannot be achieved more simply, securely and economically with the preferred tools. Explain the specific gap and trade-offs before adding it. Avoid new paid infrastructure, avoid unnecessary migration, protect private data, and preserve manual professional review. Sequence implementation according to dependency (clean records before reports), not language for its own sake.

## Work priorities

1. Reconcile Stripe payments, form responses and existing workbook with stable order/session IDs; never put private data, secrets or provider mappings in GitHub.
2. Implement unique event/order keys, atomic claim before sending, safe retries, ambiguous email delivery reconciliation, delayed payment success/failure, refunds/disputes, missing or invalid email, and mismatched responses. A durable step alone does not prove cross-event duplicate prevention.
3. Prepare draft plans using the existing Programming Lab and evidence standards; professional review and approval before delivery. Keep footage private, coaching acceptance manual and paid-period obligations accurate. Track actual time, capacity, deadlines, revenue and quality.
4. Consider one 72-hour missing-questionnaire reminder as described below; do not build fallback guides. Prefer the existing Zapier/workbook integration and proven free-compatible tools; use existing native Google automation only where needed, with installed script, account, authorization and limits verified. Preserve current live acknowledgement.
5. Build owner exception queue, recovery, backups, versioned product mappings, contribution/capacity reporting and product lifecycle. Reuse existing technical modules; no unnecessary backend migration.

## Missing questionnaires — simple follow-up (not live)

Owner prefers the simplest sustainable approach. Do not build or promise 28 supplemental fallback guides at launch. Keep the existing immediate purchase email. During Work, consider a single friendly reminder after 72 hours from verified payment if no matching completed questionnaire is received. Use the existing order ledger and free-compatible native automation where practical; otherwise retain manual follow-up. No additional reminder sequence is necessary. Keep personalized fulfillment available under the agreed terms and resolve incomplete orders individually before applicable deadlines. Do not substitute a general guide, automatically close an order, deny a refund, or change customer terms.

Draft reminder: Hey! Just checking in — I haven't received your training questionnaire yet. Whenever you're ready, you can complete it here: [questionnaire]. Your answers help me put together your program around your goals, schedule and equipment. If you need more time or have questions, just reply to this email. Thanks, Coach Bryan — BFit Training.

Before enabling, test paid-order/response matching, exact reminder timing, duplicate prevention, late responses, payment exceptions, missing email and provider failures using isolated fictional data and owner-only messages. Check payment and response again before sending. Hold ambiguous cases for owner review. No live reminder has been activated. Video reviews and coaching keep their existing separate follow-up processes.

Supplemental educational guides remain an optional future product idea only if actual demand justifies the work.

## Launch verification separate from scaling

Stripe public terms and privacy settings require owner access. At the last provider check, none of the 34 links required a terms checkbox. Verify approved public terms and effective disclosure before enabling it. Registration, taxes and insurance remain independently unverified. Use actual paid-order evidence to verify the live journey. The master workbook contains no fictional orders.

The [private workbook report](../README.md#private-workbook-reconciliation) now uses available Stripe and Forms evidence in the owner queue and summarizes the next seven days of delivery work and remaining recorded review credits. Keep the existing workbook as the source you update and refresh its PivotTable. Notification claims are still proven only in the local Sandbox fixture. The live Zapier workflows and manual questionnaire follow-up remain in use.

## Weekly program support — owner direction December 6
See [weekly program support](WEEKLY-PROGRAM-SUPPORT.md) and [draft message library](weekly-program-message-library.json). Reuse current fulfillment records and native scheduler only if needed. Activate only after product eligibility, rendered language audit, private owner-only delivery and retry/opt-out tests. No new spending or changes to current prices or personalized fulfillment. Existing notification workflows stay unchanged.
