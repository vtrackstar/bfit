# Synchronization efficiency gates
Use one native rule implementation; avoid browser per request, unnecessary network and redundant payloads. Measure cold and warm latency, CPU, memory, bytes, storage/index overhead and contention before provider deployment. Keep guest path free of SDK/network. Prefer unchanged-revision no-op after authority verification, bounded request sizes, incremental records only after evidence-preserving migration. Do not weaken safety, history or account isolation for throughput. Current Node runner is a diagnostic candidate; package boundary is temporary in CI; browser parity and actual nonempty records, Unicode digest parity, timezone policy, worker reuse and authenticated transaction integration remain gates. No production provider or spending authorized.

## Transaction lock budget
Native review now runs outside the database connection and lock. Exact receipt, prior bytes, digest, revision and session guard are rechecked before atomic write. An abandonment during review wins; a concurrent identical commit returns replay only. No claim of production latency or throughput; benchmark lock hold time and repeated review work before live admission. Provider review adapter and real account UI remain separate gates.

## Measured baseline (2026-12-07)
Local-first run 47943592854, job 147063155505: browser cold process ms 700,713,693,446; Node 53,49,47,48. Means 638 and 49.25 ms; 92.28% reduction, 12.95x ratio. Four parity cases, including rejected inputs; not production throughput. Authenticated native HTTP fixture added using the existing assembled package, private temporary ESM marker and isolated database. Native nonempty workout, larger payload and cross-device actual browser tests remain required.

## Consent lifecycle
Resume is explicit, bound to the current paused control revision, and prohibited during deletion review. A change in consent generation during validation invalidates pending evidence; no automatic upload on resume. Existing history remains available for owner export. Production provider deletion and complete account export are not implemented.
