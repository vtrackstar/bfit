# Business operations acceptance matrix
All OPS cases below NOT RUN for this new handoff. Existing CI and prior provider read-only inventory are historical evidence, not a new PASS. Use fictional records in isolated fixtures/private disposable copies, actual provider reads only where authorized, owner-only delivery tests. Never fabricate customer orders or send a real customer message to test. Record exact revision, environment, expected/actual result, artifact/readback location (private when sensitive), reviewer and unresolved blocker. Cross-reference #96 A/B/C/E tests and #97 D/E; don't duplicate their tracker/coupon logic.

| ID | Case / fixture | Expected |
|---|---|---|
| OPS-A01 | Latest main and active PR files/contracts compared; baseline master exact name/ID/revision | Single authority and owner per interface; no overlap or stale target |
| OPS-A02 | Full provider pagination, live/test accounts, unavailable read, partial export | Explicit coverage and freshness; unknown not zero; no writes on incomplete evidence |
| OPS-A03 | Same checkout session, PaymentIntent and charge; recurring invoice; repeat event | Exactly one canonical collection/row; session is correlation, not another payment |
| OPS-A04 | Two references with identical amount/email; repeated buyer | Distinct legitimate orders, same buyer only after verified matching; never amount/name dedupe |
| OPS-A05 | Pending/unpaid/failed/test/expired session then async success | No receipt before confirmed paid state; one reviewable candidate after payment; recheck before action |
| OPS-A06 | Unknown provider link, mismatched currency/price, legitimate discount/tax, historical price change | Hold until exact approved service/version and amount breakdown reconciled; no repricing |
| OPS-A07 | Duplicate order IDs or payment refs including malformed existing row | All conflicts held; no cherry-picking or append |
| OPS-A08 | No paid records, empty export and empty ledger | Zero candidates, no dummy row or write; coverage known |
| OPS-A09 | Paid time missing, future, Eastern midnight/DST | Hold missing/future, correct actual completion date not checkout creation; exact timestamp check |
| OPS-A10 | Partial refund, full refund, dispute, fee absent vs known zero | Correct separate evidence/holds; no invented zeros or negative gross; owner resolves obligations |
| OPS-A11 | Formula-like identifier/text, unsupported archive or external link | No executed formulas, unsafe package or untrusted references; hold |
| OPS-A12 | Existing 15-tab XLSX and actual header/pivot/validation/defined names | Read-only baseline fingerprint; correct master, preserve existing source |
| OPS-A13 | Apply candidate one-row patch to disposable actual-format copy, first/last data row and table expansion | Only approved literal cells/needed table changes; no formula overwrite, all unaffected package parts preserved |
| OPS-A14 | Open/save/reopen in actual Excel, refresh existing receipt/workload pivot | No repair prompt; valid formulas, formatting, filters, pivot sources and totals match independent SQL |
| OPS-A15 | Two simultaneous proposed writes, master version changes, different editor | Compare-and-swap or proven exclusive lock; reject stale patch, preserve both legitimate records |
| OPS-A16 | Failure before upload, ambiguous timeout after upload, exact readback mismatch | Safe hold; read back before retry; no duplicate, restore only after approved reconciliation |
| OPS-A17 | Replay successful patch, corrected amount/row moved, missing header | Idempotent no-op on replay; explicit correction old-value/version check; hold schema drift |
| OPS-A18 | Restore backup of private test copy | Original digest/permissions/structure and totals recover; no overwrite of concurrent live changes |
| OPS-A19 | Historical Closed preview catalog label but active payment link; proposed new product not approved | Distinguish technical active vs approved service; only owner-approved label edit, no price/status promotion |
| OPS-B01 | Valid exact order/response/buyer/service/schema; missing reference or ambiguous email | Match only verified identity; hold ambiguity; no health data in report |
| OPS-B02 | Multiple responses, later correction, wrong form, coaching inquiry, completion claim | Separate purpose, no automatic conflation or duplicate accepted order |
| OPS-B03 | Repeated event, cross-event async success, concurrent acknowledgements | Shared production claim once per order/purpose; actual receipt proves send, not local transaction alone |
| OPS-B04 | Missing/invalid email, pre-send failure, quota, uncertain send/timeout | No wrong-recipient mail; bounded approved retry only on known not-sent; uncertain hold and Sent reconciliation |
| OPS-B05 | Confirmed paid 71h59m / 72h, complete response absent, missing timestamp, old snapshot | Reminder candidate only at/after 72 elapsed hours with sufficient fresh evidence |
| OPS-B06 | Response arrives just before send; opted out, prior reminder, refunded/disputed, paused, mismatch | Fresh reread suppresses/holds; no duplicate reminder or pressure |
| OPS-B07 | Forms/Stripe/Gmail connector unavailable or free task allowance unverified | Manual queue fallback, no claim of delivery or new paid task; do not change existing acknowledgement |
| OPS-B08 | Actual owner-only acknowledgement/reminder test, rendered mobile inbox, correct business account | Clear Coach Bryan copy, order correlation and receipt match; no fake paid customer, no real customer delivery |
| OPS-B09 | Program paid but intake incomplete/safety unclear; coaching inquiry before payment | Hold prep/acceptance, private owner review and safety referral as applicable; no automatic enrollment |
| OPS-B10 | Accepted intake, deadline across weekend/holiday, delivery delayed, correction | Use actual current terms/calendar; preserve timestamp and obligations; no invented delivery promise |
| OPS-B11 | Partial video pack, repeated delivery, remaining credits; 30-day coaching invoice/renewal/refund | Correct credit/paid-through queue, no double receipts or auto acceptance |
| OPS-B12 | Delivered plan exact approved version/digest, confirmed start vs unconfirmed start; #96 unsupported profile | Only approved eligible enrollment review through shared adapter; no duplicate welcome or premature support |
| OPS-B13 | New self-directed plan vs personalized plan vs old free resource | Consume finalized #97 offering/delivery contract; no forced intake or paid support on ineligible resource |
| OPS-B14 | Private data export/access/deletion request and service owner exceptions | Use approved private systems and retention procedure; no customer records in GitHub, no sensitive values in summary |
| OPS-C01 | Two paid orders, fee/refund/cost unknown vs known, gross target month boundary | Pivot/SQL receipt parity; complete net/contribution blank until complete, correct month/timezone |
| OPS-C02 | Partial/full refund across months, payout delays, disputes | Separate purchase-cohort receipt view from dated cash view; no double count or false available cash |
| OPS-C03 | Zero/missing/positive minutes, shared work and admin, failed/refunded work | Comparable known-minute denominator, explicit coverage, no division by zero, include cost/time burden |
| OPS-C04 | Repeat customer/one-time vs recurring, lead without payment, duplicate inquiry | Unique buyers, correct cohorts, no fake conversion/MRR or duplicate revenue |
| OPS-C05 | Overdue, due today, next 7 days, missing deadline, remaining review credits, expiring coaching | Accurate queue and separate paid-through/commitment evidence; unknown workload distinguished |
| OPS-C06 | Actual existing pivot refresh, filter/date ranges, private Excel reopen; compare SQL | Same verified inputs and period, expected totals, formula/pivot preservation, accessible owner view |
| OPS-C07 | No actual sales, incomplete source, proposed product, unlinked acquisition | Zero only for confirmed empty population; unknown rates/cost/forecast; no synthetic data in real reporting |
| OPS-D01 | Sudden viral burst, lower capacity week, repeat sustainable demand | No automatic hiring/price action; observed demand vs actual receipts; reserve existing workload |
| OPS-D02 | Capacity forecast with all 36 services/new approved offering, incomplete time/retention | Use measured scope and provisional scenarios, unknown until evidence; no unsupported model output |
| OPS-D03 | $10k/$15k gross target with expenses, processor delay, tax reserve, outstanding obligations | Gross not owner income; cash and reserves distinct, no double counting or tax advice |
| OPS-D04 | Multi-month cash downside, benefit replacement, actual owner requirements unknown | No full-time recommendation from one good month; review alternatives and conservative assumptions |
| OPS-E01 | Compare latest main, #96/#97 status, current provider links/terms, scope and version | Reconcile interfaces and approved offers; no competing changes or live activation by assumption |
| OPS-E02 | Required independent source, real Excel and private provider evidence unavailable | BLOCKED or NOT VERIFIED; never mark pass based on synthetic CI |
| OPS-E03 | End-to-end first verified paid journey incl. intake/delivery/start where relevant | Evidence at each stage, no fake paid sale; owner review required; unresolved actual customer verification labeled |
| OPS-E04 | Exact-head CI, postmerge checks and actual deployed/private readback | All applicable checks pass, correct source/runtime/provider version, record remaining limitations |
| OPS-E05 | Rollback after failed write or notification release, existing obligations and history | Safe revert/disable only affected feature, preserve real orders, reconcile unknown sends, no blind retry |
| OPS-E06 | Public guides, Hub, Tiiny and all existing paid offers unaffected | No unexplained layout/route/price/terms change; if affected, apply full #96 visual and ECAS gates |

| OPS-E07 | Exact rendered copy across affected Hub, Tiiny, Stripe, Forms, email, private workout/print/backup and offline states | Beginner understands offer, next step and exceptions; exact approved terms, safety, reward and storage semantics match; no stale unavailable/unsupported promises; record independent reader and provider evidence separately. |

## Release rule
Each case classified applicable / not applicable with reason, then pass/fail/blocked/not run. No material in-scope blocker waived. Separate code merge, owner-only activation, live automated writes, live reminder and actual customer verification. A dry-run merge is not authorization to send or charge. Existing launch terms/legal requirements remain independent. No automatic promotion based on this matrix.
