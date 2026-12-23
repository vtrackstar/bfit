# BFit business qualification and private data contract
2026-12-13 | Draft | Companion to [sustainability standard](BFIT-BUSINESS-SUSTAINABILITY-AND-SCALABILITY-STANDARD.md), [continuity runbook](BFIT-BUSINESS-CONTINUITY-RUNBOOK.md), [BI](../technical/BI.md) and [finance](../technical/FINANCE.md). Planning and synthetic qualification only; no new live integration, access grant, financial transaction, price, entitlement, employment or school authorization.

## 1. Source authority and private reconciliation
Keep the existing private Master Acquisition Workbook as business reconciliation/control source until an owner-approved replacement passes parallel reconciliation. Do not add a competing ledger or copy private records into GitHub. Stripe is payment evidence, bank statements are cleared cash evidence; neither alone proves earned revenue, fulfillment or contract scope. Actual provider interfaces, export schemas and access are not yet verified by this document.
| Source | Required evidence | Reconcile with |
|---|---|---|
| Processor | Immutable payment/refund/dispute/fee/settlement identifiers, gross, currency, tax, fee, net, status and timestamps | Bank payout, order and receipt lineage; distinguish settlement from sale |
| Operating bank | Cleared movements, opening/closing cash, transfer pairs | Processor settlement and non-processor expenses; no duplicate gross receipt |
| Tax/reserve accounts | Actual segregated balances, dated transfers and obligations | Operating bank; transfer is not expense or tax liability |
| Orders and subscriptions | Accepted terms, locked price, paid status, effective dates, cancellation and fulfillment | Processor and private workbook; invoiced vs collected vs service value |
| Institutional agreements | Authorized payer, sites/seat scope, term, invoice due/cleared dates, refunds/credits and renewal | Contract and bank; school separate authorization; no roster/health data in BI |
| Fulfillment and support | Outstanding credits/work, due date, time and owner/authorized backup | Orders/contract, workload and restricted obligation policy |
| Acquisition | Unique qualified leads, source, stages, mature conversion, attributable costs/time | Paid cohorts; no referral assumption or causal attribution |
| Provider usage | Meter unit, period, quota, measured peak, invoice and cost basis | Provider invoice and usage; shared cost once |
| Owner financial requirements | Actual personal budget, reserve, benefits, time and agreed risk tolerance | Private owner review only; not customer or public reporting |

Import contract (design, not implemented): source system + stable source ID + transaction type + revision + exact event/cleared dates + timezone + currency + integer minor units + source lineage + scope + completeness + independent reconciliation status. Version mapping, retain corrections/reversals with original reference; don't silently replace history or guess dates. Classify net bank settlement versus gross receipts/fees by explicit bridge; pending, failed, disputed and refunded amounts separately. Sales tax excluded from modeled income; no double-count tax transfer, restricted stock or owner draw. Record opening balance and restricted stock independently; do not derive both solely from the same event stream. Unsupported event types (financing, transfer-back, chargeback reversal, sales tax) remain HOLD until mapped; never force them into operating cost. Duplicate identifiers within source/scope, conflicting revisions, missing close or mismatch block qualification. Reconcile a small private sample in read-only mode, then a full complete period; retain export/rollback and source audit trail; no new automation until separately approved.

## 2. Metric registry
All metrics carry unit, period, source revision, scope, as-of, completeness, observed/synthetic status and reconciliation result. Unavailable actual values are unknown, not zero. No mixing independent demo totals.
| Metric | Definition and required basis |
|---|---|
| Gross cleared receipts | Tax-exclusive gross cash receipts before separately reconciled fees/refunds; cleared date, not invoice date |
| MRR | Normalized active recurring contract value; exclude one-time sales and independent coach receipts; annual contract equivalent not annual cash |
| GRR/NRR | Opening paid cohort, churn/contraction (plus expansion for NRR); exclude new/reactivated; zero denominator unknown |
| Renewal retention | Renewed / eligible due contracts, by comparable term and cohort; no right-censored future renewals counted |
| Direct contribution | Matched receipts or service value minus explicitly scoped delivery costs/fees/refunds; basis named |
| Economic surplus | Contribution less shared overhead and imputed owner labor once; not tax return profit |
| Operating cash | Cleared opening balance plus receipts minus cleared cash outflows and actual transfers/draws |
| Uncommitted cash | Operating cash minus restricted obligation stock; segregated tax cash not included twice |
| Cash floor breach | Earliest dated observed/fictional close below approved floor, including opening; daily/weekly separately |
| Owner utilization | Protected commitments plus delivery, support, onboarding, admin, maintenance and rework minutes / available minutes; missing workload HOLD |
| CAC/payback | Matched acquisition cash/time for paid cohort; payback only from realized comparable contribution; no extrapolated lifetime value |
| Concentration | Revenue and cash exposure by controlling payer/channel/product, not duplicate school memberships |
| Free cohort cost | Actual attributable provider cost, onboarding/support time and agreed subsidy budget; no assumed referral income |
| Infrastructure headroom | Measured usage versus matching meter and verified limit; latency/concurrency separately |
| Continuity evidence | Scope, expected vs observed result, record reconciliation, recovery time/data-loss evidence and approved objectives |

