# BFit scalability skeptical closeout — December 5, 2026
Scope: PR #78, preparatory technical implementation, synthetic data only. No approval to merge, deploy, import real data, change price, author a client program, or activate sales. Existing commercial implementation is separate. Latest main inspected: 07d473cb2c8c19ddde31fc3c24620916d8831a90. PR is open/draft/mergeable at inspection. Changed paths are technical code/docs, two technical/pricing standards and technical CI; no website/checkout source changes. Mergeability is not integration approval.

## Evidence and defect corrections
Baseline revision 29d3fc0725dddbd8490ab1ddf04091ee2c62e9e5: technical foundation run 47561517491, 89 tests passed; PostgreSQL run 47561517509, five backend and two scale tests passed, five scale scenarios and isolated restore succeeded; coaching workflow succeeded; site smoke pending at inspection. Local PostgreSQL measured:
| Coaching accounts | One-time orders | Import ms | Median SQL read ms | Empirical p95 ms |
|---:|---:|---:|---:|---:|
| 10 | 25 | 20.72 | 41.51 | 51.73 |
| 25 | 100 | 22.92 | 34.66 | 42.51 |
| 50 | 250 | 35.30 | 35.56 | 43.93 |
| 100 | 1000 | 98.80 | 35.81 | 40.07 |
| 500 | 5000 | 355.94 | 39.81 | 43.15 |
Final cumulative DB bytes 10,148,887. 20 reads per scenario/five workers, disposable runner, nested snapshots, one invoice per client. Not production throughput, SLA, forecast, customer storage footprint or coach capacity. Restore verified rows, migrations and aggregate state in isolated DB; ownership and grants intentionally omitted. These are BEFORE added digest scans; do not claim same performance after hardening.
Hardening revision 59c1af87c819e62ba7ea0d5f3113370cab654072:
- Pricing: reduced-capacity weeks no longer count toward persistent demand pressure; minimum six comparable weeks at or above baseline median capacity. Provisional, not empirical optimum.
- Finance: stress scenario reconstructed from its template and assumptions, compared to recent history; overly optimistic receipt/cost baseline holds; historical cash and reserve guards retained. No employment or spending action.
- Database: exact normalized seven-record-group payload digest checked on read/replay in addition to manifest. Same-total altered marketing fixture detected inside rollback-only test. Catalog projections not covered by that payload digest; separate catalog comparison needed. Privileged actor replacing both rows and digest is not prevented. Unknown/noncontiguous applied migrations rejected.
- New tests and full workflow rerun required at final head; record actual conclusions, not expected success.

## Skeptical assurance matrix
| Area | Evidence / boundaries | Disposition for this prototype |
|---|---|---|
| Programming and evidence | 21 distinct workload measures, 11 validation adapters, fictional decision registry, immutable versions, separate planned/actual, safety holds and coach review; no new validated dosage rules | Structural testing only; owner-approved rules and independent cases/outcomes required before real drafting |
| Financial correctness | Integer cents, separate receipt and locked list MRR, known vs unknown fees, simulated cash and reserve gates, no profit/tax inference | Test fictional identities; real independent source totals, tax/expenses, adjustments, dispute and billing dates required |
| Pricing and capacity | Viral/sustained separation, protected rates, finite-horizon cohorts, reserved coaching and credits, no automated actions | Provisional thresholds and observed data needed; one-time historical price revision import currently intentionally holds if different from current catalog; must add immutable accepted-quote version contract before actual pricing changes |
| Data engineering | Strict schemas, no private fields, canonical snapshots, atomic lock/rollback, historical guards and checksum | Source adapters only normalized fictional files; real verified corrections, currency/as-of timestamps, invoice cycles, credit expiry and entitlement events not implemented |
| Security | Local bearer token, loopback host guard, restricted reader role, no write HTTP routes, mutation triggers, tested concurrent replay | Not production IAM, tenant isolation or tamper-proof ledger. Admin/direct insert bypass remains; database permissions/restore grants and dependency vulnerability review not certified |
| Recovery/performance | Actual synthetic PostgreSQL concurrent import, 5 scale scenarios, restore comparison; new scan costs require rebenchmark | No API load/SLA, year-long history, real backups, RPO/RTO, encryption/key custody, remote networking or disaster failover validated |
| Maintainability | Standard library modules and isolated optional backend dependencies, migration checksum, separate CI | Full dependency lock/SBOM/security scan, deployment/IaC, observability, secret rotation, schema correction/retention/restore permission tests before real operation |
| Existing ecosystem | 36 workbook canonical keys and IDs, 28 Lab mappings verified previously; preserve current authorities, no private data copied | Catalog correspondence only, real source semantics and access, latest main and applicable ECAS review before merge |
| User journey | Public resources unchanged; local synthetic review page is not a usable customer portal | No customer UX/accessibility claims; actual portal and user tests when justified |
| Operational economics | Time/cash constrained optimizer, conservative cost-value upgrade gate | Actual costs, capacity, workload, retention and performance observations needed; no automatic purchase |

## Finish line and future activation gates
Preparatory scope: local synthetic analytics/programming support, data ingestion, PostgreSQL backend, read-only FastAPI, role checks, concurrent import and recovery, benchmark, documentation and existing daily monitoring. No new parallel tasks or live ledger. Preserve PR as draft pending review. Do not continue adding unneeded hypothetical modules solely to claim production readiness.
1. Prototype release: exact final-head technical and backend CI, existing applicable site/coaching checks, latest-main review and owner-authorized merge. Review provisional methodology separately; no release of real services from PR #78.
2. Measurement: use existing restricted first-customer records; verify complete elapsed work and quality, pricing/demand and actual cash; no predicted actual performance from fixtures. Separate launch work remains independent.
3. Private integration when justified: independent provider/source evidence, versioned accepted quotes and credit terms, authenticated identity, field mapping and read-only shadow import, reconcile each order/invoice and control totals, observed correction/history/consent/retention semantics. Establish source ownership and correction protocol before migration.
4. Production release: real access isolation, permission audit, dependency scan/lock, encrypted backup/restore incl grants, monitored RPO/RTO, error/latency and security logging without PII, deployment/rollback and tested actual customer portal. Explicit approval. No infrastructure purchasing until justified by observed bottleneck and approved budget, except urgent security/integrity remediation.
5. Programming autonomy remains disabled until applicable owner decision/evidence records, held-out representative cases and prospective quality/safety validation; manual approval continues.
6. Daily ecosystem audit includes scalability branch, exact-head workflows, defects, scope and migration gates; no duplicate automation. No automatic merge or deployment.

All technical simulations are fictional, not actual commercial or medical outcomes. No paid infrastructure provisioned. Do not publish private IDs, credentials, customer information or real financial records.
