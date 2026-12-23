# Exercise Library runtime migration blockers and test contract

**Date:** 2026-12-21  
**Scope:** Review-only findings against `main` at `947f10a9dd113a70e9cbb338e12ce066a929f0df`.  
**Effect:** Documentation only. This file changes no catalog, guide, feed, cache, or runtime behavior.

## Confirmed current behavior

1. `exercise-library/catalog.json` contains 264 entries: 242 dated baseline entries and 22 reserved variation drafts (BFIT-00245 through BFIT-00266).
2. `scripts/audit-exercise-library.mjs` asserts that the catalog contains the 242 baseline plus all staged records, checks that each staged record is present and matches its staging entry, and checks that each staged ID is referenced by a guide. It does not establish reviewer identity, reviewer qualification, review of an immutable revision, an explicit decision, or publication authorization.
3. `exercise-library/catalog-feed.js` validates schema 1.1 using a fixed allowlist of exercise content fields and optional demo/source metadata. It returns a normalized catalog without approval evidence fields. Adding approval metadata to the source alone would therefore not create an enforceable publication boundary.
4. `exercise-library/feed-config.js` points the browser refresh feed at the same `catalog.json` file used as the repository source.
5. `exercise-library/app.js` uses the cache key prefix `bfit-approved-feed-v1.1:` and a local catalog fallback. A future publication boundary must account for both the remote feed and the embedded offline snapshot, not only the JSON file.
6. When a direct BFIT exercise hash does not resolve, the current message says: “We couldn’t find this exercise in the current list. Search the library to find another movement.” That is too broad for an intentionally withheld or not-yet-published ID because it can sound like an invitation to substitute another exercise.

## Required migration behavior

Do not implement until the review and owner decision evidence is complete. Once authorized, the implementation should:

- Distinguish a known-but-withheld ID from an unknown or malformed ID without disclosing unpublished exercise instructions.
- Explain that an exercise is not currently available for publication and direct the user back to the originating guide or support path. Do not recommend an exercise substitution automatically.
- Build the public catalog from an explicit publication decision, not merely from a non-empty legacy `last_reviewed` date.
- Keep the published online feed and embedded offline fallback generated from the same approved set and release revision.
- Reject malformed, duplicate, unreviewed, conditional-without-enforced-conditions, and withheld records at the publication-build boundary.
- Preserve stable IDs. Never recycle a withheld ID for a different movement.
- Preserve audit evidence outside the public exercise payload where reviewer information should remain private; publish only the minimal safe status needed by the client.
- Define a deliberate cache-version transition and stale-cache behavior. Do not assume changing schema or cache key is harmless to installed/offline clients.
- Retain a controlled rollback to the last known-good approved snapshot.

## Minimum test matrix for the future implementation

| Scenario | Expected result |
|---|---|
| Approved record with evidence bound to exact content revision | Included in online feed and embedded offline snapshot |
| Legacy dated record with no reviewer/decision evidence | Excluded from newly generated approved set |
| Conditional record with every condition satisfied and explicitly cleared | Included only after explicit owner publication decision |
| Conditional record with missing or unmet condition | Excluded |
| Revise / withheld decision | Excluded; direct link gives non-substitution explanation |
| Unknown BFIT ID | Safe not-found explanation; no invented movement |
| Duplicate ID or changed content after review | Build fails until new review evidence exists |
| Online feed unavailable | Offline snapshot contains only the approved release set |
| Old cached feed plus new release | Cache migration is deterministic and does not resurrect withheld entries |
| Guide references an unavailable ID | Guide presents an intentional unavailable state; no silent replacement |
| Rollback | Restores the previous approved online and offline release consistently |

## Release gate

The implementation gate remains closed until the 242-record reconciliation has genuine reviewer evidence and owner decisions, and the 22 staged variations have separately completed their qualified review and guide-dependency decisions. Passing the existing broad site audit is not equivalent to passing this publication gate.

## Follow-up structural verification — 2026-12-21

The live main catalog and library source were re-read after the initial contract was drafted.

- The catalog has 264 entries and 264 unique IDs. No duplicate exercise names were found.
- Required core fields (id, name, domain, readiness, and steps) are present on every entry. The only blank last_reviewed values are the 22 staged variation candidates; the other 242 entries have a legacy date.
- The embedded JSON catalog in exercise-library/index.html is the offline snapshot. The existing library audit script explicitly requires it to equal catalog.json.
- The existing audit script checks stable anchor IDs, guide references, the 18 Build Your Mobility mappings, beginner card labels, script syntax, and hub/guide links. Its success criterion is integrity and link consistency, not approval evidence or approved-only publication.
- The direct-ID route currently distinguishes an unresolved BFIT-* hash only by showing the generic not-found message quoted above. It has no separate known-withheld state.
- The current browser cache uses the bfit-approved-feed-v1.1: key and can reuse a checked feed for up to 24 hours. Any future approved-only transition must test old cache entries and the embedded fallback together.

These checks establish structural integrity only. They do not validate exercise technique, prove the accuracy of safety instructions, or approve any catalog entry. The existing audit must be deliberately redesigned as part of the future publication migration; simply removing staged entries would fail its current count and guide-reference expectations.

## Integrity-audit hardening added on the review branch

The existing Exercise Library audit script now additionally asserts that all catalog entries have non-empty required exercise-content fields (including equipment, readiness, instructions, cues, progressions, and safety); staged variation IDs are unique; only the explicitly staged 22 IDs have blank legacy review dates; the remaining baseline dates use the expected ISO date shape; and normalized exercise names are unique. These are structural/content-presence checks only. They do not assess the correctness of technique, qualify reviewers, establish that anyone reviewed a revision, or authorize publication. The assertions are awaiting exact-head CI validation.
