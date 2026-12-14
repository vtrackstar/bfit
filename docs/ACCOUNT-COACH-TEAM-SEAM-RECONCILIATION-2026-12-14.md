# Connected account + Coach/Team seam reconciliation — 2026-12-14

This clean integration candidate is based on current `main` and selectively carries the two independent code seams forward. It deliberately does not merge either experimental branch ancestry.

## Sources reconciled

- Account transport source: `feature/bfit-account-sync-transport-2026-12-14`, draft PR #152. Supabase email OTP/PKCE, in-memory access/refresh tokens, explicit-consent snapshot GET/PUT, revision-conflict response, and bounded record validation.
- Coach/Team source: `integration/coach-team-account-authority-2026-12-14`, latest observed head `3145b043b60f9862ec407c5ce5316e64e7f64d31`. Its gateway contract rechecks trusted session, membership, service lifecycle, occurrence and action inside one supplied transaction. Latest gateway workflow run #49410910386 passed.
- Visual integration work remains in draft PR #151; app-shell work remains in draft PR #150. Neither is promoted by this candidate.

## Why this is a selective port

The Coach/Team branch is 577 commits ahead and 191 commits behind current `main`; the account transport branch is 2,046 commits ahead and 137 behind. Neither full branch is safe to merge wholesale. Only the focused gateway, its qualification, workflow, and account transport module are copied here.

## Explicit non-claims / remaining gates

- The account transport is not connected to the live app's approved IndexedDB writer or restore path. This candidate does not upload or restore local workout/nutrition data.
- The transport requires a same-origin callback URL on the Worker origin; the final protected account entry/callback path and Supabase Auth redirect allowlist still need confirmation.
- The Coach/Team gateway is an injected host contract. No production Supabase session resolver, membership/roster tables, canonical writer adapter, or app route is attached.
- The Coach/Team gateway currently covers assignment/performance reads, practice review, attendance and practice-record commands; broader programming/import/assignment and team workflow capabilities remain in their own research work.
- No live authenticated read/write roundtrip, two-device sync, backup/restore, revocation/deletion, or production admission is claimed.
- Guest mode, local records, public routes and deployed app assets are unchanged.

## Qualification

`account-sync-client-qualification.mjs` uses mocked auth/HTTP responses only. It validates the browser transport contract without real credentials or customer data. The Coach/Team gateway qualification validates its injected boundary only. Passing either test does not qualify production identity, database membership, app storage or cross-device synchronization.

## Next integration boundary

The next implementation must attach both seams to the exact released app source: the account transport to the real local record authority and the Coach/Team gateway to the same trusted identity/membership transaction and canonical workout ledger. Keep both features disabled until the real providers, callbacks, data adapter, readback and revocation paths are qualified.

## Unified-chat continuation — 2026-12-14

The owner designated this integration branch as the single continuation point. PR #151's latest connected-workout/visual source at `09b3aae4dc467285f291f51612c3b55bd983987e` has now been selectively ported (24 changed files): Client/Athlete outbox and browser qualification, connected authority fixture, Coach/Team gateway and its latest qualification, Team/Coach practice/store surfaces, both role visual workflows, and the complete visual handoff. The focused source files and research HTML/CSS were ported without importing the 270-file research parent history.

### Current exact-head CI evidence

At integration head `92b4d959a5a917d3f194dff0ff801b90f7c38490`:
- Gateway contract plus mocked account transport qualification: PASS (16 gateway checks; 20 transport checks). No live identity provider or customer data.
- Backend, Python/SQL, coaching, First 5K browser and purpose journey checks: PASS where completed.
- The initial attempt to rerun the PR #151 visual workflows in this clean main-based branch failed because those workflows depend on unchanged parent research modules not present in main (`individual-demo-fixture.mjs`, `practice-heat-preview.mjs`, `individual-demo.mjs`, and their transitive fixture graph). This is a source-parent dependency issue, not a failing browser assertion. Those visual workflows are now deliberately scoped back to their original PR #151 source branch; their recorded source-branch qualification remains separate evidence, not a claim that the copied files passed again on this clean branch.
- The generic repository audit fails at the existing `sync-bfit-app-guide.mjs --check` source fingerprint guard. It says the app source changed and requires a deliberate review/refresh of guide evidence. This branch did not alter app source or refresh/bypass that seal.
- Cloudflare `bfit-host-rehearsal` preview build fails because its configured command references `technical/native-reliability/prepare-cloudflare-final-version.mjs`, which is absent from this main-based branch. Cloudflare `bfit-app` is configured with an empty build command and `deploy_command: exit 1`; its failure is the deliberate deployment block. No Worker deployment occurred.
- The source PR #151's recorded browser evidence remains: 20/20 Team and 4/4 individual Coach visual checks at four viewport widths and both themes, plus the Client/Athlete visual suite and scoped accessibility checks. Those results apply to the source branch and its full research parent, not this selective port.

### Current review vehicle

Use PR #154 as the one combined review point for the account transport, current Coach/Team authorization gateway, and selectively ported Client/Athlete/Coach/Team source. PR #151 remains open as provenance for the complete research branch and its visual test environment. PR #152 remains open as transport provenance. PR #150 remains separate: its private 176-file guest shell candidate depends on its own exact sealed package and must not be copied into this branch without rebuilding and requalifying the package.

### Production gates remain unchanged

No live account login, app-local IndexedDB bridge, remote restore, two-device sync, production workspace membership provider, canonical Coach/Team writer, or live browser role switch has been connected. No public deployment, role grant, customer data transfer, or main merge is authorized by this integration candidate. Guest/local records remain unchanged.

### Final integrated PR head status — `76e447f9e4fb21d8396703f9e62149b5ac22ce4c`

All GitHub checks completed at the final observed PR head:
- PASS: gateway-contract, backend, Python/SQL, coaching, First 5K browser and purpose journeys.
- FAIL: repository audit at the pre-existing app-guide source fingerprint guard; no app source was changed and no guard was bypassed.
- FAIL: Cloudflare host rehearsal because the configured build command points to a missing preparation script on this clean main-based branch; Cloudflare bfit-app's configured `exit 1` deploy command deliberately blocks deployment. No production deployment occurred.
- The previously attempted visual workflows are not part of the final head's required checks; their source-branch evidence remains in PR #151 and its handoff.

### Sealed app-package inspection — artifact 16800640221

The exact private PR #150 package artifact was downloaded and inspected. Its 176-file candidate contains the actual account page and Client/Athlete/Coach/Team-related app assets, but the account page explicitly keeps sign-in controls hidden/inert and says account service is not activated. Its connected-account UI still calls the legacy `/bfit/api/customer-auth/*` routes, not the new PKCE transport. The nutrition local adapter is a pure decision/validation adapter; it does not open IndexedDB itself. The shared IndexedDB module `runtime/common-transaction.fixture.mjs` explicitly declares `REHEARSAL=true` and `PUBLIC_WRITE_ADMITTED=false`, labels itself diagnostic, and blocks production cutover. The native workout runtime and routine transaction runtime import this fixture.

This resolves the earlier source ambiguity: the private package does expose the current app candidate and its local transaction seam, but that seam is deliberately diagnostic and not an approved production record writer. Do not connect account sync to it or upload its records. The exact sealed package remains useful for future source work, but account sync must wait for a separately approved production authority/adapter and restore path.
