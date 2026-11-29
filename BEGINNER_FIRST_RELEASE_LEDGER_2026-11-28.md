# Beginner-first release ledger — 2026-11-28

Baseline production SHA: `3ab800dc8dd35cbbed9d5cdebc74b108173feb50` (verified identical to main before branch creation).
Working branch: `audit/beginner-first-2026-11-28`.

## Scope
User approved workstreams A–P: repository reconciliation, hub, site-wide language, Foundation, Athleticism, Run Strong, Conditioning, 50+, Mobility, Gamer Fit, Weekend Warrior and Glutes, milestones, library, coaching, navigation, testing/publication.

## Three-pass execution
1. Reconcile branches and implement targeted changes. Verify existing behavior before edits; record file paths, reasons, and outstanding items. Do not blindly merge or delete historical branches.
2. Audit the combined diff and run regression checks. Record exact tested SHA, workflow links, failures, fixes, and retest outcomes. Preserve existing saved-state formats and stable IDs.
3. Merge only after checks pass; verify Pages deployment and update README, changelog and handoff. Record exact production SHA and deployment links.

## Invariants
Preserve $199/$499 pricing, paused intake, public URLs, visual identity, adaptive logic, saved progress, exercise IDs, and independent/companion guide use. Twitch remains paused. Manual physical-device, human-reader and demo checks must not be represented as automated passes.

## Checkpoints
- Baseline verified; isolated branch created. Initial branch inventory returned 29 names; pagination and reconciliation remain outstanding.
- Prior source audit identified residual Twitch references, 50+ effort wording, and Weekend Warrior substitution explanation. Gamer Fit retrieval incomplete; full catalog and dynamic screens not yet verified.
- No production changes or new regression results as of this checkpoint.

## Recovery
Resume from the working branch and inspect its diff against current main. If main has advanced, reconcile before merging. Never replace main with an old branch. If a release fails, inspect logs and isolate the offending change; if production rollback is necessary, prefer a reviewed revert rather than force-pushing. Update this ledger at each checkpoint with verified facts only.

## Implementation checkpoint — 2026-11-28
User explicitly excluded Gamer Fit content from this release; retain hub link and include it in navigation smoke checks only.
14 unique content files changed across 18 implementation commits through `54265b97f989d7058c70fe41e597e02c367b9ffe`. Hub: combination and recovery examples. Coaching: calorie estimate context and imperial units. 50+ plan: observable effort. Weekend Warrior: side plank is not equivalent to pulling. Twitch anchors removed from Foundation, Athleticism, Run Strong, Weekend Warrior and all four 50+ pages. Athleticism: practical speed/agility definitions. Push-up and pull-up: difficulty/assistance explanations. Conditioning: fatigue and stamina examples. Mobility: observations are not diagnosis. Foundation: observable weight-selection cues. No intentional programming or storage changes. No regression tests or deployment yet. Remaining: branch reconciliation, full catalog review, outstanding guide refinements, combined tests and publication.

## Catalog and branch checkpoint
Compared 20 additional historical branches against main; divergent histories require selective reconciliation, not bulk merges. Catalog commits `9e305bea`, `73a8a03`, `8dec0af`, `46c27cc`: 13 plain-language setup revisions and two rated-equipment safety revisions, mirrored in JSON and HTML fallback. Verified exact parsed catalog equality, 231 unique IDs, no missing instructions or safety fields. Five selected guides have no direct references to revised row names/IDs. Run Strong zone guidance, hub combination guidance and conditioning swimming disclosure already present. Full editorial review and historical reconciliation remain open. Open draft PR for early automated regression feedback; not release approval.


## Beginner-first audit checkpoint — 2026-11-28

Beginner-first audit (draft PR #27): practical effort and setup cues, cross-guide examples, paused Twitch policy (Gamer Fit excluded), and 15 catalog entry revisions with 231 stable IDs. Preflight revision `96fa8ebc` passed all six jobs: site/5K `46209741640`, mobility `46209741665`, conditioning `46209741696`. Pistol Squat remains planning; Understanding Macros not found at expected guide path. Historical branch pagination exhausted; individual outstanding differences still require selective review. Not yet published; physical-device and independent reader testing remain open.
