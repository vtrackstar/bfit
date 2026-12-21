# Exercise Library content-review queue — 2026-12-21

**Source snapshot:** `main` catalog at `947f10a9dd113a70e9cbb338e12ce066a929f0df`  
**Queue:** `exercise-library-content-review-queue-2026-12-21.csv`  
**Status:** Human-review worklist only. No entry is approved, rejected, or declared unsafe by this queue.

## How to use the queue

The CSV contains 199 unique exercises with at least one of two deterministic review prompts:

- `repeated_generic_safety_text`: the entry uses the same general-purpose safety paragraph as 153 other entries.
- `short_progression_text`: at least one `easier` or `harder` field is shorter than 40 characters.

The flags overlap. The 199 rows represent unique exercises, not 199 confirmed defects. A short phrase may be sufficient when read with the movement instructions; shared general safety text may be intentionally used as a baseline. Review the whole exercise and relevant guide before deciding whether any change is needed.

## Queue fields

- `exercise_id`, `exercise_name`: stable catalog identity.
- `review_flags`, `flagged_fields`: reason the record entered the queue.
- `last_reviewed_legacy`: existing date copied from the source snapshot; not proof of qualified review or approval.
- `staged_candidate`: identifies the 22 variation candidates that remain separately gated.
- `reviewer_status`, `reviewer_decision`, `review_notes`: intentionally blank for real reviewers to complete.

Use the human-review packet for reviewer qualifications, exact content revision/hash, review track, actual review timestamp, findings, conditions, attestation, and owner/editorial publication decision. Do not fill in missing facts by inference. If content changes, review the new revision.

## Counts at source snapshot

- 154 entries use the repeated general safety paragraph.
- 85 entries have at least one short easier/harder progression field.
- 199 unique entries are in the combined queue.
- 17 queued entries are staged variation candidates; they remain draft candidates and must not be promoted by completing this queue alone.

This is an editorial triage aid, not an exercise-science, medical, or safety verdict. It does not change catalog content, guides, the feed, cache, or runtime behavior. Query/source links remain optional and are not a release gate.
