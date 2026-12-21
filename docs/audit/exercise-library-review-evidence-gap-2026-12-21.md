# Exercise Library review-evidence gap

**Audit date:** 2026-12-21  
**Source:** `exercise-library/catalog.json` on `main` at the time of inspection  
**Purpose:** Clarify what the catalog itself can and cannot prove about editorial approval. This is an evidence audit, not an approval decision.

## Verified catalog shape

The catalog contains 264 unique exercise IDs. The 22 records BFIT-00245 through BFIT-00266 are separately identified by the canonical staging register as draft candidates and have blank `last_reviewed` values.

The other 242 records have non-empty `last_reviewed` dates. Their date distribution is:

| `last_reviewed` | Records |
| --- | ---: |
| 2026-10-24 | 160 |
| 2026-10-26 | 3 |
| 2026-10-27 | 28 |
| 2026-10-29 | 1 |
| 2026-11-01 | 1 |
| 2026-11-27 | 38 |
| 2026-12-02 | 11 |
| **Total non-staged records** | **242** |

The catalog entry schema contains these fields: `id`, `name`, `aliases`, `domain`, `family`, `equipment`, `readiness`, `purpose`, `steps`, `cues`, `mistakes`, `easier`, `harder`, `units`, `safety`, and `last_reviewed`.

It contains no reviewer identity, reviewer qualification, reviewed-content revision, explicit approval decision, or approval timestamp field. No catalog entry contains a reviewer/approver field under the common names inspected (`reviewer`, `reviewed_by`, `approval`, or `approved_by`).

## What this establishes

- The 242-record subset is complete with respect to non-empty `last_reviewed` dates in the inspected catalog snapshot.
- The dates are not evidence of who performed a review, what qualifications they held, what exact content revision they reviewed, or whether they authorized public release.
- The 22 staged candidates remain distinct from that subset and must not be promoted based on date counts or delegated recommendations.
- The current catalog format cannot independently support an auditable approval gate. Adding a date alone would not fix that gap.

## Required evidence before approval-aware publication

For each record to be publicly released, the editorial source of truth should capture:

1. Stable BFIT ID.
2. Exact reviewed content revision or immutable content hash.
3. Reviewer identity and relevant qualification/role.
4. Review date.
5. Explicit decision (approved, conditional, revise, or withheld).
6. Conditions or rationale, where applicable.
7. The person authorized to make the publication decision and the decision timestamp.

These fields belong in the canonical editorial approval register first. The public feed should expose only the minimum publication state needed by the client, not private reviewer details. The feed validator should enforce that state, and the build audit should compare the public catalog and embedded offline snapshot against the approved register.

## Safe next step

Do not manufacture reviewer identities or infer approval from the 242 dates. Reconcile the existing dates with the canonical editorial master and obtain the missing qualified review evidence. Until then, describe 242 as the dated baseline under reconciliation, not as 242 independently verified approved records.

This document does not change catalog entries, guide routes, the feed, browser cache, or deployment state.
