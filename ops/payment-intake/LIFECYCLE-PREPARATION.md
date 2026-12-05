# Launch-first lifecycle preparation — December 4, 2026

Source-only candidate. Reconciles the independent prompt audits and the owner's goal of preparing reusable components before Work. Read QUICK-INSTALL first. No customer data, secrets, live changes or approval of new commercial terms. Keep free publication independent.

## One state model; separate financial and operational status
| Stage | Entry / next action | Boundary |
|---|---|---|
| Inquiry received | Short screening, Stop / Review / Eligible | Owner reviews; no Checkout on hold |
| Eligible reviewed | Verify service, contact, quote, terms | One order-specific Checkout |
| Checkout pending | Private session/order ID; authenticated Stripe retrieval | Expired/unpaid not paid |
| Paid verified | Exact account, session, line, PaymentIntent, charge, amount, currency, buyer, refunds/disputes | Reserve matching questionnaire notice |
| Intake pending | Send correct form/version/order reference; acceptance is not receipt | Proposed Day 3/7 reminders and Day 14 review; never auto-refund |
| Intake received / clarification | Verify reference, contact, route, version | Conflicting/duplicate answers require review, no automatic latest-wins |
| Intake accepted | Owner review, complete and suitable | Proposed delivery clock begins once payment verified AND intake accepted |
| Programming started | Record actual start separately | Proposed refund cutoff; no artificial backdating |
| In development | Private working copy, coach authors | No auto-prescription |
| Delivered | Owner approval, fresh payment/safety recheck, verified private access | Record delivery; proposed seven-calendar-day correction window |
| Participating / paused / not completed | Service-appropriate feedback | No implied ongoing coaching or time-based completion |
| Completion reviewed | Owner verifies evidence and rule | Separate certificate, optional feedback, offer |
| Exception | Expired, cancelled, refunded, disputed, safety hold, uncertain send | Hold appropriate actions, preserve records |

Keep financial, intake, fulfillment, notice and completion states distinct. Individual Coaching acceptance remains manual. Proposed clocks and refund/correction terms require owner approval.

## Polling alternative, not yet a production decision
Existing Sandbox bridge retrieves known sessions directly via authenticated Stripe API. Evaluate restricted Apps Script polling for low volume instead of a public webhook lacking signature headers. No automatic replacement of the existing production signed-webhook gate. Require durable order/screen/session/payment uniqueness, restricted key, reservation/locking, bounded retry/backoff, pause switch immediately before sends, ambiguous-send review, postpayment refund/dispute reconciliation, fresh verification before fulfillment, outage recovery, permissions, quota and actual provider tests. No real customer records in Script Properties. Inspect existing restricted records and XLSX before adding or converting a ledger; avoid duplicate financial stores. Reference backend remains undeployed.

## Consolidated decisions (no production defaults)
D01 tax: unresolved. D02 proposed 3-business-day delivery: verified payment plus accepted intake; confirm calendar/zone. D03 proposed refund before actual programming start, correction window, cancellation and clarification: review terms. D04 manual per-request suitability review before Checkout preserved. D05 screening/referral rules, age/US and service-specific eligibility: verify latest approved standards. D06 Glutes audience conflict: owner decision, no invented gender question. D07 proposed Day 3/7 reminders, Day 14 paid review and silent resumable unpaid inactivity; confirm notice anchor and calendar zone. D08 sender/reply-to, commercial permissions, opt-out/postal address, privacy notice, retention/deletion/incident handling: private review before live forms/messages. D09 coaching inquiry open/paused: check actual deployment, not stale README. D10 private delivery/correction method. D11 pilot size, assisted vs automatic routine messages, polling vs signed relay: owner decisions, no arbitrary mandatory ten-order pilot. D12 completion rule and certificate design: owner approval. D13 proposed 25% first charge, 30-day redemption, once per buyer, no stacking: review final terms, permission and production authorization. D14 operational record/XLSX access: inspect before conversion/creation. D15 public source exposure: no real keys, personal information, private form IDs or signed links; inspect history/artifacts and secret scanning; no repo relocation without owner decision.

Record dated explicit owner decisions, not presumed latest file. Resolve dependent blockers only. Keep private data and operational checkpoint in restricted records.

## Prepared but disabled
- BFitLifecycleDraft.gs: pure Sandbox decision planner, no IO/trigger/send/issuance/discount. Not installed with existing bridge. Only integrate after private adapter and durable reservation review. Replace rather than parallel-run old single-reminder planner. Day 7 supersedes missed Day 3; day 14 review is idempotent upsert intent. Local date inputs must originate in approved business timezone. Receipt is not inferred.
- lifecycle-policy.example.json disabled; no production authority.
- lifecycle-communications.draft.json extends existing eight templates; no sends.
- lifecycle-forms-and-certificate.md: family contracts, feedback questions, certificate wording and layout data. Not actual Forms or Slides.
- One actual complete initial customer journey plus actual branch, price, order and recipient checks for all four; repeat full journeys only where distinct behavior/regression warrants. Actual test receipt/access/failure evidence remains required. No arbitrary three-mailbox demand where unavailable.

Launch critical: actual forms, payment and email, order matching, owner review/private delivery, durable restricted records, exceptions, approved privacy/commercial policies. Later but prepared now: completion, certificate, feedback, incentive and future family branches. Never make optional enhancements a launch blocker unless an approved promise requires them. No live changes.

## Business continuity and future changes
Read [BFIT-BUSINESS-OPERATIONS-AND-CONTINUITY-STANDARD.md](BFIT-BUSINESS-OPERATIONS-AND-CONTINUITY-STANDARD.md) for customer, payment, capacity, outage, privacy and growth exceptions. The bundled scenario register is the risk-based acceptance contract; the extra messages are disabled manual drafts. Reuse existing records and controls. Validate applicable launch safeguards without building every future case. D16–D21 extend the existing decision register; no new commercial policy, production automation or scheduler is approved.


## Dec 4 owner decision reconciliation / ECAS handoff
Retrieve PR #73 and docs/BFIT-PREWORK-DECISION-RECONCILIATION-2026-12-04.md, PR #72 (merged ECAS), and PR #71 video service handoff. The initial four program price/duration mappings are unchanged. Policy choices are owner-confirmed (3/7-day reminders, day-14 unpaid inactivity/paid personal review, one feedback reminder maximum, eligible paid completer 25% first month once/30 days, completion/achievement recognition); deployment remains disabled. The pure lifecycle draft now requires a verified no-pending-reply state for reminders and inactivity; adds an unpaid inquiry reminder intent that cannot reissue Checkout. Adapters must obtain current trustworthy reply/response/payment/eligibility state and suppress notices on ambiguity; no sends or trigger installation. Actual Forms, mailbox, Stripe and delivery checks still required. Keep video-review credit workflow separate from four-program allowlist; do not install a second backend. No automatic free-milestone certificate issuance; implement separately against actual verified achievement and private consent/access as approved. See ECAS capacity, privacy, tax and terms gates. No production approval or new customer promise from this update.
