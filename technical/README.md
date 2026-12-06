# BFit Python / SQL foundation (synthetic only)

Run from repository root, Python 3.11+; no pip dependencies:
```sh
python -m unittest discover -s technical/tests -v
python -m technical.bfit.demo
```
The demo creates an in-memory SQLite database, imports the public program and video catalogs without assigning proposal service IDs, inserts fictional financial and workload records, and prints aggregate JSON. No server, network, Forms, Stripe, emails, customer data, real ledger, payments, or exercise prescriptions. All rows are synthetic. Do not use the schema for production: PostgreSQL migrations, privacy, permissions, payment evidence, atomic credit operations, subscriptions, identity and actual intake integration require a separately reviewed implementation. Catalog price history is versioned in the projection. The existing workbook is authoritative for real operations.
See ../docs/BFIT-TECHNICAL-AND-SCALABILITY-STANDARD.md and DATA_CONTRACT.md.

## Capacity stress simulator
Run `python -m technical.bfit.simulator` for twelve fictional four-week scenarios (10/100/1,000 one-time requests, steady/burst arrivals, unrestricted/guarded acceptance). See SIMULATION.md for assumptions and limitations.

## Pricing review
Run `python -m technical.bfit.pricing` for fictional sustained-demand versus viral-shock and candidate-price comparisons. See PRICING.md. No price actions or real trials.

## All-service pricing and shared capacity
Run `python -m technical.bfit.portfolio`. All catalog services share one time budget; coaching starts reserve recurring time and require renewal evidence. See PORTFOLIO.md.

## Grandfathered pricing
Run `python -m technical.bfit.grandfathering` to model immutable price versions, protected recurring rates and accepted quotes. See GRANDFATHERING.md.

## Service mix and business intelligence
Run `python -m technical.bfit.optimizer` for restricted exact service mix planning and `python -m technical.bfit.dashboard --html /tmp/bfit-synthetic.html` for local fictional BI report (JSON by default). See BI.md.

## Acquisition intelligence
Run `python -m technical.bfit.acquisition` for synthetic channel, campaign, resource, cost and repeat-purchase cohorts plus source-spike review. See ACQUISITION.md.

## Predictive business intelligence
Run `python -m technical.bfit.forecast` for synthetic forecast backtesting, workload/revenue scenarios and expansion readiness. See FORECAST.md.

## Financial intelligence
Run `python -m technical.bfit.finance` for fictional cash reconciliation, six-month downside scenarios and full-time transition discussion gates. See FINANCE.md.

## Programming intelligence
Run `python -m technical.bfit.programming` for a fictional coach-input-driven strength-week draft and workload checks. See PROGRAMMING.md. No client prescription or release.

## Universal programming data
Run `python -m technical.bfit.training_data` for synthetic multimodal workload records, plan versions, actuals and review routing. See TRAINING_DATA.md.

## Consolidated six-pass handoff
Run `python -m technical.bfit.universal_builder` and `python -m technical.bfit.cohort_value`. See CONSOLIDATED_CLOSEOUT.md for executable scope, production design drafts and remaining dependencies.

Run `python -m technical.bfit.advanced_bi` for synthetic seasonal and marketing allocation benchmarks.

## First-customer measurement
See PILOT_HANDOFF.md; run `python -m technical.bfit.pilot` for fictional stage-completeness and net-receipts checks. Reuse existing private workbook and Lab; no new ledger or customer-data import.

## Data engineering
Run `python -m technical.bfit.ingestion` for synthetic versioned full-snapshot imports, reconciliation and duplicate protection. See DATA_ENGINEERING.md.

## Local backend integration
See [backend/README.md](backend/README.md). Dedicated synthetic PostgreSQL migration, normalized cross-family imports and read-only FastAPI routes. Separate integration workflow; no actual provider data or deployment.

## Technical scalability and recovery
See [backend/SCALABILITY.md](backend/SCALABILITY.md) for synthetic local access controls, concurrent import testing, growth benchmarks and isolated backup/restore.

## Final scalability audit
See [SCALABILITY_AUDIT_CLOSEOUT.md](SCALABILITY_AUDIT_CLOSEOUT.md) for measured baseline, hardening changes, skeptical review, limits and future release gates.

## Universal product lifecycle
See [PRODUCT_LIFECYCLE.md](PRODUCT_LIFECYCLE.md); run `python -m technical.bfit.product_lifecycle`. Synthetic lifecycle registry, configurable coaching snapshots, prospective model contracts and safe retirement review.

## Revenue-stream comparisons
See REVENUE_STREAMS.md and run `python -m technical.bfit.revenue_planning` for bounded fictional expected/stress portfolio and minimum-time target alternatives; historical quote reconciliation and read-only impact checks are separate modules.

## Local product management console
Run `python -m technical.bfit.product_manager --interactive` (disposable local fixture) or `--demo`. See PRODUCT_MANAGEMENT_CLOSEOUT.md. No live product updates or persistent customer records.

## Deferred launch automation
See [scaling/AUTOMATION-BACKLOG.md](scaling/AUTOMATION-BACKLOG.md). Manual paid operation and separate service-specific approval do not require completion of all automation; preserve the existing approved purchase flow and verified actual manual service requirements.
