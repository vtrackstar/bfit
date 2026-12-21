# Exercise Library content-review triage — 2026-12-21

**Baseline inspected:** `main` at `947f10a9dd113a70e9cbb338e12ce066a929f0df`  
**Catalog:** `exercise-library/catalog.json`, 264 entries  
**Status:** Automated editorial triage only. This document does not approve, reject, or diagnose the safety of any exercise.

## Why this audit exists

The structural audit confirms fields are present, but presence is not the same as useful, exercise-specific coaching. This pass looks for repeated safety copy and unusually short progression fields so human reviewers can prioritize their attention. Short text is not automatically wrong: a concise regression or progression can be appropriate. Repeated safety language may also be an intentional general baseline. Both are review prompts, not automatic defects.

## Findings

### 1. Repeated generic safety statement

- 154 of 264 entries (58.3%) use this exact shared safety statement:

  > Use the setup and amount of exercise specified in your guide. Stop the workout if movement hurts or you are unsure about symptoms; contact a qualified healthcare professional before returning to affected training. Stop a set if you lose control.

- The catalog contains 103 distinct safety statements overall.
- The repeated statement gives a general stop/uncertainty rule, but does not itself address movement-specific hazards, equipment setup, environmental requirements, safe entry/exit, or skill prerequisites.
- Reviewers should determine whether each of these 154 entries also has adequate exercise-specific safety information elsewhere in its safety field, steps, readiness, equipment assumptions, and linked guide. Do not replace this shared statement wholesale without checking the content and intended guide context.

### 2. Short easier/harder progression fields

- 96 progression fields across 85 entries are shorter than 40 characters.
- 79 of those fields are on the 242-record baseline; 17 are on the 22 staged variation candidates.
- Examples include “Use a lower step,” “Add dumbbells,” “Slow the tempo,” and “Use a smaller range.” These may be sufficient in context, but reviewers should check whether the alternative is actually safer/easier, preserves the intended movement, and is clear enough for a beginner.
- The full set of flagged IDs is listed below. Review the paired movement instructions and guide context before making edits.

**Flagged IDs:** BFIT-00002, BFIT-00010, BFIT-00016, BFIT-00024, BFIT-00032, BFIT-00036, BFIT-00037, BFIT-00038, BFIT-00040, BFIT-00041, BFIT-00042, BFIT-00043, BFIT-00044, BFIT-00045, BFIT-00051, BFIT-00053, BFIT-00054, BFIT-00063, BFIT-00070, BFIT-00075, BFIT-00076, BFIT-00077, BFIT-00079, BFIT-00084, BFIT-00085, BFIT-00087, BFIT-00088, BFIT-00089, BFIT-00090, BFIT-00091, BFIT-00098, BFIT-00102, BFIT-00104, BFIT-00106, BFIT-00107, BFIT-00108, BFIT-00109, BFIT-00110, BFIT-00111, BFIT-00115, BFIT-00116, BFIT-00117, BFIT-00118, BFIT-00122, BFIT-00124, BFIT-00125, BFIT-00127, BFIT-00128, BFIT-00129, BFIT-00203, BFIT-00213, BFIT-00215, BFIT-00217, BFIT-00218, BFIT-00222, BFIT-00223, BFIT-00230, BFIT-00232, BFIT-00233, BFIT-00234, BFIT-00236, BFIT-00237, BFIT-00238, BFIT-00239, BFIT-00240, BFIT-00241, BFIT-00243, BFIT-00244, BFIT-00245, BFIT-00246, BFIT-00247, BFIT-00248, BFIT-00250, BFIT-00251, BFIT-00253, BFIT-00254, BFIT-00255, BFIT-00256, BFIT-00257, BFIT-00258, BFIT-00259, BFIT-00260, BFIT-00262, BFIT-00265, BFIT-00266.

## Suggested human-review order

1. Review all entries using the repeated generic safety statement where the movement has meaningful equipment, balance, impact, overhead-load, partner, pool, or environmental risks. Confirm the safety field or guide supplies the specific precautions and safe exit.
2. Review staged entries separately under the existing 22-ID variation gate; the short progression count does not change their draft status.
3. Review the 85 flagged entries' easier/harder options in context. Confirm the regression genuinely reduces task demand and does not introduce a different risk; confirm the progression does not jump difficulty without readiness criteria.
4. Record every finding against the exact content revision/hash using the human-review packet. A correction creates a new revision and must not inherit an earlier approval automatically.

## Scope and limitations

- This is a deterministic text-length and exact-string scan, not an exercise-science review.
- The 40-character threshold is a triage heuristic, not a quality threshold.
- Repeated safety text is not proof that the 154 entries are unsafe or defective.
- The scan does not establish reviewer identity, qualifications, review history, or publication authorization.
- No exercise content, catalog entry, guide, public feed, cache, or runtime behavior was changed.
- Query/source links remain optional and are not included in this audit gate.
