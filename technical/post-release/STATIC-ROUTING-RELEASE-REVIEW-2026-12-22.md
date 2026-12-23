# Guest static routing and monitoring — release review, not deployment authority

## Production closeout — December 22 ET / December 23 UTC

**Deployed and verified:** PR #262 merged exact retained-evidence correction at `e7bb0987e6e080041048285a552d4e22f3c0482c`, superseding the historical temporary publication hold below. Protected [run 51208962592](https://github.com/vtrackstar/bfit/actions/runs/51208962592) production job 158170579797 passed preflight, current-version guard, deployment and 16-request readback at 00:33 UTC. Direct provider inspection verified v22 `eb85fb3b-dfa8-4a19-b56a-7290f9efb20d` at 100% traffic; selective API/nutrition Worker-first routes, unchanged binding names and persistent observability in script settings: 1% sampled logs, query redaction, traces/issues disabled. The exact v21 application seal/cohort and all user-facing functionality are unchanged. Owner selected Free and closed-beta physical-device checks after release; no paid service or account activation. Production evidence artifact 17609124590 SHA-256 `74b5ef8099cdeb77a0dbd68c6faa6419a531931f32511f21e832c5fdabc1a7d6` expires 2027-01-22T00:33:18Z. Earlier review expiry limits reuse for a future release, not the validity of this completed deployment. Retain evidence in authorized storage if needed before expiry. Physical devices, public guide metadata reconciliation and actual production usage comparison remain open. Monitor using existing reviews; no repeated high-volume production scans or automatic spending. See [canonical state](../../docs/BFIT-CURRENT-STATE.md). No automatic rollback or reuse of the v21 expected-version workflow.

## Version 21 final qualification — passed December 22, 2026

