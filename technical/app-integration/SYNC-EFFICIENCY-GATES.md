# Synchronization efficiency gates
Use one native rule implementation; avoid browser per request, unnecessary network and redundant payloads. Measure cold and warm latency, CPU, memory, bytes, storage/index overhead and contention before provider deployment. Keep guest path free of SDK/network. Prefer unchanged-revision no-op after authority verification, bounded request sizes, incremental records only after evidence-preserving migration. Do not weaken safety, history or account isolation for throughput. Current Node runner is a diagnostic candidate; package boundary is temporary in CI; browser parity and actual nonempty records, Unicode digest parity, timezone policy, worker reuse and authenticated transaction integration remain gates. No production provider or spending authorized.

## Transaction lock budget
Native review now runs outside the database connection and lock. Exact receipt, prior bytes, digest, revision and session guard are rechecked before atomic write. An abandonment during review wins; a concurrent identical commit returns replay only. No claim of production latency or throughput; benchmark lock hold time and repeated review work before live admission. Provider review adapter and real account UI remain separate gates.

## Measured baseline (2026-12-07)
Local-first run 47943592854, job 147063155505: browser cold process ms 700,713,693,446; Node 53,49,47,48. Means 638 and 49.25 ms; 92.28% reduction, 12.95x ratio. Four parity cases, including rejected inputs; not production throughput. Authenticated native HTTP fixture added using the existing assembled package, private temporary ESM marker and isolated database. Native nonempty workout, larger payload and cross-device actual browser tests remain required.

## Consent lifecycle
Resume is explicit, bound to the current paused control revision, and prohibited during deletion review. A change in consent generation during validation invalidates pending evidence; no automatic upload on resume. Existing history remains available for owner export. Production provider deletion and complete account export are not implemented.

## Storage qualification and export
Migration 013 stores owner-scoped exact raw record blobs and immutable revision manifests, preserving legacy snapshots. Benchmark 12 accounts x 10 revisions per mode, four workers, equal deterministic 8 KiB per-guide synthetic payloads, relation/TOAST/index growth, logical bytes, latency and exact readback. Legacy direct writes omit validation; latency is not a like-for-like speed claim. History export is bounded to 1000 revisions and 8 MiB; larger exports require manual review. This is synchronized training history, not complete provider or commercial account data. Permanent deletion remains gated by retention/hold policy, provider revocation and backup lifecycle; no destructive production operation authorized.

## Measured storage baseline
Run 47947129216: equal 3,963,372 logical bytes per mode, 120 commits per mode, 12 accounts, 4 workers; legacy relation growth 4,317,184 bytes, manifest 1,744,896 bytes (59.58% lower). Median 44.50 vs 106.66 ms; p95 54.81 vs 114.12 ms. Not equivalent latency paths: legacy bypassed review, manifest included synthetic review. Backup/restore verified. Four-guide sync remains blocked by native review; individual capture diagnostics added without changing admission rules.

## Focused debugging workflow
Run the focused native synchronization diagnostic using only Chromium and the exact pinned workout controllers. Capture-only mode exits after real workout generation, not after fabricated or modified records. The full three-browser suite remains required; focused success never admits production. No reusable customer data or credentials are uploaded.
