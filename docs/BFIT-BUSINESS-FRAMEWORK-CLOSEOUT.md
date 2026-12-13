# BFit business framework — operating guide and qualification closeout
2026-12-13 | Draft PR #136 | Synthetic decision-support scope only.

## Start here
This is the navigation and operating guide, not a replacement standard or an additional ledger. Use the [sustainability standard](BFIT-BUSINESS-SUSTAINABILITY-AND-SCALABILITY-STANDARD.md) for policy, [qualification and private data contract](BFIT-BUSINESS-QUALIFICATION-AND-DATA-CONTRACT.md) for metric/source definitions, [BI instructions](../technical/BI.md) for the single local reporting entry point, and [continuity runbook](BFIT-BUSINESS-CONTINUITY-RUNBOOK.md) for operational disruption. Existing pricing, demand, capacity, technical, privacy and safety standards remain authoritative; unresolved conflicts hold the affected decision. PR #145 contains the separate Coach Mode/PRS research and commercialization direction; do not treat either draft as merged or production-ready.

Accepted business direction: software-first, initially founder-led, equitable bounded complimentary founding access, independent coaches retain their own receipts, zero assumed network referrals, no mandatory percentage or family payroll. Public paid subscriptions and qualified institutional contracts are primary scalable revenue; existing coaching, programs and reviews support early cash. $15k+/month is a long-term gross revenue objective, not a prediction or owner income threshold. School/clinical scope remains separately gated; no personal arrangements or private data in public records.

## Model ownership and overlap review
Keep one entry point for reports, one authoritative private reconciliation process and explicit model boundaries. Overlapping examples are deliberately separate sensitivity/verification tools; do not add their totals or use different horizons as equivalent. Do not delete existing models or alter their public interfaces solely because newer prototypes overlap.
| Decision or evidence | Primary tool | Supporting or separate tool | Boundary |
|---|---|---|---|
| Existing service inventory and obligations | portfolio.py, canonical catalog | optimizer.py | Four-week protected service capacity; no SaaS assumptions |
| New service alternatives | revenue_planning.py | optimizer.py | Bounded weekly options vs exact restricted service mix; not whole-company cash |
| Mature subscription mix | mix_review.py | sustainability.portfolio | Static stress grid, no onboarding/renewals; candidate only |
| Subscription movement and rates | retention.py | grandfathering.py, pricing.py | Closed paid cohort bridge; preserve locks, no auto pricing |
| Institutional scope/term/cash | institutional.py | separate Coach Mode foundation | Multi-site term/seat evidence, not actual school permission |
| Monthly joint reconciliation | decision_support.py | retention, institutional, sustainability, scale_resources | Direct adapter, explicit data and shared cost once; no automatic forecast |
| Early commercial sensitivity | integrated.py | family_scenario.py | 12-month illustrative scenarios; family payroll alternative superseded as baseline |
| Strategic 3/5-year path | long_horizon.py | forecast.py | Deterministic capacity and conditional transition vs short-horizon backtesting; neither actual forecast |
| Workforce and provider alternatives | scale_resources.py | mix_review, decision_support | Separate intervention comparison until dated cash/workload integration |
| Dated cash and reserve evidence | cash_calendar.py | sustainability.liquidity, finance.cash_report | Same actual dates/stock, daily and weekly closes, full months only |
| Cross-horizon cash check | operational_evidence.compare_months | cash_calendar, decision_support | Match only explicit same-scope complete months, no assumed allocation |
| Owner transition discussion | finance.transition_review | long_horizon | Actual requirements, six reconciled months, linked forward downside; simulated transition not authority |
| Customer acquisition and value | acquisition.py, cohort_value.py, advanced_bi.py | forecast.py | Observed matched cohorts required; no inferred LTV or causal attribution |
| Business continuity | continuity.py, continuity runbook | technical recovery standards | Isolated synthetic restore and tabletop only |
| Presentation | dashboard.py | executive.py, executive_charts.py | Local HTML/JSON, existing report retained; no second datastore |

A future implementation should reuse validated helpers, not recreate existing calculations. The remaining 12/60-month scenario overlap is intentional: independently parameterized scenario exploration vs explicit monthly evidence. Direct weekly cash and staffing links, provider cost measurement and actual source ingestion are not finished. Track them as dependencies, not as completed features. Retire a helper only after equivalent outputs, migration and regression evidence and owner-approved scope review.

