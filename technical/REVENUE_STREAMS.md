# Pass 2 — change impact, historical receipts and owner-time economics
Synthetic only; no new product sold or enabled. Reuses registry identities and lifecycle; no external connector, real records, checkout, or live pricing.

## Shared impact and adapter contract
product_impact.preview produces exact revision-bound, read-only field diff, model-specific affected systems, outstanding commitments and blockers. It is a checklist, not proof of cross-system integration or approval. Model-specific required contract areas:
| Model | Billing / independent evidence | Delivery / obligation | Work basis |
|---|---|---|---|
| Individual program | accepted quote + verified capture | versioned reviewed plan and delivery | orders |
| Video pack | accepted pack quote + capture | immutable issued credit quantity, reserve/consume/refund events | credits |
| Individual coaching | locked agreement + unique paid period | ongoing check-ins/calls/messages and cancellation terms | active clients |
| Download | accepted quote + capture | versioned file access, refund/revocation rules | orders + maintenance |
| Course | accepted quote + capture | course access/version and support | learners + maintenance |
| Membership | locked renewal + paid period | entitlement windows, cancellation/grace | active members + maintenance |
| Affiliate | independently reconciled partner commission, reversals | referral disclosure, no assumed customer entitlement | conversions + content maintenance |
| Licensing | executed contract, invoice/payment reconciliation | seat/access scope, renewal and support | contracts + maintenance |
| Group coaching | locked member agreement and paid period | group capacity, cohort scheduling, participant privacy | sessions/groups + member support |
Only existing three have lifecycle fixture eligibility. Prospective entries are explicit requirements and planning work bases, not actual payment/fulfillment adapters. Model-specific provider evidence, entitlements and corrections required before real activation.

## Accepted terms / offline normalized adapter
revenue_receipts.reconcile accepts strict typed fictional fixture records, schema v1, independent count/amount/known-fee manifest, unique event/payment per batch, exact accepted commitment/revision and locked terms, one one-time charge or unique monthly paid period per commitment. Current catalog price is never substituted. Unknown fees preserve unknown complete net. Does not persist, verify provider authenticity, authorize collection, track subscription status/period eligibility, validate refunds across periods, handle proration, partial credits, or perform source export. Real immutable quote/order mapping and historical integration into PostgreSQL snapshot v2 are outstanding; do not claim the existing backend importer is updated. Exact source mapping remains private. Existing source authorities unchanged.

## Time protection and economic comparison
revenue_planning.review compares at most 12 discrete options (up to 4096 subsets), common 4–52 weeks, explicit expected and adverse workload/cash scenarios. Reserve existing obligations, protected time, admin and buffer before incremental options each week; no using an average to conceal a busy week. Explicit end-horizon ongoing stress reserve, especially recurring/group/membership/licensing, plus cash outlay cap without relying on future receipts. Setup, maintenance, support, delivery, admin and rework separated. Gross, refunds, fees, incremental cash and acquisition costs separated; contribution not profit/tax/cash balance, owner time excluded from cash but shown in minutes and contribution per hour. Compare best modeled stressed contribution with least total stressed time meeting operator-selected contribution target; neither auto-selects offers or prices. Mutually exclusive alternatives and verified nonoverlap required; no forecast inferred from volume. Input scenarios are whole-week owner estimates, not an automatic volume-to-price generator; work basis labels and group presence validation do not prove actual delivery time. Stress must not reduce total workload/cost or increase receipts; actual independent scenarios, ongoing future obligations and quality/fit require owner evidence. No measured free time or revenue claim. Protected minutes subtracted from declared pre-protection budget (avoid subtracting twice). A week with zero capacity permits no work. No calendar scheduling, daily SLA, uncertainty interval, cancellation or cross-product substitution model. No production spending.

Run python -m technical.bfit.revenue_planning and unittest discovery. Pass 3: local owner-facing dry-run interface, exact revision/diff and fixture change workflow, skeptical checks, clear readiness limits. Real source adapters, production IAM, provider integrations, accepted quote backend migration and actual data remain deployment dependencies, not silently marked implemented.

Pass 3 hardening: stress must not reduce any individual labor or cash cost component; continuing digital, course and affiliate models also require a final-week ongoing reserve. See PRODUCT_MANAGEMENT_CLOSEOUT.md. Conservative fixture policy, not observed performance.
