# Exercise Library human-review packet and decision protocol

**Prepared:** 2026-12-21  
**Purpose:** Make the remaining human review work concrete and recordable before any public-catalog migration.  
**Status:** Blank review packet. No exercise is approved by this document.

## 1. Scope and non-negotiable rules

The current catalog contains 264 entries: 242 dated baseline records and 22 staged variation candidates (BFIT-00245 through BFIT-00266). A date in `last_reviewed`, a delegated technical recommendation, a successful automated test, or a completed worksheet is not by itself approval.

Use this packet to collect review evidence from the people who actually perform the review. Do not backfill names, qualifications, dates, hashes, or decisions from assumptions. Do not mark an entry approved until the required qualified review and owner/editorial publication decision are both recorded.

This packet is documentation only. It does not change the catalog, public feed, embedded offline snapshot, guides, or deployment.

## 2. Review tracks

### Track A — qualified exercise-content and safety review

A reviewer must be a real, identifiable person with relevant current qualifications and experience appropriate to the movement population and context. Record the credential/role, issuing organization where applicable, and current/expiry status as represented by the reviewer. BFIT must verify the credential and suitability outside this worksheet before relying on it.

The reviewer examines the exact content revision, not merely the exercise name. Review setup, execution, cues, common errors, regressions/progressions, equipment assumptions, readiness language, safety instructions, and safe exit. Flag claims that depend on a specific machine model, environment, supervision, or participant ability.

A conditional decision is not general approval. Its conditions must be implementable, visible to the intended user, and checked before publication. If a condition cannot be enforced reliably in the product, use revise or withhold.

### Track B — independent beginner comprehension review

A beginner reviewer evaluates whether the exact written instructions are understandable to a novice who has not been coached through the movement. This is a usability/comprehension review, not a substitute for qualified exercise or medical safety review.

Ask the reviewer to explain the setup and movement in their own words, identify what they would do if uncertain or uncomfortable, and point out unfamiliar terms or ambiguous instructions. Record observed confusion, not just a satisfaction score. Do not ask the beginner to validate biomechanical safety or prescribe modifications.

### Track C — owner/editorial publication decision

After required reviews and any corrections, the authorized BFIT owner/editor records the final publication decision against the exact content revision. The owner/editor must verify that reviewer evidence is complete, conditional requirements are enforceable, guide dependencies are resolved, and public/offline behavior is ready.

A review recommendation is not a publication decision. No reviewer or automation should silently promote an entry.

## 3. Required record for every reviewed exercise

Create one immutable review record per stable exercise ID and per content revision. If content changes materially after review, create a new revision and repeat the affected review; do not overwrite history.

Required fields:

| Field | What to record |
| --- | --- |
| `exercise_id` | Stable BFIT ID; never reassign an ID. |
| `content_revision` | Immutable revision identifier and SHA-256 of the exact canonical exercise content reviewed. |
| `content_location` | Canonical source path and version/commit reference. |
| `review_track` | Qualified content/safety, beginner comprehension, or owner/editorial publication. |
| `reviewer_identity` | Real name or approved internal identity; do not publish private details in the public feed. |
| `reviewer_role` | Role and relevant experience. |
| `qualification_evidence` | Credential/issuing body/current status and verification reference for qualified reviewers; not applicable for beginner track. |
| `reviewed_at` | Actual review date/time with timezone. |
| `decision` | `approved`, `conditional`, `revise`, or `withheld`. |
| `findings` | Specific observations tied to fields or instructions. |
| `conditions` | Exact conditions and how the product/guide enforces them; required for conditional. |
| `follow_up_revision` | Revision created to resolve findings, where applicable. |
| `reviewer_attestation` | Reviewer confirms they reviewed the stated revision and that the record reflects their decision. |
| `publication_authority` | Owner/editor identity for final publication decision only. |
| `publication_decision_at` | Actual decision timestamp. |
| `publication_scope` | Public library, guide-only, internal/draft, or withheld. |

Keep reviewer identity and credential evidence in the private canonical register. The public feed should expose only the minimum machine-enforceable publication state, such as an approved publication status and content revision identifier. Never expose personal reviewer details in the public feed.

## 4. Decision definitions

- **Approved:** The exact revision passed the applicable required review track(s), has no unresolved material findings, and is eligible for owner/editorial publication consideration.
- **Conditional:** The exact revision may proceed only when every stated condition is implemented and verifiable. It is not publishable while any condition is unmet.
- **Revise:** Changes are required. The changed revision must be reviewed again for affected content.
- **Withheld:** Do not publish or recommend this entry in the stated scope. Preserve its stable ID and record the reason. Do not silently substitute a different exercise.

