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
