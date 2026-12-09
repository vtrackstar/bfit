# Integration entry review — 2026-12-09

## Exact comparison (read-only)
Shared base d6bb0f0b361201a940da4a083f5358a50d9e9f35.
Account comparison head 949b5be4799229ba80fb841d236dd8e3148d7e0d: 59 commits, 23 changed files.
Mobile comparison head dc6e29209aecb12f662f1339e739206277b3d44d: 58 commits, 13 changed files.
Both descendants of shared base, zero intersecting changed paths. This is not runtime compatibility or merge admission. Recheck exact heads when integration starts.
Public main 39677322b80069790c2686ff4b95e7ea1daff870; config/bfit-app-guide.json still browser-only, offline hidden, installVerification null, approved revision 57c12476ed0be723f9823e56e5272987a99599bc. Do not change main or live feature flags.

## Entry criteria and proposed branch
Use an isolated combined candidate based on the latest reviewed account revision, reconciling only the mobile delta from the common base; never merge inherited experimental ancestry directly into public main. Preserve both source branches. No integration branch created in this review. Independent mobile baseline a1b3ec5423f457055a4c46bc107370d1ac851b6a passed run 48335823758. New accessibility changes at 7ce66e85f55747b9550a6a2296778bb528480431 and owner docs at dc6e29209aecb12f662f1339e739206277b3d44d still qualifying. Latest account isolation/baseline/all-nine evidence at 949b5be4799229ba80fb841d236dd8e3148d7e0d passed; native parity run 48336227283 pending. Require exact latest checks or reviewed exception before combined build.

## Runtime reconciliation matrix
- Guest: fresh start explicit declaration, no account requirement, no network request for disconnected training, no silent account creation.
- Account interface: inspected connected account HTML is a fictional rehearsal, transport uses /v1/private/training-sync with same-origin credentials, no-store, redirect:error. Do not expose fixture as production feature. Keep endpoint outside static cache, no tokens, private responses, identity or account-specific records in either worker cache. Guest static asset allowlist remains explicit; account shell assets require separate review.
- Native storage: one authority; same admission/conflict/safety invariants. Sync preview or fetched remote state is not permission to overwrite history. Preserve drafts, timer ownership, receipts and confirmed history. Check logout, switching accounts, expired session and offline→online with pending edits; no automatic replay/merge of uncertain requests.
- Update: explicitly approved static cohort, current and successor retained, no forced activation; preserve record authority. Existing network-only public beta worker/registration and guest storage must be inspected before live rollout.
- Education: nested reading worker retains exact separate scope and byte integrity, no training writes. Verify all nine packs with connected and guest states, removal and failed install.
- User experience: one navigation model, More and Learn download links; account choice and local status must not conflict with offline readiness. Reuse existing routine continuity, main program, timer and progress architecture; no duplicate controller. Verify accessible language, focus, larger text, errors and beginner journeys.
- Security: candidate server and host headers; private API no-store and bypass static worker; deny unexpected paths; inspect storage/cache/network after two-account and guest sequences; explicit sync consent, uncertain state review and no token logging.
- Regression: run both branch suites at same combined commit (existing workflows are branch-scoped, add isolated combined trigger without disabling source CI). Then run real combined journey across Chromium/Firefox/WebKit. Require actual HTTPS and real iPhone/Android standalone, storage/energy and human accessibility checks before full release. Independent tests remain evidence, not substitute for integration.
- Rollback: no deletion of existing records or automatic cache retirement. Never roll back across incompatible schema. Keep public beta on its currently approved package until owner admission.

## Decision
Prepare combined qualification rather than extend separate UX work indefinitely. Storage five-year synthetic two-family profile supports current architecture only; all-family native capacity and physical devices remain open. No merge, deployment, account activation or additional spending authorized by this review.