For the 22 staged IDs, the delegated register's conditional-equipment and water-safety notes must be carried into review. In particular, machine-specific demonstrations and the swimming environment/competence constraints cannot be reduced to generic wording or treated as universally satisfied.

## 5. Per-exercise worksheet

Copy this worksheet for each reviewer and each exercise revision. Complete only what the reviewer personally observed or verified.

### Exercise identity and revision

- BFIT ID:
- Exercise name:
- Canonical source path:
- Source commit/version:
- Content revision:
- SHA-256:
- Fields reviewed (setup, steps, cues, mistakes, easier/harder, equipment, readiness, safety, safe exit, guide context):

### Reviewer identity

- Review track:
- Reviewer name/approved internal identity:
- Role and relevant experience:
- Credential and issuing body (qualified track only):
- Credential current/expiry status:
- Credential verification performed by and date (qualified track only):

### Review findings

- What is clear and correct:
- Specific ambiguity, safety concern, unsupported claim, or missing instruction:
- Exact field/step affected:
- Required correction:
- Environmental/equipment/population assumptions:
- Safe exit and stop/uncertainty instruction assessment:
- For beginner track: ask the reviewer to explain the setup and movement in their own words; record their explanation and where they hesitated or misunderstood:

### Decision and attestation

- Decision: approved / conditional / revise / withheld
- Conditions and how each will be enforced (required for conditional):
- Rationale:
- Follow-up revision required:
- Reviewer attestation (reviewed the exact revision above; findings and decision are mine):
- Reviewer date/time and timezone:

### Owner/editorial publication record (complete separately)

- Required review records present and verified:
- Conditional requirements implemented and tested:
- Guide dependencies and deep links dispositioned:
- Public feed and embedded offline snapshot parity checked:
- Final decision: publish / conditional hold / revise / withhold
- Publication scope:
- Owner/editor identity:
- Decision timestamp:
- Approved revision/hash:
- Evidence links:

## 6. Additional review checks for staged variations BFIT-00245–BFIT-00266

Use the existing per-ID dependency matrix in `docs/audit/exercise-library-publication-boundary-2026-12-20.md`. The following are additional checks, not approval decisions:

- **BFIT-00251, 00254, 00255, 00261, 00263, 00264:** verify exact equipment setup, adjustment, entry, operation, stop, and safe exit. A generic equipment label is not model-specific instruction. Confirm whether the required staff demonstration can be made a real, visible prerequisite in the intended guide.
- **BFIT-00264:** include stair-machine access and safe stop/exit checks; do not assume all models behave alike.
- **BFIT-00265:** review water competence, lifeguarded setting, buddy requirement, entry/exit environment, and whether the guide can enforce the restriction. If the product cannot reliably enforce the condition, withhold the exercise from the relevant public flow.
- **BFIT-00247, 00249, 00250:** check fixed support, clear floor, balance assumptions, and how the participant returns to a stable position.
- **BFIT-00257, 00258, 00260:** check the stability and suitability of the elevated surface/backpack/counter support assumptions.
- **All staged entries:** verify that easier/harder options do not imply automatic progression, and that pain/uncertainty and safe-exit language is clear and actionable.

## 7. Release acceptance checklist

Do not begin catalog/feed publication migration until all applicable items are true:

- [ ] The 242-record baseline has been reconciled against the canonical editorial master; differences are explicitly resolved.
- [ ] Each record intended for publication has an immutable reviewed revision/hash.
- [ ] Qualified review evidence exists for each record and is verified.
- [ ] Independent beginner comprehension review is complete where required by the BFIT release gate.
- [ ] Owner/editorial publication decisions are explicit and tied to the exact revision.
- [ ] Conditional decisions have enforceable conditions; unmet conditions block publication.
- [ ] Every staged ID has a publish/hold/revise/withhold decision and guide dependency disposition.
- [ ] No stable ID is reused and no withheld exercise is silently replaced by another movement.
- [ ] Public JSON feed and embedded offline fallback contain the same approved set.
- [ ] Validator, cache versioning, deep links, and missing/withheld messaging enforce the publication state.
- [ ] Automated tests prove approved-only publication and expected behavior for withheld/stale links.
- [ ] Exact-head CI passes and manual device checks cover online/offline library behavior.

## 8. What this packet does not authorize

This packet does not approve any exercise, certify any reviewer, alter existing content, publish staged variations, remove exercises, change guide routes, or authorize a merge or deployment. It is a consistent way to gather real evidence so those decisions can be made safely later.