Both exact-origin local runtime jobs passed on Ubuntu 24.04: [51168629741](https://github.com/vtrackstar/bfit/actions/runs/51168629741), head `0d89949ab6c8c80efadfe6894a96259a465c6727`, Chromium 158032397803 and WebKit 158032399485. Both configurations: 236 exact asset hashes and headers, 15 boundary probes, 181 offline files, two damaged files repaired, interrupted recovery with old cache/records preserved, explicit encrypted insert-only restore (7 rows), no upstream offline traffic. Both engines: 205 to 28 installation-related Worker invocations; 236 to 22 asset sweep. These are local measurements, not live billing savings. Physical-device acceptance remains separate.

Exact read-only release review [51186343917](https://github.com/vtrackstar/bfit/actions/runs/51186343917), head `036ff95bc8e8c5aaa4593df09212b842c60cc95f`, job 158093749993, PASS: authenticated library archive and combined review ZIP, verified 236/181 assets, exact delta and 29 mutated plus 29 missing gate input rejection tests. Artifact `17599584197` (`verified-routing-release-review-only`), digest `sha256:42668c94489dbb88899eafdbb5bec4dc21dc6cdea3586d2c0568501e2b4153c6`, expires 2026-12-29T22:27:35Z. Combined review artifact 17592656108 expires earlier, 2026-12-29T20:40:30Z; requalification required after that boundary. No production admission or provider write. Historical hold/retest notes below remain evidence, not current test results.

**Publication still held:** `.github/workflows/bfit-routing-only-production.yml` has an unconditional hold and stale final qualification/review pins. Do not dispatch it in this state. The final protected workflow must be reviewed and updated to use the successful run/commit/artifact identities above and verify the authenticated archive before enabling owner-only dispatch. Prior attempt to edit the protected workflow was blocked by the tool; do not work around the block. Require the reviewed exact main SHA, expected v21, Free plan, explicit device decision, owner confirmation and existing protected environment approval. A separate release must preserve the v21 seal, Worker, headers and bindings; no automatic rollback to v20.

> **Superseding baseline (December 22, version 21): HOLD publication.** The protected library release [51162499522](https://github.com/vtrackstar/bfit/actions/runs/51162499522) published Worker version `b6501c87-2b2b-49d1-b778-f4aff288ab9c` and seal `192848349d68f7e70696ddbb384af80ad32b1e6775da74418e9be24ffe399cca`. The prior v20 evidence below is historical only. Main reconciliation `008bc70798beaadaaaacc4fbadba66db336e013c` preserved all infrastructure files and library release source. New qualification uses authenticated library artifact 17590687098, 236 sealed files, 181 offline files, cohort `33f85a2b2fdb3c84a327eb6a25f5e3736d65ee2a05fb10cddc16c38e2518b9b0`. The same exact Worker and security headers are preserved. Combined config dry-run [51164341025](https://github.com/vtrackstar/bfit/actions/runs/51164341025) passed; receipt artifact 17592656108, digest `sha256:39f862e84ad7a5db5c005517407bdbe615d3751d2f34c1cf8608a3c95bd177fc`, expires 2026-12-29T20:40:30Z. Chromium in [51164284865](https://github.com/vtrackstar/bfit/actions/runs/51164284865) passed (205 versus 28 install invocations, all security/repair/restore/recovery tests). WebKit baseline interrupted recovery assertion failed because the new cache was still visible after registration settled. Do not waive this failure. Rerun [51164855503](https://github.com/vtrackstar/bfit/actions/runs/51164855503) requires observable cache cleanup, without manipulating the cache in the harness. Exact release review [51164710326](https://github.com/vtrackstar/bfit/actions/runs/51164710326) correctly rejected unsuccessful qualification evidence. Re-pin only after both engines pass; update protected production workflow, verify exact new review and current main, then obtain owner dispatch and environment approval. Prior v20 production pins must not be used. No provider mutation or production savings claimed.

Tracks [#255](https://github.com/vtrackstar/bfit/issues/255). Scope: preserve the existing guest Personal app origin, sealed application, storage, headers, API denial and binding names. Do not enable accounts, subscriptions, new services, remote storage or paid infrastructure.

## Verified baseline and qualification

- Published normal v20 package seal `0e0f2291fdeb234b6e46ddb487737f01b29189709bd39d276667e4d19a3d12e6`; 236 inventoried assets, 181 offline files. Production publication run [51147662492](https://github.com/vtrackstar/bfit/actions/runs/51147662492).
- Actual v19/v20 provider asset routing at inspection: `["/bfit/api/*","/bfit/app/*"]`; html/not-found handling both none. No current provider admission is implied.
- [51151157839](https://github.com/vtrackstar/bfit/actions/runs/51151157839): pinned Wrangler 4.171.1, exact byte/header/status comparison, 236 versus 22 invocations, 181 versus 22 offline file requests, 15 boundary probes.
- [51153724078](https://github.com/vtrackstar/bfit/actions/runs/51153724078): Chromium and WebKit exact-origin local HTTPS, repair and encrypted export/first-use restoration, 205 vs 28 cohort-asset invocations (86.34% less), zero upstream/blocked offline attempts.
- [51155358946](https://github.com/vtrackstar/bfit/actions/runs/51155358946), exact head `0f4bbc652e468edd13793f7ea03eac2fb856f52e`: both engines and both routing configs pass interrupted transition, retention, waiting activation, compatible recovery (234 sealed files, 179 offline), encrypted backup and restoration. Seven blocked install-worker.js update checks in Chromium in each configuration, zero in WebKit. No offline upstream requests; records unchanged. Synthetic data only.
- [51154309592](https://github.com/vtrackstar/bfit/actions/runs/51154309592): all desired observability fields supported by pinned schema and dry-run accepted.
- Combined routing + observability review [51155996305](https://github.com/vtrackstar/bfit/actions/runs/51155996305): success, job 157988594440 directly emitted BFIT_ROUTING_MONITORING_COMBINED_REVIEW_PASS. Artifact 17589082080, sha256:3dcccd0670a1856e95be940649f052596689b1ae6d38a4002ee7cd2ae3c26a90; expires 2026-12-29T20:01:04Z. Local config SHA-256 d086bb7f624c8d53b99efbf89ac738ff2179420618fa6e67d5c49ce08fea4c71; Worker SHA-256 ee7d9e8f0c7a34f6f3d68019610bd20fb1b156cc9593c7a6c5781332203b332b; headers SHA-256 d715446a1f37507d7216239ac8d8403b5e14bad0c3fb0a068473f3f9af18e744. Review only; releaseAdmission:false.

## Exact proposed configuration delta

Only the production assets.run_worker_first array and observability settings are intended to change:

```json
{
  "assets": {
    "run_worker_first": ["/bfit/api", "/bfit/api/*", "/bfit/app/nutrition", "/bfit/app/nutrition/*"]
  },
  "observability": {
    "enabled": true,
    "head_sampling_rate": 0.01,
    "redact_query_string": true,
    "logs": {"enabled": true, "head_sampling_rate": 0.01, "invocation_logs": true, "persist": true},
    "traces": {"enabled": false},
    "issues": {"enabled": false}
  }
}
```

This is a fragment, not a standalone deploy config. Keep all other production settings unchanged, including Worker name/origin, compatibility, binding names/types, existing secrets, no-store and security headers, nutrition CSP transform, service worker scope, html and not-found handling, and both asset seals. Local config deliberately uses a local name and workers_dev:false; never promote it directly. The sealed app requires no new UI release or local record migration for this routing-only change. If exercise-library work changes the app package, requalify the new seal before combining changes.

## Admission checklist

- [ ] Fresh active production readback, 100% on exactly one expected version. Confirm current inventory seal, asset routing, security headers, API/encoded/missing paths and binding names/types. If the version, seal or layout changed, stop and rebase qualification. Never expose secret values.
- [ ] Verify all relevant exact qualification receipts and artifact digests; reject expired/missing evidence, unexpected scope, or code changes. Compare normal/recovery host and combined config evidence. No automatic authorization or changes to prior admission pins.
- [ ] Reconcile main and other PRs. Establish exact reviewed source and production config diff. Keep non-deploying branch workflows separate from protected deployment. Prepare dedicated locked admission and bounded post-publication checks; require explicit owner dispatch on reviewed main and protected environment approval. Existing app release consent is not blanket routing deployment consent.
- [ ] Verify no paid products, exports or plan upgrades. Retain the existing Free plan. Privacy-safe diagnostics: aggregate paths by coarse category, never export raw requests, query strings, IPs or identifiers. Query redaction does not remove all potentially identifying metadata. Review diagnostic necessity and retention; stop or reduce capture when sufficient.
- [ ] Physical-device decision remains separate; require owner-confirmed post-change iPhone/Android checks or explicit accepted closed-beta device scope. Do not claim device tests from WebKit alone.
- [ ] After approval, publish the exact qualified config and identical asset/Worker bytes through the protected release mechanism. Verify actual provider version, preserved bindings, effective routing and observability; bound hosted smoke checks (inventory seal, representative static/nutrition assets, API denial, missing route, headers, service worker). Stop if any mismatch.
- [ ] If actual security, access or integrity regresses, hold wider distribution. Record incident; use explicit owner-approved recovery to the pre-change *same asset seal* and prior configuration where verified compatible. No automatic legacy app rollback; preserve user records.
- [ ] Measure comparable UTC windows and request mix, separate Worker estimates from authoritative quota, and distinguish installation test savings from real usage. Track both success and quota errors, CPU, route samples and platform limits; don't infer active users or revenue from request counts. No new spend without separate approval.

## Status

Local functional qualification and combined dry-run passed. Production not changed by this branch. No claim of live savings, physical-device acceptance or release approval.
