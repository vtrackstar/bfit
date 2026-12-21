# Exercise Library publication boundary audit

**Audit date:** 2026-12-20  
**Repository baseline:** `main` at `947f10a9dd113a70e9cbb338e12ce066a929f0df`  
**Status:** Release-blocking discrepancy documented; no catalog content or guide route changed by this audit.

## Finding

The public Exercise & Movement Library currently serves 264 entries from `exercise-library/catalog.json`. The same 264-entry snapshot is embedded in `exercise-library/index.html` as the offline fallback, and `exercise-library/feed-config.js` points live refreshes to that repository JSON file.

The canonical staging register, `docs/audit/exercise-variation-canonical-staging-2026-12-02.json`, explicitly says its 22 records are **not published or included in the approved feed**. It identifies 242 existing records and 22 reserved draft IDs, for a candidate total of 264. Every one of those 22 records has a blank `last_reviewed` value and a status of “Reserved draft ID; pending qualified written review and canonical release.”

All 22 IDs are nevertheless present in the current public catalog. This is a direct contradiction between the staging register and the shipped catalog, not merely a missing documentation note.

The current `scripts/audit-exercise-library.mjs` encodes the contradictory state as expected behavior: it requires the catalog to contain 242 + 22 records, checks the staged text against the public catalog, and requires every staged ID to remain referenced by a guide. As a result, a green run of this audit does not prove the approved-only publication boundary.

## Verified guide dependencies

The staged IDs are referenced by four guide resources:

| Resource | Staged IDs | Publication observation |
| --- | --- | --- |
| `guides/50-plus/keep-moving.js` | BFIT-00245–BFIT-00250 | No `noindex` directive was found in this resource. |
| `guides/build-your-glutes/index.html` | BFIT-00251–BFIT-00256 | HTML currently has `meta name="robots" content="noindex"`. |
| `guides/weekend-warrior/index.html` | BFIT-00257–BFIT-00262, BFIT-00265–BFIT-00266 | HTML currently has `meta name="robots" content="noindex"`. |
| `guides/conditioning/preview.mjs` | BFIT-00263–BFIT-00265 | No `noindex` directive was found in this resource. |

These are dependencies, not proof that the guide content itself has passed the required qualified review. The two existing `noindex` directives must not be treated as a substitute for route-level release controls, and the absence of `noindex` in the other resources must not be treated as proof that their routes are publicly promoted.

## Important limits of the evidence

- The 242 non-staged catalog entries have non-empty `last_reviewed` values in the current snapshot. A date string alone does not establish who reviewed an entry, their qualifications, what exact version they reviewed, or whether they approved publication.
- The staging register identifies 242 existing records, but this audit has not independently reconciled all 242 against the editorial master or retrieved signed qualified-review evidence for each one.
- Delegated technical recommendations are not equivalent to qualified coach approval or independent beginner comprehension/physical review.
- The delegated review register contains 230 field recommendations (223 “Approve for implementation,” 7 “Approve conditional written guidance”) and 22 variation recommendations (16 “Approve draft for implementation,” 6 “Approve conditional written guidance”). The separate written-draft register still labels all 22 as draft recommendations pending canonical synchronization and human signoff under E02. The safety release-gates document also leaves owner/qualified content review and master reconciliation open. These recommendation counts must not be presented as completed human signoff.
- The master reconciliation register describes a 242-record draft catalog with 161 proposed field changes, while explicitly stating that the Living Master remains unchanged and owner/qualified review plus reconciliation are required before merge. That is further evidence that “242 existing records” and “242 fully approved records” are not interchangeable claims.
- Existing green CI runs only show that the current checks passed. The current exercise-library audit checks the wrong staged-record publication invariant.

Therefore, do not describe the 242-record subset as fully approved solely on the basis of this count or its date fields. It is the candidate baseline for reconciliation, not a substitute for the editorial approval register.

## Required target behavior

1. The public JSON feed and embedded offline fallback must contain the same approved-only set.
2. Reserved draft IDs must not appear in public discovery or be exposed by the public feed before their exact entries pass the required review and publication process.
3. Stable IDs must never be reassigned, silently replaced with a similar exercise, or deleted from source history.
4. Every guide reference to a withheld ID must have an explicit disposition. Either the exact referenced movement receives the required review and publication approval, or the affected guide route/section is withheld from public release until that exact dependency is resolved. Do not silently substitute a different movement.
5. Existing direct links to approved IDs must continue to work, including on a fresh offline visit.
6. The audit must verify the actual publication boundary, the embedded/live snapshot match, guide dependency dispositions, stable IDs, and deep-link behavior. A count-only assertion is insufficient.
7. New or revised approval metadata must be preserved by `catalog-feed.js` validation. Its current allowlist reconstructs entries from a fixed field list; adding approval fields without updating that allowlist would silently drop them.
8. Cache identity/versioning must be reviewed alongside any feed/schema migration. The current browser cache key is `bfit-approved-feed-v1.1:<url>`; do not change the key in isolation or leave old unapproved cache content eligible to render as the fallback.

## Implementation sequence

### Gate A — reconcile the approval source

- Reconcile the 242-record baseline against the canonical editorial master.
- For each record intended for public release, capture the exact stable ID, reviewed content revision, reviewer identity/qualification, review date, and explicit publication decision in the source-of-truth register.
- Keep unresolved records out of the approved feed. Do not infer approval from a populated date.

### Gate B — resolve the 22 guide dependencies

- Produce a per-ID decision for BFIT-00245 through BFIT-00266, including the guide and exact referenced exercise.
- Obtain qualified written review and any required independent beginner comprehension/physical review.
- For entries needing video or a higher-risk decision, record the disposition rather than treating “no vetted demo yet” as automatic approval or automatic rejection.
- If a dependency is not approved, withhold the affected route or clearly separable section. Keep its source and stable IDs intact for later review.

### Gate C — implement the publication boundary

- Separate the approved public snapshot from candidate staging data.
- Update the static catalog, embedded offline snapshot, feed validator, feed configuration, browser cache migration, and release audit as one coordinated change.
- Replace the current “all staged IDs must be in catalog” assertions with “no unapproved staged ID may enter the approved catalog” plus explicit guide dependency dispositions.
- Preserve hash navigation for approved IDs and provide a deliberate, tested unavailable/withheld state for any legacy link whose target is not approved for release.
- Do not publish a partially updated pair where the embedded fallback and live feed disagree.

### Gate D — prove the release behavior

- Test approved and withheld IDs through direct hash navigation, filtered search, refresh, first-load offline mode, and a previously cached browser profile.
- Test every guide route that depends on a staged ID, including mobile and desktop entry paths.
- Run the full site smoke workflow and guide-navigation probes on the proposed branch.
- Recheck the deployed artifact separately from source CI before publication.

## Current release disposition

**Do not treat the Exercise Library publication gate as cleared.** The next safe implementation unit is the approval-source reconciliation and guide dependency disposition. Once those decisions exist, the catalog/feed/cache and guide-route changes can be made together and tested against a coherent approved set.

This audit is additive documentation only. It does not modify the public catalog, remove entries, alter guide behavior, merge to `main`, or deploy the site.
