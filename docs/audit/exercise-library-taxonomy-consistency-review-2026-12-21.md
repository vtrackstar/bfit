# Exercise Library taxonomy consistency review

**Source:** `main` branch `exercise-library/catalog.json`, blob SHA `2b6df7c3914a1f2ff52535f9c311a8a92d554915` (264 entries)  
**Prepared:** 2026-12-21  
**Scope:** taxonomy consistency observation only; no catalog or runtime changes.

## Confirmed case-only family-label variants

A case-insensitive comparison of all 264 `family` values found three labels that differ only by capitalization:

| Normalized label | Exact value | Count | Exercise IDs |
|---|---|---:|---|
| horizontal push | `Horizontal push` | 2 | BFIT-00002, BFIT-00008 |
| horizontal push | `Horizontal Push` | 5 | BFIT-00025, BFIT-00026, BFIT-00037, BFIT-00092, BFIT-00093 |
| vertical pull | `Vertical pull` | 1 | BFIT-00019 |
| vertical pull | `Vertical Pull` | 3 | BFIT-00039, BFIT-00071, BFIT-00094 |
| vertical push | `Vertical push` | 1 | BFIT-00020 |
| vertical push | `Vertical Push` | 4 | BFIT-00046, BFIT-00083, BFIT-00106, BFIT-00123 |

The comparison found no case-only collisions in `domain`, `equipment`, `readiness`, or `units`. It also found no duplicate aliases within an entry and no replacement/control characters in the catalog's reviewed text fields.

## Why this merits a check

If a filter builds its options from exact strings or compares the selected family with strict equality, capitalization variants can appear as separate choices and divide exercises that belong to the same apparent family. The current evidence confirms the inconsistent values; it does not by itself prove a user-visible filter defect. Verify the filter's option construction and matching behavior before changing any labels.

## Recommended handling

1. Treat each case-only pair as one taxonomy family for editorial review.
2. Confirm whether the live filter normalizes values or uses exact string equality.
3. If labels are standardized, preserve every exercise ID and verify search, family filters, deep links, and guide references.
4. Do not bulk-normalize other family labels based on similarity alone. Some distinct labels describe different movement patterns or levels of specificity.
5. Keep the canonical label list in one place if the taxonomy is later formalized.

## Boundaries

- This is a deterministic text comparison, not an exercise-quality or safety review.
- No claim is made that a live filter currently fails.
- No taxonomy labels, catalog entries, guide references, or runtime behavior were changed.
- This observation does not authorize publication of any exercise.
