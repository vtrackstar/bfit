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

## Private workbook reconciliation

Run from the repository root with a local copy of the existing Excel master. Python uses the standard library, opens the workbook read-only, and keeps the SQL tables in memory.

```sh
python -m technical.bfit.operations "/private/path/BFit Master Acquisition Workbook.xlsx"
```

The report uses the **Orders & Fulfillment** tab. It holds all copies of duplicate order IDs or payment references. The money section shows verified collections by service and original collection month. Recorded refunds are grouped with their original purchase because the workbook does not date each refund separately. Incomplete refund or fee records and unresolved disputes keep complete net receipts blank. Contribution deducts documented direct order expenses from net receipts. Leave expenses blank when unknown. The hourly figure uses only rows with both known net receipts and positive measured minutes. Business profit also needs overhead and any other expenses that are outside this ledger. The report counts an active, recorded coaching entitlement once per subscription and shows paid periods ending within seven days. Use that list and your available hours to decide whether to accept a new client.

For an independent comparison, pass optional private CSV extracts that cover the same orders and period as the workbook. Headers are:

- `--payments` uses `payment_ref,service_id,gross_cents,currency,status,livemode`. Normalize Stripe payment identity to the exact reference used in the workbook, match service through the approved private mapping, and use integers in cents, `usd`, `paid` and `true` for a verified live payment. Keep failures and test payments labeled as such. Missing comparisons are only meaningful within the export's coverage.
- `--questionnaires` uses `response_id,order_id,buyer_id,service_id`. Confirm the order reference and customer identity privately before assigning the workbook buyer ID. Export identities only. Do not include email addresses, health answers or footage. Duplicate response IDs and mismatched buyer or service IDs stay in the review queue.

The [SQL](sql/016_workbook_operations.sql) groups duplicate keys before it sums receipts. It uses a left join for payment and response evidence so missing records are visible. The [Python CLI](bfit/operations.py) reads only the required columns and returns amounts in cents and Excel row numbers for follow-up. Keep any extracts and report output in private storage. Refresh the existing Excel PivotTable after entering verified rows. The Python report and Excel pivot do not write to Zapier, send emails, create orders or replace the workbook.

The owner queue uses the export comparisons when supplied. Resolve Stripe mismatches and conflicting responses before preparing work. A matched response that has not been entered in the workbook is a record update instead of a reminder. An accepted program with a recorded deadline appears as work to prepare for coach review. The seven-day workload counts overdue work, upcoming deadlines and orders without a recorded deadline. It also shows remaining recorded video credits, including partially delivered packs. Coaching obligations are reported separately by paid period. Use complete exports for the orders under review and keep the last owner review before delivery.

Use `missing_payment_reference_details` to look up verified live USD payment references absent from the workbook, and `unlinked_response_details` to look up responses whose order reference is absent. Confirm that the workbook and each export cover the same period and use the same reference format. Review repeats and conflicting references before recording an order, and confirm the buyer and service before linking a response. Stripe details show one entry per reference and hold duplicate evidence for review. The Forms count includes all export rows, while its details show each response and order pair once. These exceptions stay out of receipt totals until you reconcile them in the workbook.

The Sandbox claim helper in [integration_contract.py](bfit/integration_contract.py) reserves one notification per order and purpose in a transaction. A replay or a different event for the same order cannot claim a second send. A process crash after reservation or a missing delivery receipt requires mailbox reconciliation before retry. Concurrency, isolated backup/restore and duplicate tests use fictional inputs. The live workflow is not wired to this helper.

For manual 72-hour questionnaire reminder review, use fresh, complete Stripe and Forms extracts. Append the optional `paid_at` column to the Stripe headers and use the confirmed payment completion timestamp with seconds and an offset. Leave unavailable timestamps blank. Pass `--reminders-at 2026-12-06T09:00:00-05:00`, replacing the example with the current time and local offset. This sets the report date unless you also supply a matching `--as-of`. The `questionnaire_reminder_review` list contains workbook row numbers for paid one-time orders with matching Stripe evidence, no recorded follow-up, and no matching or conflicting response in the Forms extract after 72 elapsed hours. The general owner queue still flags missing intake by calendar date for investigation. Before sending a single manual reminder, recheck the live payment, response and Sent folder, confirm the recipient, then record the follow-up date after sending. The report neither sends email nor tracks mail receipts.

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

### Review proposed entries for missing payment references

The existing private workbook report now adds `provider_payment_evidence.entry_review` when `--payments` is supplied. It lists unlinked unique live paid USD evidence with positive amounts and recorded completion timestamps as **draft** values for four existing ledger columns (Stripe reference, Service ID, Payment date in Eastern time, Gross collected). It holds duplicate, non-paid, non-live, non-USD, incomplete and future-dated evidence; references already present in any ledger row are not proposed again. Supply `--reminders-at` with both evidence files to check exact timestamp rather than date only. System timezone data for America/New_York is required. Confirm the service mapping, live payment, refunds/disputes, order and buyer identity, applicable billing and remaining required columns privately before recording a row. The report never marks the proposal verified, sends emails, writes to Excel or assumes that a normalized export is provider authentication. Existing workbook pivot and formula preservation remain mandatory before any automatic in-place writer is approved. The draft report is private; never commit its output, provider mappings or customer details.


## Sprint performance analysis (coach pilot prototype)
Run `python -m unittest technical.tests.test_sprint_analysis technical.tests.test_sprint_dashboard -v` for the CSV preview contract, descriptive analysis and local dashboard checks. Run `python -m technical.bfit.sprint_dashboard --html /tmp/bfit-sprint-demo.html` to render a synthetic local HTML preview. See [SPRINT-ANALYSIS.md](SPRINT-ANALYSIS.md) for the required/optional field dictionary and comparability rules, and [templates/sprint-test-template.csv](templates/sprint-test-template.csv) for the blank import header. This is an in-memory preview/analysis engine only: no athlete records are persisted, no coach authentication or tenant boundary exists, and it is not connected to the public guest app or timing devices.
