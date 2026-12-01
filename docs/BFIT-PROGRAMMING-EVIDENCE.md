# BFit Programming Standards and Evidence Register

Established 2026-12-01. This is a development standard and review workflow, not a claim that every existing guide has been audited. No workout or algorithm changes are authorized by this document alone.

## Coaching philosophy
- Competitive athletes: phase-prioritized concurrent development; prioritize selected adaptations while maintaining or developing supporting qualities as appropriate.
- General population: mixed training adapted to goals, experience, schedule, preferences and recovery.
- Recreational sport/fitness hybrids: goal-driven concurrent programming; classical block periodization is optional, not a default requirement.
- Distinguish development, maintenance and practice. Use weekly volume budgets with intensity, effort, specificity and recovery; do not impose arbitrary equal per-session doses. Rolling 14/28-day summaries may supplement weekly tracking.
- Exercise rotation alone is not periodization. Preserve repeatable outcome measures and deliberately progress the intended stimulus.

## Monthly evidence workflow
1. Retrieve current main revision, README catalog, guide code, manifests, existing standards and prior review records. Record baseline SHA. Inspect actual generated workouts, not just descriptions.
2. Select 3–5 important recent original reviews, meta-analyses, consensus statements or trials; prefer new evidence since last review. Verify bibliographic identity, original text, population, design, outcomes, uncertainty, limitations and applicability. Record DOI/URL and search date. Distinguish statistically significant results from numeric differences, absence of evidence from equivalence, and direct outcomes from proxies. Do not promote unverified roundup claims to rules.
3. For each finding map current logic, affected guides, strengths, potential flaws, proposed changes, evidence confidence, population, expected benefit, risks, metrics and tests. Classify Keep / Consider-Test / Change; distinguish optional methods from defects. Record decisions to retain logic.
4. Consolidate shared changes and guide-specific exceptions. Discuss and obtain approval before altering programming logic. Do not redesign effective plans based solely on one paper.
5. Implement approved changes in the fewest safe passes; preserve saved data, public paths, anchors, functionality and existing editorial/design standards. Run relevant automated and manual regression checks. Record commit, test results, unresolved gaps and publication status; never claim deployment without verification.

## Audit dimensions
Exercise selection, order, dose, frequency, load, effort/RIR, rest and paired-set recovery, progression/regression, adaptive algorithms, fatigue, specificity, substitutions, missed sessions, return-to-training, conditioning modality, concurrent interference, and objective outcomes. Evaluate technical lifts under fatigue according to intended adaptation. Separate strength-endurance from maximal-strength exposure. Track plyometric contacts by intensity, sprint exposure and output, braking/COD exposure separately; do not count fast feet/COD automatically as plyometrics. Avoid invented universal thresholds.

## Workstreams (one master review first)
| Family | Scope |
|---|---|
| General strength/hypertrophy | Foundation, Build Your Glutes, Weekend Warrior, Gamer Fit, Keep Moving 50+ |
| Athletic performance/conditioning | Athleticism, Conditioning Training, Build Your Conditioning, Run Strong, Your First 5K |
| Adaptive milestones | Your First Push-Up, Your First Pull-Up; Pistol Squat when developed (planned, not published per README at setup) |
| Mobility | Mobility, Build Your Mobility, relevant Exercise & Movement Library entries |
| Other | Understanding Macros only when directly relevant evidence warrants review |

Verify catalog and guide status each month. Open separate chats only if complexity warrants; use one shared decision ledger. Avoid concurrent edits to the same files.

## Initial evidence intake — December 2026
Status: pending independent verification and guide audit. These are questions from the monthly roundup, not approved new prescriptions. The cited candidate identifiers have not been independently verified in this setup.

| ID | Candidate source | Question | Provisional action |
|---|---|---|---|
| 2026-12-01 | https://doi.org/10.3390/life16111847 | Do fatigue-reducing set strategies preserve chronic adaptation? | Consider-Test |
| 2026-12-02 | https://doi.org/10.1186/s40798-026-01106-w | Can redistributed rest preserve velocity and quality? Does acute benefit transfer? | Consider-Test |
| 2026-12-03 | https://pubmed.ncbi.nlm.nih.gov/42866183/ | How does heavy resistance training coexist with sport/endurance workloads? | Keep philosophy; verify evidence |
| 2026-12-04 | https://doi.org/10.1186/s40798-026-01012-1 | Are drop sets time-efficient without superior chronic outcomes? | Consider-Test |

Cross-cutting questions: distinguish hard-set volume from intensity and intended adaptation; audit competing fatigue in paired exercises; protect explosive output when power is the objective; match conditioning to goals; measure progression across exercise changes. No implementation decisions yet.

## Population-specific review
General population: adherence, challenging sets, RIR, strength progression, aerobic minutes and function.
Competitive field/court: sprint splits, jump output, braking/COD quality, sport workload, repeat-effort performance.
Jumpers/sprinters/returning athletes: acceleration, jump output, contact intensity, symptoms and next-day response; no clearance thresholds inferred from unrelated studies.
Recreational hybrids: strength and conditioning outcomes aligned with actual goals; repeatable performance tests rather than mandatory blocks. Use generic examples only; never publish identifiable client records.

## Decision record template (append for each reviewed finding)
- Review date / ID / reviewer:
- Baseline revision / guide paths:
- Verified original source / publication date / study design:
- Participants / outcomes / effect estimates and uncertainty / limitations:
- Directness and confidence:
- Current logic / proposed logic / alternatives:
- Aligns / challenges / unanswered questions:
- Decision (Keep / Consider-Test / Change) / approval status:
- Practical metrics / expected benefit / risks:
- Test cases / implementation commit / results / deployment status:
- Next review date:

For adaptive tools test applicable starting levels, equipment options, missed sessions, poor recovery, stalled progress, substitutions, saved-state migration and boundary conditions. Verify educational copy matches generated prescriptions. Use the repository release workflow and document physical-device/manual gaps.

## Reusable chat prompt
Read docs/BFIT-PROGRAMMING-EVIDENCE.md and the latest README on main. Continue the monthly evidence-based programming review using the latest research roundup and independently verified original studies. Audit current programming logic, record Keep / Consider-Test / Change decisions by guide, consolidate shared changes, and propose the fewest safe implementation passes. Preserve BFit's coaching philosophy and beginner-friendly teaching standards. Do not change or publish programming until recommendations are discussed and approved. Update the evidence register with verified findings, decisions and checkpoints. If separate workstreams are needed, assign explicit scope and use this register for handoff.

## Change history
- 2026-12-01: Established review process and provisional December intake. No guide audit, scientific verification, workout changes or deployment checks performed as part of this documentation setup.
