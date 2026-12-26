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

| Resource | Staged IDs | Parent route publication observation |
| --- | --- | --- |
| `guides/50-plus/keep-moving.js` (loaded by `guides/50-plus/index.html`) | BFIT-00245–BFIT-00250 | Parent HTML currently has `meta name="robots" content="noindex"`. |
| `guides/build-your-glutes/index.html` | BFIT-00251–BFIT-00256 | HTML currently has `meta name="robots" content="noindex"`. |
| `guides/weekend-warrior/index.html` | BFIT-00257–BFIT-00262, BFIT-00265–BFIT-00266 | HTML currently has `meta name="robots" content="noindex"`. |
| `guides/conditioning/preview.mjs` (used by `guides/conditioning/index.html`) | BFIT-00263–BFIT-00265 | Parent HTML currently has `meta name="robots" content="noindex"`. |

The audit checked the parent HTML routes as well as the JavaScript modules. All four affected guide routes currently carry `noindex`. That reduces search-engine promotion, but it does not make the pages inaccessible by direct URL, remove their exercise references, or establish qualified approval for the referenced content.

## Important limits of the evidence

- The 242 non-staged catalog entries have non-empty `last_reviewed` values in the current snapshot. A date string alone does not establish who reviewed an entry, their qualifications, what exact version they reviewed, or whether they approved publication.
- The staging register identifies 242 existing records, but this audit has not independently reconciled all 242 against the editorial master or retrieved signed qualified-review evidence for each one.
- Delegated technical recommendations are not equivalent to qualified coach approval or independent beginner comprehension/physical review.
- The delegated review register contains 230 field recommendations (223 “Approve for implementation,” 7 “Approve conditional written guidance”) and 22 variation recommendations (16 “Approve draft for implementation,” 6 “Approve conditional written guidance”). The separate written-draft register still labels all 22 as draft recommendations pending canonical synchronization and human signoff under E02. The safety release-gates document also leaves owner/qualified content review and master reconciliation open. These recommendation counts must not be presented as completed human signoff.
- The master reconciliation register describes a 242-record draft catalog with 161 proposed field changes, while explicitly stating that the Living Master remains unchanged and owner/qualified review plus reconciliation are required before merge. That is further evidence that “242 existing records” and “242 fully approved records” are not interchangeable claims.
- Existing green CI runs only show that the current checks passed. The current exercise-library audit checks the wrong staged-record publication invariant.

Therefore, do not describe the 242-record subset as fully approved solely on the basis of this count or its date fields. It is the candidate baseline for reconciliation, not a substitute for the editorial approval register.


## Per-ID dependency and delegated disposition

The following matrix joins the canonical staging register, delegated variation recommendations, and written-draft status. “Approve draft for implementation” is a technical recommendation for a draft, not the required qualified human signoff. Every row remains pending the E02 human review and canonical synchronization gate.

