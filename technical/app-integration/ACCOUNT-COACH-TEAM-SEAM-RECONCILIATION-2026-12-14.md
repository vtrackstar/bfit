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