## 3. Qualification matrix
Statuses refer to development evidence, never blanket production readiness.
| Workstream | Evidence at prior/current checkpoint | Remaining gate |
|---|---|---|
| Strategy and founding cohort | Owner accepted direction, draft records | Actual terms, costs and separate institutional authorization |
| Annual/60-month and portfolio | Synthetic tests and prior technical CI | Real inputs, dated pipeline/renewal assumptions, full forward downside |
| Cross-model monthly adapter | Prior technical CI passed | Actual private source mapping, weekly time and matched date coverage |
| Daily/weekly/monthly cash | 7 calendar tests and independent finance CI fixture; 5 new evidence tests | Actual decision adapter fixture in newest CI; private bank/processor evidence |
| Dashboard | Prior full-generation technical CI; 25/25 combined local harness for recent changes | Newest full CI, full wrapper browser/accessibility audit |
| Standalone preview | Generated markup rendered in Chromium at 375/768/1280px; seven tables captioned, labeled focusable regions, anchor targets, no page errors/external requests | Direct file navigation blocked in test environment; test used generated markup; not a comprehensive assistive-tech audit or full dashboard wrapper |
| Continuity | Six tabletop checks, isolated SQLite restore/corruption test | Actual authorized backup roles, provider-specific isolated recovery, measured RTO/RPO, replay and tenant isolation |
| Actual finance and BI | No data connected by this work | Owner-approved private source mapping, complete reconciled periods, verified permissions/export/restore |
| School/clinical/PRS | Separate draft synthetic/research scope | Scientific/ethical/privacy/insurance and authorized institutional gates; no real student/patient data |

## 4. Release boundary and operating review
Keep current app release isolated. This draft business work has no public deployment or payment/price action. Before synthetic closeout verify latest technical CI, independent matched-date fixture and full generated dashboard; document unresolved failures. Before operational activation require private source/access qualification, reconciliation and owner approval. Before real continuity qualification require authorized provider environment, approved recovery objectives and independent recovery evidence; no blind replay or production overwrite. No automatic hiring, pricing, borrowing, owner withdrawal or employment exit based on a dashboard scenario. Use weekly operations/monthly reconciled finance/quarterly strategic review; thresholds trigger review, not an automatic action. No new scheduled task. Preserve approved obligations and complimentary terms; zero personal-network referrals in base planning.


## 5. Read-only pilot preparation and settlement bridge
2026-12-13. [Settlement bridge](../technical/bfit/settlement_bridge.py), [tests](../technical/tests/test_settlement_bridge.py). Eight local tests passed; matching code/test blobs 0b081e1ebe588635941c396cc3529be9a455290d and a03dde6a92c8226171476aa025907b61e0b17536. Combined local executive/operational harness 37/37 passed. This is a fictional closed-settlement adapter, not an actual Stripe API integration or production accounting engine. Accepts explicit fictional USD payment/refund/fee components, positive processor payout and independently specified one-to-one positive bank credit, complete scope assertion, unique source IDs, valid event/payout/cleared dates and exact cents. Requires gross components minus refunds and fees equal payout AND bank credit. Emits cash-calendar component events on the bank-cleared date, never also adding the net bank deposit as revenue. Preserve processor event date separately for payment/fulfillment reporting. Example $150 gross ($100 recurring, $50 one-time), $20 refund, $6 fees, $124 net payout cleared Jan 8 2027; independent daily balances from $100 to $224 reconcile with existing calendar. Duplicate, missing, mismatched, out-of-order or unsupported input holds. Completeness assertion is a fixture input, not evidence that a provider export is complete. No inferred revenue recognition, zero-sales claims, bank or payment connection. Pending/unmatched payouts, negative payouts, partial/batched bank settlements, sales tax, foreign currency, disputes, corrections, adjustments and opening processor balances are explicitly outside this subset; do not misclassify them. No automated tax allocations.
Pilot sequence (future authorized read-only use):
1. Confirm exact existing private workbook and relevant tabs/revisions; use prior header reconnaissance in [SOURCE_RECONCILIATION](../technical/SOURCE_RECONCILIATION.md), recheck source semantics before using records. Preserve existing IDs/fields; no duplicate ledger.
2. Agree one closed historical period, allowed sources, responsible owner, access and secure private location. No real customer contact details, health records or credentials needed for financial matching. Use minimum required fields and restricted access, no public repo or reporting uploads. Verify actual export format, test/live distinction, source counts and control totals. Do not change source records.
3. Reconcile one small eligible closed settlement (or test fixture if none exists) through processor components, payout and independent cleared bank evidence; separately reconcile non-processor expenses, actual transfers and restricted obligation stock. Exception queue stays private; unresolved items excluded from qualified totals but reported as incomplete coverage, never silently dropped. A partial sample cannot establish actual monthly cash or profit.
4. After explicit review expand to one complete month, then 13 dated weeks where available; check opening/closing independent balances, full payout/fees/refunds/tax treatment, timing, fulfillment and active contract scope, distinct IDs and no duplicate bank receipts. Reconcile against workbook and finance/calendars. If unsupported event class exists, qualify mapping before complete-period status. Missing actual time/cost/retention remains unknown.
5. Parallel read-only output compared to existing private records; retain dated evidence, counts, totals, discrepancy disposition and mapping revision privately. Approval required before dashboard actual-data view or automation. No payment, transfer, spreadsheet edit, bank setup, billing, pricing or personnel action authorized. A real private sample and actual source-access mapping have not been performed in this batch.
Integration checkpoint: PR #136 at cc391a72f18d368c2ca874b6eb2e9fa34bc3c026 reported mergeable, with three technical workflows successful and site smoke still running. Comparison to main reported 60 commits ahead, 118 behind, 36 changed files at inspection; moving branch counts are not permanent. GitHub mergeable alone does not qualify updated main. Preserve draft and reconcile current-main differences in a separately controlled integration pass; no merge/rebase performed here. Latest settlement code CI remains pending.