| Stable ID | Exact staged movement | Guide dependency | Delegated disposition | Specific release note |
| --- | --- | --- | --- | --- |
| BFIT-00245 | Seated arm opening | 50+ | Approve draft for implementation | Seated movement; human review remains open. |
| BFIT-00246 | Seated toe raise | 50+ | Approve draft for implementation | Seated movement; human review remains open. |
| BFIT-00247 | Counter-supported split-stance step | 50+ | Approve draft for implementation | Fixed counter support; human review remains open. |
| BFIT-00248 | Seated shoulder-blade squeeze | 50+ | Approve draft for implementation | Seated movement; human review remains open. |
| BFIT-00249 | Standing arm opening | 50+ | Approve draft for implementation | Standing balance context; stable support nearby; human review remains open. |
| BFIT-00250 | Supported forward step and return | 50+ | Approve draft for implementation | Fixed support; human review remains open. |
| BFIT-00251 | Hip-thrust machine | Build Your Glutes | Approve conditional written guidance | Exact model entry, pad/belt setup, and release require staff demonstration; no model-specific demo approved. |
| BFIT-00252 | Supported bodyweight reverse lunge | Build Your Glutes | Approve draft for implementation | Related existing ID BFIT-00044; do not treat relation as identity or automatic approval. |
| BFIT-00253 | Side-lying straight-leg hip abduction | Build Your Glutes | Approve draft for implementation | Mat-based variation; human review remains open. |
| BFIT-00254 | Cable pull-through | Build Your Glutes | Approve conditional written guidance | Familiar cable setup only after staff demonstrates attachment, entry, and safe exit. |
| BFIT-00255 | Cable hip extension | Build Your Glutes | Approve conditional written guidance | Compatible ankle strap and exact attachment setup require staff confirmation. |
| BFIT-00256 | Hands-and-knees bent-knee hip extension | Build Your Glutes | Approve draft for implementation | Mat-based variation; human review remains open. |
| BFIT-00257 | Feet-elevated push-up | Weekend Warrior | Approve draft for implementation | Requires a low, secure step; related existing ID BFIT-00092 is not an automatic substitute. |
| BFIT-00258 | Backpack-loaded split squat | Weekend Warrior | Approve draft for implementation | Secure close-fitting backpack and stable contents; human review remains open. |
| BFIT-00259 | Offset-stance glute bridge | Weekend Warrior | Approve draft for implementation | Related existing ID BFIT-00058; variation identity must remain explicit. |
| BFIT-00260 | Supported one-arm backpack row | Weekend Warrior | Approve draft for implementation | Sturdy zipped backpack and fixed counter support; human review remains open. |
| BFIT-00261 | Chest-supported row machine | Weekend Warrior | Approve conditional written guidance | Exact machine seat, pad, handles, adjustment, and exit require staff demonstration. |
| BFIT-00262 | Wall-touch bodyweight hinge | Weekend Warrior | Approve draft for implementation | Related existing ID BFIT-00028; relation does not establish identical movement. |
| BFIT-00263 | Elliptical machine | Conditioning | Approve conditional written guidance | Familiar model only; entry, controls, and stop procedure require staff demonstration. |
| BFIT-00264 | Stair-climbing machine | Conditioning | Approve conditional written guidance | Familiar model only; handrails, entry, start, and stop procedure require staff demonstration. |
| BFIT-00265 | Easy recreational swimming | Conditioning and Weekend Warrior | Approve draft for implementation | Optional only for water-competent participants in a lifeguarded setting with a buddy; no automated swim mode. |
| BFIT-00266 | Staggered-foot straight-leg side plank | Weekend Warrior | Approve draft for implementation | Related existing ID BFIT-00160; variation identity must remain explicit. |

Six entries have explicit conditional equipment guidance: BFIT-00251, BFIT-00254, BFIT-00255, BFIT-00261, BFIT-00263, and BFIT-00264. Their written instructions are not a substitute for exact-model staff demonstration. BFIT-00265 has a separate water-competence, lifeguarded-setting, and buddy condition. These are not blanket approvals for all users or settings.

The current implementation audit also treats the 22 staged references as required links and asserts that each exists in the catalog. That test must be replaced only as part of a coordinated migration: after an item is withheld, the guide dependency must have an explicit reviewed disposition and the browser must render a clear unavailable/withheld state rather than a misleading missing-exercise message or a silently substituted movement.

## Runtime publication and deep-link mechanics verified on the baseline

The runtime source confirms several implementation details that the migration must preserve:

- `exercise-library/index.html` embeds the full JSON catalog in its `#catalog` script element. `app.js` validates and renders that embedded snapshot immediately; it is not merely a loading placeholder for the live feed.
- `feed-config.js` points refreshes at the repository's `catalog.json`. The refresh path uses `catalog-feed.js` validation before replacing the in-memory list and writing the browser cache.
- The validator currently checks schema version `1.1`, entry shape, unique IDs, required fields, URLs, and optional demo/source metadata. It does **not** check an approval decision, reviewer, reviewed content revision, or publication status. Its returned object is reconstructed from fixed field allowlists, so any future approval fields would be dropped unless the validator and CSV parser are deliberately extended.
- The app cache key is `bfit-approved-feed-v1.1:<feed URL>`. Cached content is considered only when it was checked within 24 hours and then passes the same schema validator. The refresh code rejects an older publication date and rejects changed content with the same publication date. A coordinated snapshot/feed/cache migration must account for those rules rather than changing only the feed file.
- The app's current direct-link handler resolves a hash by finding a rendered card with that ID. If a `BFIT-...` ID is absent, it displays: “We couldn’t find this exercise in the current list. Search the library to find another movement.” That is not an adequate publication-withheld state because it does not distinguish an intentionally withheld entry from a typo or stale link and may encourage an unreviewed substitution.
- If an ID is present in the catalog but excluded by active filters, the app renders that exact exercise above the search results and preserves the filters. That behavior should remain for approved IDs.

This confirms the publication fix must be more than a count assertion. The eventual migration needs an explicit disposition for every withheld stable ID, a deliberate direct-link response that does not imply a substitute, a validator that preserves and enforces the approved publication state, and a tested cache/snapshot transition. Keep the existing stable ID and deep-link behavior for approved exercises.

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