## Operating playbook
- Weekly: review upcoming fulfillment and credit deadlines, support workload, paid/complimentary use, qualified leads, dated cash and mismatches. Protect existing clients first. Escalate missing evidence or breached limits; no automatic discretionary commitments.
- Monthly: reconcile processor gross/fees/refunds with bank cleared receipts and separate reserve balances; reconcile actual workbook/order/subscription/obligation records; calculate MRR, GRR/NRR, realized contribution, acquisition cost, cash, concentration and protected capacity. Review variances against previous scenarios with assumptions/version recorded. Unknown stays unknown. Use a single private decision log: date, evidence, options, risks, approved action, owner, review trigger, outcome. Do not put private data into repo.
- Quarterly: compare product/market evidence and actual profitability, review free-cohort costs, technical headroom, risk register and continuity evidence. Evaluate whether a service should grow, improve, narrow or sunset; honor existing terms and lawful transition.
- Annually: review goals, personal requirements/benefits, reserves, legal/tax/insurance, provider dependency, long-term strategy and recovery objectives. No new automation, task or paid tool authorized by this guide.

## Local reporting and charts
Run `python -m technical.bfit.dashboard --html /tmp/bfit-synthetic.html` from repository root; omit --html for JSON. The full dashboard is local, read-only and synthetic. Four visual comparisons added to the executive section: signed annual economic results, five-year scenario small multiples on common $0-based scale, mature-month feasible revenue with $15k reference, and signed 13-week cash minima with $6k reference for the existing demo. Direct labels, explicit zero/reference, exact nearby tables, missing values not rendered as zero, escaped labels, SVG descriptions, no external assets/scripts. Do not add independent scenario totals. The reference lines belong to these fixed demonstration assumptions, not actual approved thresholds. Use charts to identify patterns and tables/records to confirm decisions. Do not host private data publicly.

## Qualification and unresolved gates
At exact checkpoint c1a315acaea02bf9970500ccdf618cde88357d1e: technical foundation, PostgreSQL backend and coaching regression success; site smoke in progress. New chart module, executive integration and tests locally verified (29/29 combined harness, four additional chart tests) at exact matching blobs 0e8671413bafaaa0985e4cf8d4fa83850be8b612, 2f694909cc2a548654958eeb4f79ac13ef3ff577, 79c8a406ea0a0cde39051fd54018de79d7241747. Standalone generated markup checked in Chromium at 375/768/1280px: no document overflow, four chart figures, six labeled trend SVGs, seven captioned tables, anchor targets and focusable labeled table scroll regions, no page errors or external requests. Full wrapper browser and assistive-technology audit not performed here. Latest code/closeout CI must be rechecked at exact head.

| Gate | Status / condition |
|---|---|
| Owner strategy and model boundaries | Established in draft |
| Synthetic financial/retention/workforce/institutional examples | Tested at earlier checkpoints |
| Matched daily/weekly/monthly examples | Passed prior technical CI; only fictional fixtures |
| Executive visual report | Local regression and standalone layout checks passed |
| Final exact-head CI and integration/main conflicts | Pending verification; do not merge or release on partial evidence |
| Actual private data mapping and reconciliation | HOLD: no actual source authorization or full source mapping in this work |
| Continuity in real provider environment | HOLD: actual approved backup role, objectives, isolated restore, replay and access evidence |
| Commercial launch, school/clinical/PRS, spending and employment decisions | Separate gates; not authorized by this closeout |

Next work is closeout validation and owner-approved operational readiness, not adding independent demo models indefinitely. Verify final workflows, review merge/rebase against the protected current release without merging unapproved changes, then use the private data contract to plan an authorized read-only pilot mapping. No actual financial/customer data, live provider changes, pricing, payroll, purchases, school access or current app deployment occurred in this batch.


## Read-only pilot preparation checkpoint
See section 5 of [qualification and data contract](BFIT-BUSINESS-QUALIFICATION-AND-DATA-CONTRACT.md) for the bounded settlement crosswalk and future private pilot sequence. Settlement bridge and eight tests qualified locally; 37/37 combined executive/operational harness tests passed. Gross receipts, refunds and fees map to a single independently confirmed bank payout, with cleared date retained for cash reporting; unsupported cases HOLD. Actual records and source access not connected. At prior exact head cc391a72 three technical workflows passed, site smoke remained in progress. Main comparison then reported 60 ahead/118 behind, 36 changed files, mergeable but not latest-main-qualified. Do not merge or rebase the active release from this checkpoint; controlled integration and exact-head qualification remain pending.
