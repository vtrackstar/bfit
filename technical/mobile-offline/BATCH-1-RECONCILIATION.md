# Mobile PWA and offline workstream — Batch 1
Date: 2026-12-09. Owner-directed isolated development; no deployment, new expenses, or account activation.

## Verified baseline
- main 39677322b80069790c2686ff4b95e7ea1daff870; public Hub release configuration is browser-only.
- isolated branch base d6bb0f0b361201a940da4a083f5358a50d9e9f35 from optional-account work. Do not merge this ancestry into main without the account owner's independent release decision; integrate only reviewed mobile-specific commits into the agreed final candidate.
- Historical Pass 3 run 48046832145 failed after 233/252 assertions; later Pass 7 run 48080800280 at 9f458c34b590d56b34b8692a640e490be0143fe4 verified completed/success via Actions metadata. Existing PASS-7-8-OPTIMIZATION-HANDOFF.md reports 252 offline, 18 cancellation, 66 coexistence, 23 retention checks. Thus earlier WebKit successor issue is historical, not an established current defect. Exact host/physical qualification remains open.
- Existing 72-file training cohort about 1.58 MB logical bytes, not actual disk/transfer. Existing reading engine and nested scope independent. Do not reimplement.
- Existing installable builder derives from fresh-beta-host candidate, checks parent seal, adds manifest/icons/network-only worker. Fresh-beta builder excludes offline/ and private routes, and shell explicitly requires internet. Therefore toggling manifest or changing public copy alone is insufficient.

## Decisions (provisional until combined qualification)
MOB-001: One root-scope worker per installed app; extend/reuse verified static cohort behavior rather than register competing workers at the same scope. Preserve nested reading worker scope. Alternative rejected: two root workers or unconditional broad network caching. No skipWaiting, clients.claim, record writes, cache-all or automatic record deletion. Installation metadata alone does not assert offline readiness.
MOB-002: Generate offline asset cohort from exact approved host-bound public candidate and reviewed dependency closure; check path, byte length and SHA-256, explicit additions, no account/provider/private response caching, fail closed for unreviewed paths. Separate app-cache lifecycle from authoritative IndexedDB; preserve scope, origin, DB and receipt/safety contracts. No schema migration.
MOB-003: Explicit user download with confirmed readiness and exact logical size; no default bulk prefetch, background polling or dependence on Background Sync. Updates cannot interrupt active workouts. Never claim shared physical storage between browser and home-screen app without verification. Use existing account synchronization only after independent authorization.
MOB-004: Keep source and CI free; no paid hosting or services. Preserve current public beta unchanged. Existing safety and programming rules, nine-family records, guest initialization and protected review semantics remain release blockers.

## File ownership
Mobile-only new modules and docs under technical/mobile-offline/. Existing account/provider/backend/authority files read-only. Changes to shared shell/build integration must be isolated and reviewed by both workstreams; do not overwrite account branch. Main and public deployment untouched. Reconcile both heads and source pins before integration.

## Four batches and acceptance
1. Reuse verified manifest/icons, worker, reading packs, download manager and test harness; build explicit host-bound cohort and a single registration lifecycle; verify cold launch, missing/changed files and download readiness. Preserve network-only release until qualified.
2. Faults: interruption, reload, low quota, eviction, corrupt cache, rejected update, old version retention, reconnection, stale tabs, duplicated events, records and safety holds, same-day reassessment, 5K timers, account isolation and idempotent authorized sync. No active restore expansion.
3. Beginner language, installation instructions, VoiceOver/TalkBack, focus/reflow, 320px and larger screens, large text, offline errors, visual/navigation consistency; measure logical bytes, transfer, timings, IDB operations, device memory/storage and battery separately. Research trio (standards/competitor experience/community) and skeptical re-audit; record limitations and alternatives. Physical iOS/Android devices and human feedback are independent gates.
4. Combined exact-host regression, all nine families, all admitted reading packs, updates/cancellation/coexistence, cross-device storage isolation, export and authorized sync, long-history stress, privacy/security, rollback and owner maintenance. Record exact SHA, workflow/job and test results; no release without owner decision.

## Owner maintenance / rollback
Do not edit generated artifacts; change source and regenerate reviewed inventory. Cache releases must have immutable cohort identity; do not clear IndexedDB or all origin caches to fix downloads. Keep previous verified release available until no clients depend on it and retirement is separately qualified. If readiness cannot be confirmed, tell users to reconnect and preserve records; never reset or silently replace them. Physical device checklist: install from platform browser, download, airplane mode, cold launch, train/save, kill/reopen, reconnect, update while training, export, verify records before/after, inspect storage and battery under matched conditions. Browser and standalone app may have distinct stores; do not tell users to delete their original browser data.

## Current evidence
Repository and prior run metadata inspected. No new browser/device run yet. No mobile integration activation, no public publication, no account modifications. Batch 1 remains open.
