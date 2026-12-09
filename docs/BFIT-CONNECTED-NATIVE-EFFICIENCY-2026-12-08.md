# Connected beta: native coverage and efficiency continuation (2026-12-08)
Scope: isolated development, synthetic only; based on connected baseline 16e90f96493bf7895ba453439bb080532380290d. Published beta stays unchanged. Reuse final Pass 9/10 build, validators, receipt/manifest storage and optimization gates; do not wholesale merge the diverged app branch into main.
## Reconciliation map
| Family/key | Existing validation | Observed history / recovery boundary |
|---|---|---|
| Push-up / bfit-first-pushup-v1 | generated validState | history; draft/check progress/pause |
| Pull-up / bfit-first-pullup-v1 | generated valid + pullInterruption | history; interrupted native attempt |
| Pistol / bfit-first-pistol-squat-v1 | journal decode / previewRestore | replay journal; active session/referral |
| 5K / bfit-first-5k-dev-v1 | validateSnapshot | state.history; active/pending/paused and separate attempt marker |
| Glutes / bfit-glutes-v1 | routine structural + semantic checks | records/reviews, selected sets, outcome, interruption/hold |
| Mobility / bfit-mobility-draft-v1 | same routine review, movement engine | plan/archive histories, paused/hold; legacy arrays require separate adaptation |
| Conditioning / bfit.conditioning.public.v1 | appRestore + public profile/dose constraints | app.history.logs, active timer/warnings/pain |
| Keep Moving / bfit-50plus-v1 | routine structural + semantic checks | reviews, settings, confidence/reviewRequired |
| Weekend Warrior / bfit-weekend-warrior-v1 | routine structural + semantic checks | logs, interruptedSeconds/timerAttempt |
Shared safety ledger, receipts, source writer, unknown rows and identity are independent authority gates. Preliminary routine checks do not establish append-only history, restore or sync eligibility. No widening allowlists.
## Efficiency decision
Reuse the existing four-family native review bridge. Skip repeat review only for identical revision and ordered raw rows within one request. Compare exact bytes rather than relying on hash equivalence; no cache across calls, subjects or dates; no new dependencies, storage, network or UI. At most four request-local entries. Test measures validator invocation counts, not latency or energy. Full parity, real nonempty records and sustained benchmark remain necessary.
## Qualification
Existing all-nine cross-origin browser rehearsal now profiles actual synthetic record UTF-8 bytes and reports validation/recovery coverage, no raw customer data. It uses the sealed diagnostic package, not a fresh live host verification. Existing source pin and seal assertions stay intact. New baseline exercises repeated vs distinct native review and history-loss rejection. Tests must be checked at the exact branch head. If old seal or build drifts, stop and reconcile; never change a seal to make a test pass.
## Next
Confirm exact-head CI; compare latest Hub storage schema and live-host build provenance; characterize per-family retained history and native recovery, then prove two-source non-destructive continuity including actual legacy mobility array conversion. Extend server contracts only after native semantic equivalence and history preservation are demonstrated. Reuse measured manifest storage and bounded request/lock design; benchmark cold/warm actual all-nine payloads, CPU/memory/bytes and no-op, burst and contention before any sandbox admission. No production credentials, data, deployment, paid provider or real accounts.
