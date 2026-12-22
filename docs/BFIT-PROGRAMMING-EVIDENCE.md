# BFit Programming Standards and Evidence Register

Established 2026-12-01. This is a development standard and review workflow, not a claim that every existing guide has been audited. No workout or algorithm changes are authorized by this document alone.

## Coaching philosophy
- Competitive athletes: phase-prioritized concurrent development; prioritize selected adaptations while maintaining or developing supporting qualities as appropriate.
- General population: mixed training adapted to goals, experience, schedule, preferences and recovery.
- Recreational sport/fitness hybrids: goal-driven concurrent programming; classical block periodization is optional, not a default requirement.
- Distinguish development, maintenance and practice. Use weekly volume budgets with intensity, effort, specificity and recovery; do not impose arbitrary equal per-session doses. Rolling 14/28-day summaries may supplement weekly tracking.
- Exercise rotation alone is not periodization. Preserve repeatable outcome measures and deliberately progress the intended stimulus.

## Universal Programming Framework — v1.0

Approved direction 2026-12-01: apply the framework to every current and future BFit resource where relevant. This is the single canonical programming standard. Individual guides may specialize or mark a rule not applicable with a reason; they must not silently contradict it. Approval of the framework is not blanket approval of numerical dose changes or experimental methods.

### U01 — Population, goal and role
Define audience, experience, available equipment/time, current training, limitations and desired outcome before selecting training. Competitive athletes use phase-prioritized concurrent development according to event, calendar and actual sport demands; recreational hybrids and general population use goal-driven mixed training. No fixed seasonal template is required. Assign each relevant quality a role: develop, maintain, practice, or not currently targeted. More than one quality may develop at once; maintenance is individualized, not a fixed percentage of developmental dose. A four-week plan is a review window, not automatically a periodization phase.

### U02 — Adaptation and specificity
Specify intended adaptation for each meaningful exercise or session: maximal strength, muscle growth, local muscular endurance, power, acceleration, maximal velocity, jump skill/output, braking, planned direction change, reactive agility, aerobic endurance, repeated-effort capacity, mobility/range, end-range control, coordination or task/function. These may overlap; label the primary purpose and relevant secondary stimulus. Do not infer adaptation from exercise name or rep range alone. Match load, duration, velocity intent, effort, rest, range and task to the goal. Use repeatable objective or functional outcomes when practical. No medical or injury-clearance claims from generic program rules.

### U03 — Weekly dosage and distribution
Start from the minimum useful manageable dose given training history, goal, current work, and recovery; build a weekly budget or qualitative workload plan before distributing sessions. Account for external training and overlapping stimulus; do not require equal doses or a universal minimum per session. Use direct muscle sets and indirect exposure transparently rather than treating every set as equivalent; no arbitrary fixed fractional credit. Track strength/hypertrophy lifting sets, isometric sets and hold duration separately; distinguish practice, carries, conditioning, throws, and mobility. For impact work count jumps/landings using explicit conventions, including warm-up pogos where applicable; report intensity/intent tiers and unilateral counting. Record sprint build-up/run-in, acceleration and fast-zone distance separately when measurable; do not call all tagged running high-speed. Track braking, planned cuts and reactive trials independently; fast feet and COD are not automatically plyometric contacts. Conditioning tracks mode, work/rest, effort and qualifying minutes separately from elapsed session time. Track planned and completed doses separately; optional rolling 14/28-day summaries complement weekly views. No generic contact or volume limits presented as proven safe thresholds.

### U04 — Exercise selection, order and methods
Choose movements suited to the adaptation, equipment, experience and task. Place priority technical, maximal-speed or high-output power work before competing fatigue when output is the goal; deliberate under-fatigue practice is a separate, explicitly justified prescription. Prioritize the main adaptation within a session and account for neighboring days and actual sport practice. Rest sufficiently to preserve intended output or quality, especially heavy/fast work; individualize rest and allow extra time. Traditional sets are the baseline. Paired sets are optional when local/systemic fatigue, equipment, sequence and rest allow; unmatched sets may be completed separately. Distinguish straight sets from pairs. Clusters/rest redistribution, drop sets and contrast work are optional advanced candidates, never default additions solely because of new evidence. Circuits can target conditioning/local endurance; do not label timed fatigued work as equivalent maximal strength or power. Acute velocity or fatigue findings alone do not prove equivalent chronic adaptations.

### U05 — Effort and measurement
Use modality-appropriate language: reps in reserve for suitable controlled resistance sets, perceived whole-body exertion/talk test for aerobic work, time/control/effort for holds, and output, speed, rhythm or technical criteria for explosive/skill work. Never translate a timed hold or sprint RPE into spare repetitions. Report target effort independently from observed effort. Use repeatable setup, range, distance, device, timing protocol, units and context when comparing results; flag noncomparable changes. Missing data is unknown, not zero or success. Avoid universal precision or readiness thresholds unsupported by the intended population.

### U06 — Progress, maintain, regress and return
Progress the relevant variable (reps, load, range, quality, duration, speed, distance, complexity, density or frequency) according to goal and demonstrated capacity. Prefer one material progression lever at a time for beginners and adaptive tools; do not automatically increase all exposures. Use actual completion, intended effort, movement quality and recovery together; a completed attendance check alone is insufficient. When performance stalls, investigate setup, effort, rest, adherence and competing load before increasing dose. Hold/reduce on poor recovery, regress when execution is not controlled, and pause the affected activity when pain or concerning symptoms warrant. Provide guide-specific missed-session and reentry logic; no automatic catch-up or stacking missed hard workouts. Preserve prior records and re-establish comparable baselines after meaningful setup changes or long breaks. Use a maintenance option when a goal is met. Apply existing safety/escalation rules without weakening them.

### U07 — Substitution and concurrent training
Substitutions must identify retained and changed stimulus, required equipment and movement demands; distinguish close alternatives, partial alternatives and practice-only substitutes. Do not imply equivalence when replacing loaded pulling with unresisted movement, or power with a circuit. Include sport, classes, running, lifting and other guides in the weekly plan where possible. Replace overlapping work before adding it, and distinguish recovery/skill activity from additional hard training. Sequence and separate competing demands as appropriate; no universal ban on concurrent strength and endurance or fixed mandatory spacing. Keep user-visible recommendations straightforward.

### U08 — Presentation, implementation and release
Use internal metadata or documentation for complex logic; expose plain-language instructions and optional summaries only when useful. Define unfamiliar terms at first use, in context, using the BFit beginner/car-example and human-language standards. Educational guides explain principles and examples; generated programs must execute and test them. Preserve public URLs, pricing, saved records, navigation, accessibility, existing adaptive safeguards and release checks. Do not impose an interactive workload calculator on every guide. Any guide-specific numeric change needs evidence/rationale, expected benefit, risk, applicable population and regression tests; never silently alter the dose. Audit existing logic before replacing it.

### Required programming contract for new or revised resources
Record: resource type (education/static plan/adaptive engine/library/coaching); population and goal; development/maintenance/practice priorities; intended adaptation and outcome; prerequisites and starting dose; frequency/weekly and session distribution; exercise order and rest; effort instructions; progression/hold/regression and reentry; competing training; substitution boundaries; planned vs actual data; validation and user-facing explanations. Mark genuinely irrelevant fields N/A with rationale. For static programs, validate all schedule rows and summaries. For generators, test reachable branches, state transitions, invalid inputs, time budget, equipment, impact/floor restrictions, missed sessions, external work and saved-state compatibility. Test no unintended changes to existing results. For education/library, verify examples and labels agree with linked programs. For coaching, preserve individual discretion, scope and offer terms. Document evidence confidence, directness and uncertainties; record explicit approval for prescription changes.

### Current-resource applicability and decision ledger
All rows inherit U01–U08 where applicable; the following are specific decisions, not prescriptions already implemented. Keep = retain verified logic; Change = correction/standardization candidate; Consider-Test = evaluate independently before altering dosage.

| Resource/path | Specific application | Decision / acceptance checks |
|---|---|---|
| Hub (`index.html`) | Route by goals and experience; distinguish education, programs and companions; explain how resources combine | Keep structure; validate paths and no misleading claims of equivalence |
| Foundation (`guides/foundation/`) | Weekly direct/indirect strength exposure, time and rest, suitable pairings, equipment and impact options | Keep generator; Consider-Test pairing/time and muscle-specific budgets; test 2/3 days, short/standard, floor/impact, goals and equipment; preserve minimal-equipment limitations |
| Athleticism (`guides/athleticism/`) | Phase/goal roles; sprint, field/court, jump, multisport; classify effort, contacts, sprint segments, braking/cuts/reactive work, isometric vs lifting sets | Change incorrect hold RIR and straight-set labels; Consider-Test intensity and schedule-specific workload/recovery; preserve starter and standard prescriptions until row/source review and approval |
| Gamer Fit (`guides/gamer-fit/`) | Separate movement breaks, beginner strength, experienced lifting, power and conditioning challenge; account for available time and prior workload | Consider-Test advanced duration, quality and fatigue; Change misleading adaptation labels where verified; test every path, no regressions in large guide |
| Keep Moving 50+ (`guides/50-plus/`) | Function, balance, progressive resistance, comfortable aerobic work; individualized confidence/safety gates | Keep existing gates; Consider-Test resistance progression and recovery; test low-confidence and reentry cases |
| Run Strong (`guides/run-strong/`) | Current ability, pace vs effort, zone examples, run/lift/sport coexistence | Keep; optional concurrent examples; distinguish easy, sustained, interval and maximal sprint intent |
| Conditioning Training (`guides/conditioning/`) | Explain aerobic endurance, repeated effort, mode specificity, work/rest and qualifying minutes | Keep educational structure; optional specificity examples; verify terminology agrees with companion |
| Build Your Conditioning (`guides/build-your-conditioning/`) | Adaptive goals, mode and setup, actual phases, next-day recovery and comparable output | Keep engine; Consider-Test external-work integration; verify record validation, modes, setup/units, recovery and reentry |
| Mobility (`guides/mobility/`) | Range, active control, end-range strength and activity preparation; distinguish mobility and strength | Keep; align definitions with companion and library |
| Build Your Mobility (`guides/build-your-mobility/`) | General/targeted/complement/control modes, existing practice exclusions, maintenance | Keep engine; Consider-Test overlap handling; verify pain, repeated comfortable sessions, recheck and budget |
| Weekend Warrior (`guides/weekend-warrior/`) | Short weekday plus longer weekend sessions; practical pairing and time; preserve quality and recovery | Consider-Test actual session time, exercise sequence and strength vs conditioning dose; preserve schedule choices |
| Build Your Glutes (`guides/build-your-glutes/`) | Two weekly sessions, challenging controlled sets, goal-specific progression, integrate existing leg work | Keep two-set starting structure; Consider-Test effort and long-gap return; test 0 load, one set, missed/shortened, load units and progression |
| Your First Push-Up (`milestones/first-push-up/`) | Goal-specific skill/strength, surface comparability, controlled lowering, floor progress | Keep engine; test pain, changed setup, rep quality, repeated success, break and post-milestone targets |
| Your First Pull-Up (`milestones/first-pull-up/`) | Assistance/setup, dead hang, controlled lowering, readiness, unassisted attempts | Keep engine; test assistance changes, pain, attempt caps, return and controlled progress |
| Your First 5K (`milestones/first-5k/`) | Continuous running vs run-walk distance; current capacity vs goal pace; frequency transitions; competing hard leg days | Keep engine; Consider-Test external lower-body scheduling; verify 9–15 week flexibility, distance/readiness gates, gap boundaries, progression and measurement |
| Exercise & Movement Library (`exercise-library/`) | Adaptation-aware substitution, setup, technique, taxonomy; linked guide determines dose | Change classification where inconsistent; test links and exercise IDs; no global fixed prescriptions |
| Individual Coaching (`coaching/`) | Individual goal roles, schedule and actual workload; internal programming review | Change internal standard only; preserve Premium/Elite prices, support and scope |
| Understanding Macros (`guides/understanding-macros/`) | Nutrition education can support training goals but is not a workout generator | Keep; programming requirements N/A unless exercise guidance is added |
| Your First Pistol Squat (planned) | Single-leg strength, balance, ankle/hip mobility, support and depth; setup-specific progress and pain/reentry gates | Apply contract before building; do not publish or imply existing release; independently test readiness, substitutions, progress and regressions |
| Future resources | Classify resource type, apply U01–U08, justify exceptions and record tests before release | Required; review against current catalog rather than copying an old guide |

### December audit checkpoint and implementation queue
Baseline examined: `60549084bf81b2d3ebd45a513c4030196c1d87ae`. Source-level review and targeted tests, not full site certification.
- Athleticism: 1,128 exercise rows, 32 program-weeks; row/schedule counts, nonnegative workload, aliases, lifting/isometric totals and weekly summary sums reconciled. Starter contact calculations 65/77/74/52 for both schedule frequencies, standard 107/115/128/56. 48 candidate RPE rows containing hold/isometric in exercise name and 8 straight-set label rows identified; inspect exact rendered output before release. Do not treat all jump contacts as high-intensity.
- Historical November 2 volume tracker: 46 metric series compared; 42 exact matches, four Field & Court/Jump strength-tagged series matched lifting-only rather than combined lifting/isometric values. Correct historical/current classification explicitly; preserve historical snapshot provenance. Four original coach workbooks were not retrieved, so no claim of original-workbook reconciliation.
- Foundation: 12,800 synthetic combinations passed basic session count, positive sets and no-impact contact checks; not a duration or clinical validation.
- Targeted engine checks: Conditioning 8/8, Mobility 6/6, 5K 11/11, Push-Up 4/4, Pull-Up 4/4. These were selected source-function checks, not full browser regression.
- Evidence direction: retain concurrent programming and individualized dosage; clusters/rest redistribution and drop sets remain optional research candidates. No universal numerical changes approved. Original publication records and effect/uncertainty extraction are recorded in the later Pass 1 checkpoint; distinguish those results from the initial audit.
- Remaining work: retrieve original workbooks if available; verify current live deployment and full browser/device regressions; test actual duration, workload and UI branches. Do not claim published changes until checked.
- Pass 1: canonical standard (this entry), evidence decision records, workload-reference classification and verified low-risk effort/set labeling corrections; separate each actual code/data correction from this documentation checkpoint.
- Pass 2: targeted guide refinements in priority order Athleticism, Foundation, Gamer Fit, Glutes, Weekend Warrior, Keep Moving 50+; independently test and obtain approval for substantive changes. Other guides retain working logic with applicable educational/substitution updates.
- Pass 3: full regression, mobile and beginner-language review, publication only with authorization and verification. Retain explicit outstanding gaps.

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
Status: original publication records checked and decisions recorded in the Pass 1 checkpoint below. The candidate table preserves the initial questions; no new numerical prescriptions are approved.

| ID | Candidate source | Question | Provisional action |
|---|---|---|---|
| 2026-12-01 | https://doi.org/10.3390/life16111847 | Do fatigue-reducing set strategies preserve chronic adaptation? | Consider-Test |
| 2026-12-02 | https://doi.org/10.1186/s40798-026-01106-w | Can redistributed rest preserve velocity and quality? Does acute benefit transfer? | Consider-Test |
| 2026-12-03 | https://pubmed.ncbi.nlm.nih.gov/42866183/ | How does heavy resistance training coexist with sport/endurance workloads? | Keep philosophy; verify evidence |
| 2026-12-04 | https://doi.org/10.1186/s40798-026-01012-1 | Are drop sets time-efficient without superior chronic outcomes? | Consider-Test |

Cross-cutting questions: distinguish hard-set volume from intensity and intended adaptation; audit competing fatigue in paired exercises; protect explosive output when power is the objective; match conditioning to goals; measure progression across exercise changes. Initial intake questions; see the subsequent decision and correction checkpoint for current status.

## Pass 1 — shared correction and evidence checkpoint (2026-12-01)

Scope approved: implement universal corrections without changing prescribed doses; stage public changes on `programming-framework-pass-1` until the later release decision. This is a partial source-level release candidate, not a deployment. No changes to exercise selection, prescribed effort values, rest, progression algorithms, saved data, pricing, or embedded workout JSON.

### December evidence decisions (original records checked 2026-12-01)
- **2026-12-01 — Pang & Li, Life, 31 Oct 2026**, https://doi.org/10.3390/life16111847 (publisher https://www.mdpi.com/2075-1729/16/11/1847). Umbrella review of healthy adult training, main chronic evidence at least 6 weeks. 33 reviews: 30 critically low and 3 low methodological confidence. Non-failure and alternate sets can reduce selected acute fatigue measures; chronic effects depend on prescription, and selected hypertrophy comparisons favored failure/higher velocity loss with important volume confounding. Acute–chronic correspondence was not established in the 13 selected comparisons. No single pooled universal effect. **Keep U04/U06; Consider-Test** fatigue-reducing changes only against achieved dose, actual performance and longer-term outcomes; low confidence in general chronic equivalence. Relevant to Foundation, Athleticism, Gamer Fit, Glutes, Weekend Warrior and coaching. Risk: insufficient stimulus if reducing work without tracking adaptation.
- **2026-12-02 — Nagatani et al., Sports Medicine–Open, 22 Sep 2026**, https://doi.org/10.1186/s40798-026-01106-w. Bayesian network meta-analysis of 37 acute resistance-training studies. Mean velocity versus traditional sets: clusters SMD 0.60 (95% CrI 0.42–0.80), intra-set rest redistribution 0.41 (0.08–0.75), inter-set redistribution 0.42 (0.26–0.61). Direct contrasts between alternatives did not show clear meaningful differences. **Consider-Test** in experienced lifters/athletes when velocity quality matters; moderate confidence in direction of acute mean-velocity benefit, indirect evidence for chronic outcomes. No default clusters. Test achieved repetitions, load, rest/time and output, not merely feeling fresher. Risk: longer sessions or altered stimulus.
- **2026-12-03 — Wang et al., PeerJ, 9 Oct 2026**, https://doi.org/10.7717/peerj.21807; https://pubmed.ncbi.nlm.nih.gov/42866183/. Narrative systematic review of 12 elite-athlete studies, 5–18 weeks, resistance loads defined as at least 75% 1RM. Most studies reported strength/power improvement; selected endurance outcomes also improved. All included concurrent programs; small samples, no formal GRADE, one COD study, no pooled effect for isolated lifting. **Keep** phase-prioritized concurrent philosophy (U01/U07); likely low-to-moderate certainty in studied context, indirect for beginners. No mandatory heavy-dose change. Test sport schedule, comparable performance, recovery and exposure separately. Risk: applying elite loads to unsuitable users.
- **2026-12-04 — Havers et al., Sports Medicine–Open, 1 Apr 2026**, https://doi.org/10.1186/s40798-026-01012-1. Meta-analysis of 12 studies, 274 participants. Drop versus traditional sets: hypertrophy SMD 0.04 (95% CI −0.29 to 0.36), strength −0.04 (−0.34 to 0.26), endurance 0.53 (−0.20 to 1.26); perceived exertion 1.62 (0.33 to 2.91). No clear chronic superiority; intervals do not prove equivalence. **Consider-Test** optional time-saving hypertrophy method in suitable experienced users, not beginner default; uncertainty remains about outcome equivalence and endurance. Applicable Glutes/Foundation/Gamer Fit/Weekend Warrior and coaching. Compare adherence, time, achieved challenging sets, progression and recovery. Risk: higher exertion/fatigue.

No new quantitative prescription is approved by these decisions. Confidence labels are practical judgments of directness, not formal GRADE assessments. Next review at the monthly evidence cycle or if a material new result emerges.

### Current Athleticism workload reference — canonical units
Source: the current embedded program-data JSON, unchanged from main during Pass 1. All numbers are prescribed sets, not actual completed sessions. Week 1 / 2 / 3 / 4 respectively. Combined is an accounting alias only; it does not imply equal stimulus or equal time.

| Program | Days/week | Lifting sets | Isometric sets | Combined count |
|---|---:|---|---|---|
| sprint | 3 | 14 / 14 / 14 / 10 | 4 / 4 / 4 / 2 | 18 / 18 / 18 / 12 |
| sprint | 4 | 19 / 19 / 19 / 14 | 4 / 4 / 4 / 3 | 23 / 23 / 23 / 17 |
| field | 3 | 13 / 14 / 14 / 10 | 4 / 4 / 4 / 2 | 17 / 18 / 18 / 12 |
| field | 4 | 21 / 21 / 21 / 13 | 4 / 4 / 4 / 2 | 25 / 25 / 25 / 15 |
| jump | 3 | 24 / 24 / 24 / 14 | 4 / 4 / 4 / 2 | 28 / 28 / 28 / 16 |
| jump | 4 | 24 / 24 / 24 / 14 | 4 / 4 / 4 / 2 | 28 / 28 / 28 / 16 |
| multi | 3 | 16 / 17 / 17 / 9 | 2 / 2 / 2 / 1 | 18 / 19 / 19 / 10 |
| multi | 4 | 23 / 24 / 25 / 13 | 4 / 4 / 4 / 2 | 27 / 28 / 29 / 15 |

November 2 snapshot discrepancy: all four Field & Court and Jump schedule series labeled strength-tagged were actually lifting-only by comparison with current data. Keep the dated workbook as historical; use the normalized table above as the current reference instead of overwriting history. Of 46 metric series, 42 were exact matches, four differed only in this label/alias. Original coach source workbooks remain unavailable and were not reconciled. Running totals include build-ups and run-ins; warm-up pogos contribute contacts; braking, cuts and reactive trials are separate. Intensity-tier metadata and new dose choices remain Pass 2.

### Verified corrections and regression
- Athleticism display commit `d76d469476063e9006e2ce52600298d2d2065b1d`: modality-aware RPE explanation for 48 hold/mixed rows; correct ascending RIR range and single-value presentation for 188 dynamic lifting rows; distinguish 8 straight-set labels from 108 genuine pair entries. Non-lifting RPE never translated to spare repetitions. Glossary aligned. Embedded JSON confirmed byte-for-byte identical to main.
- Regression commit `0f44888db9759eceb62c71046aeb7e474931bc9f`: extend existing `scripts/audit-program-data.mjs` to exercise actual pure display functions and all prescribed rows, including synthetic sprint/jump and RIR range/single-value cases. Executed the script body against the staged source using in-memory file/assert/console adapters: zero failures; 1,128 rows, 32 program-weeks and both Starter schedules passed. Inline script syntax also checked during candidate validation. No claim of executing Node/Playwright or testing actual browser rendering.
- Universal U01–U08 and current-resource contract already cover substitutions, exposure accounting, session sequencing, recovery and overlap. Preserve functioning guide engines. Do not mechanically add new terms or rewrite every guide; apply remaining specific changes under Pass 2. No new shared generator or migrations needed for Pass 1.
- Outstanding: retrieve original coach workbooks if possible, actual browser/device regression and live deployment verification; compare branch against latest main before release. Future numeric changes, new advanced methods and guide-specific progression remain separately approved and tested.

## Pass 2 — guide-specific programming refinements (2026-12-01)

Applied approved framework to current source on `programming-framework-pass-1`. Continue using this branch rather than starting from main and losing Pass 1. Source is directly retrieved from GitHub; a reference filename is not evidence of original workbook availability. GitHub default-branch code search returned no matches for the five named original/snapshot XLSX files. Direct checkout from this runtime failed DNS resolution. Current embedded workout data remain available and authoritative for auditing the public implementation. Do not block source-level corrections on historical workbook retrieval, but do not claim original-file reconciliation or alter athletic doses without substantiation.

| Resource | Implemented / decision | Verification / limitations |
|---|---|---|
| Athleticism | `581a32ed`: express focus by selected program; calculate actual planned weekly exposure from adjusted rows; show pogo subset, other jumps, running metres, braking, cuts, reactions, lifting/holds, aerobic minutes and throws where relevant; clarify mixed running intensities and differing schedule demands | 32 standard and 8 Starter weekly display tests passed; embedded JSON unchanged; distinct high-speed zones/contact intensity still require further validated row classification, not inferred from names |
| Foundation | `437e1fa4`: pair rest/quality, optional work/time priority, direct vs overlapping muscle work, movement/carry effort explanations | Generator script unchanged; five inline scripts parse. Prior 12,800 combination tests remain relevant; actual elapsed time not browser-measured |
| Gamer Fit | `1bfae376`: correct two timed station adaptation labels; clarify nine-station 2/4 lap duration and 27-station experienced time; allow power rest based on quality and account for other training | 231 matched prescription table cells unchanged; three inline scripts parse; large guide browser/mobile validation outstanding |
| Build Your Glutes | `1485c27c`: distinguish controlled reps from reserve; progression requires both, old missing-effort records hold dose until new feedback; skipped record excluded from prior selection; gaps in planned week numbering prompt reassessment; include effort in logs | Eight source-function cases passed; existing records retained without retroactively assigning effort. Planned week gap is not elapsed calendar time; no fixed injury threshold. Browser storage, new input, saved records and export still need interactive regression. No set/rep range changed |
| Weekend Warrior | `7682840`: alternate with adequate rest or perform separately, first complete main work, progress with controlled reserve/recovery, avoid missed-session doubling | Inline syntax passed; no changes to timer or base prescriptions. Time-budget/browser checks remain |
| Keep Moving 50+ | `b5a5098`: gradual individualized reps/duration/resistance, one change at a time, hold/regress on quality/recovery | Script parse passed; clinician-review branch unchanged; browser confidence-path checks remain |
| Exercise Library | `c36a42d`: explain adaptation-aware replacement with close row vs practice-only example | All catalog/script blocks unchanged; exercise-by-exercise taxonomy overhaul deferred until validated |
| Run Strong, Conditioning Training and companion, Mobility and companion, 5K, Push-Up/Pull-Up, Macros, Hub | Keep current programming; existing guidance and engines already substantially align. Optional educational refinements and extra branches not justified as mandatory changes by this evidence. | Prior targeted engine checks; full release suite required. No numerical prescription changes |
| Coaching / planned and future guides | Internal framework applies; preserve price/scope and sample demonstration. Pistol Squat remains planned; use contract before building. | No changes to coaching offer or release status |

Permanent regression commit `84add458`: extends existing `scripts/audit-program-data.mjs` with standard/Starter display and Glutes logic tests. Executed script body in-memory against staged source with file/assert/console adapters; all passed. This is not a Node checkout run or browser certification. Staged edits do not yet equal live deployment. Pass 2 targeted source implementation complete for the above scope; deeper dosage redesign, sprint-zone and intensity taxonomy, external-load changes, and advanced-method trials deferred pending specific evidence/approval. Pass 3 must verify integrated code, interactive storage (especially Glutes), full CI/browser suite, language/navigation, actual mobile rendering, then obtain release authorization and verify live deployment.

## Pass 3 — release validation (2026-12-01)

All four GitHub Actions workflows completed successfully on tested head `f84518c1cf5f48e5327e52025611c146c362d8ae`, PR [#46](https://github.com/vtrackstar/bfit/pull/46).

| Workflow | Verified result |
|---|---|
| [Site smoke tests](https://github.com/vtrackstar/bfit/actions/runs/46763364638) | Success: static syntax/links/design, editorial, milestones, workload checks, desktop/mobile Chromium, accessibility/navigation, workout storage/downloads including new Glutes cases, Gamer Fit, 50+, public links and read-only coaching form; 5K browser job also passed |
| [Coaching regression](https://github.com/vtrackstar/bfit/actions/runs/46763364662) | Success |
| [Understanding Macros](https://github.com/vtrackstar/bfit/actions/runs/46763364653) | Success |
| [Mobility development checks](https://github.com/vtrackstar/bfit/actions/runs/46763364769) | Success |

Initial smoke run failed because a Macros-specific subtitle rule was inside the shared navigation CSS snapshot. Commit `6a136e31` restored exact snapshot parity and retained the subtitle styling locally. Commit `f84518c1` added browser tests for Glutes progression, reload, legacy logs and export. Retest passed. No change to prescribed Athleticism data or Foundation generation; no new universal dosage thresholds.

Release status: automated validation passed at the above revision; publication not yet authorized or performed. This documentation-only checkpoint does not change the tested guide code. Confirm latest head/base and required checks before merging. Verify the Pages deployment and live resources after merge; record published revision as the next evidence-review baseline. Original coach XLSX workbooks and physical-device/manual first-reader checks remain unverified. Do not claim those checks passed.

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
Read docs/BFIT-PROGRAMMING-EVIDENCE.md (including Universal Programming Framework and current-resource applicability) and the latest README on main. Continue the monthly evidence-based programming review using the latest research roundup and independently verified original studies. Audit current programming logic, record Keep / Consider-Test / Change decisions by guide, consolidate shared changes, and propose the fewest safe implementation passes. Preserve BFit's coaching philosophy and beginner-friendly teaching standards. Do not change or publish programming until recommendations are discussed and approved. Update the evidence register with verified findings, decisions and checkpoints. If separate workstreams are needed, assign explicit scope and use this register for handoff.

## Change history
- 2026-12-01: Pass 3 automated release validation passed all four workflows at tested head f84518c1; publication and physical-device checks outstanding.
- 2026-12-01: Staged Pass 2 guide refinements and regression cases; current prescribed data preserved, source checks passed; browser and publication outstanding.
- 2026-12-01: Pass 1 staged: source-level effort and set labels corrected, existing workload audit expanded, current set-classification reference and four verified evidence decisions recorded. No prescribed dose changes; browser/deployment verification pending.
- 2026-12-01: Adopted Universal Programming Framework v1.0 and current/future resource applicability ledger; recorded source-level audit results and pending implementation checks. Documentation only; no public program logic or dosage changed.
- 2026-12-01: Established review process and provisional December intake. No guide audit, scientific verification, workout changes or deployment checks performed as part of this documentation setup.


## Monthly audit checkpoint — 2026-12-02 (incremental)
Baseline main: [22fe8af6ff4f99d803d0fcbeee1fa5e565615c1c](https://github.com/vtrackstar/bfit/commit/22fe8af6ff4f99d803d0fcbeee1fa5e565615c1c). Prior tested programming head f84518c1 is an ancestor (compare reports 299 commits ahead, zero behind); this is not a fresh release certification. December roundup candidates available in this conversation. Independently verified four original publications; no additional systematic search claimed. No new numerical prescription warranted.
- Pang & Li, 2026-10-31, https://www.mdpi.com/2075-1729/16/11/1847: 33 reviews, 30 critically low and 3 low AMSTAR2 confidence; selected acute/chronic comparisons cannot establish preserved adaptation. Keep U04/U05; low confidence for chronic equivalence.
- Nagatani et al., 2026-09-22, https://doi.org/10.1186/s40798-026-01106-w: 37 studies; mean velocity SMD cluster 0.60 (95% CrI 0.42–0.80), intra-rest redistribution 0.41 (0.08–0.75), inter-rest redistribution 0.42 (0.26–0.61). Acute outcomes only; no clear meaningful superiority among alternatives. Consider-Test optional athletic resistance work, not mandatory or evidence of chronic sprint transfer.
- Wang et al., 2026-10-09, https://doi.org/10.7717/peerj.21807: PubMed abstract verified, 12 elite-athlete studies, 5–18 weeks, loads >=75% 1RM; narrative concurrent interventions, small samples, one COD study, no GRADE. Keep concurrent philosophy, no universal loading threshold; low-to-moderate confidence. Full-text appraisal not completed this run.
- Havers et al., 2026-04-01, https://doi.org/10.1186/s40798-026-01012-1: 12 studies/274 participants; hypertrophy SMD 0.04 (95% CI -0.29–0.36), strength -0.04 (-0.34–0.26), perceived exertion 1.62 (0.33–2.91). No demonstrated superiority or equivalence. Consider-Test experienced time-constrained clients only; moderate practical confidence for short-term comparisons. No new default drop sets.

### Incremental source review and provisional decisions
- Athleticism: parsed all 1,128 standard embedded rows at baseline; 196 have positive running metres, 182 positive contacts. Existing load fields separate lifting/holds, braking/cuts/reactive trials and pogos, but running combines build-ups, fly approaches, fly zones and other running. Effort renderer now distinguishes holds from lifting RIR. Keep dose and rest. Consider-Test row-level planned segment and contact-intent taxonomy (existing deferred work, not a new discovery); avoid treating planned fast-zone distance as measured high-speed exposure. Example 3 x (25+10)m = 75m approach + 30m fly, 105m total. Validate all standard and Starter rows, totals, mixed-intensity and unilateral conventions, no prescription or saved-state changes. Metrics: actual sprint splits, jump output, rest and sport workload. Historical source workbooks unavailable.
- Foundation: generator source retains minimal-equipment pulling limitation and practice vs strength distinction. Keep; test actual elapsed time and paired rest before adding methods. Metrics: achieved sets/reps/load/RIR, time; 2/3-day and equipment branches.
- Glutes: two main sets, about two minutes rest or longer, optional accessory; log captures controlled reps and effort. Keep; optional drop-set trial outside default plan. Test legacy logs, progression and export if any change; measure time, effort, adherence and load/reps.
- Weekend Warrior: two strength days plus optional cardio/strength slot, aerobic minutes separated from gym elapsed time. Keep; no default drop sets. Test timer, actual session duration, paired rest and missed-day handling; measure completion and recovery.
- Gamer Fit: distinguishes movement breaks from training, traditional strength rest 2–5 min, progression after controlled top-range reps on two workouts. Keep; verify chosen static plan vs Skill Tree and avoid counting breaks as hard sets.
- Run Strong: readiness for faster work considers recovery and external load; no doubling missed work. Keep. Measure comparable pace, duration and recovery.
- Build Your Conditioning: engine success requires full dose, quality, normal recovery and no pain/external/reduced flags; hard scheduling checks existing hard work and adjacent demand. Keep. Test external load, time shortening and mode-specific progression if revised.
- 5K: engine requires comparable recovered exposures for acceleration; current milestone re-audit records recent measured distance gate and symptom handling. Keep; no new endurance progression justified. Test pace/goal switches, missing distance and recovery gates.
- Push-Up/Pull-Up: current source includes symptom pause/readiness and actual performance logic; recent Pass 2 record describes low-rep pathways and recovery requirements. Keep; no new thresholds. Test low-rep entry, pain/uncertainty, missed sessions, legacy records and check caps.
- Pistol Squat: newly on main; engine and adaptive-state explicitly distinguish pain/uncertainty from unusual recovery, require current side-specific status, preserve referral flags. Keep; verify affected-side pause, certificate versus workout qualification, no import bypass in future safety review. No new numerical defaults approved. Owner addendum scope is pistol-specific; universal migration belongs to separate safety workstream.
- Keep Moving 50+: planner supports manageable strength and gradual progression; separate 2026-12-02 mobility decision record documents yoga-inspired option and confidence vs ability. Keep strength/aerobic/balance distinction; no new mobility dose based on these four papers. Test supported options, actual task ability and recovery.
- Build Your Mobility: engine and persistence excerpts inspected; Keep current direction provisionally, no new directly relevant evidence. Full transition tests not executed.
- Conditioning education, Mobility education, Macros, Exercise Library and coaching: no new programming change justified by four sources; current applicability ledger consulted, not full source audit of these resources this run.

### Consolidated next steps (not approval)
1. Keep U01–U08 and current prescriptions; reconcile stale README “Pistol Squat is planned” sentence and historical register wording with current main as a documentation task. Do not rewrite historical records.
2. If approved, one focused Athleticism taxonomy/measurement pass (explicit planned segment/intent vs measured output; preserve current data and no new thresholds), then regression/release verification. Do not duplicate ongoing universal safety or milestone audits.
3. Optional individualized experiments only: matched-load/reps/rest-budget comparisons for explosive lifting; drop sets on suitable accessories for experienced clients. Track session time, output, subsequent performance, recovery and adherence; no claim of equivalent adaptation.
Coverage: source excerpts from Foundation, Glutes, Weekend Warrior, Gamer Fit, Athleticism, Run Strong, 50+, conditioning companion/engine, mobility companion/engine and all four milestones; prior decision and validation records read. Not a full branch-by-branch engine or browser execution audit; no physical device, original workbook, live deployment or human-reader checks performed. No live code changed. Next review: next monthly evidence cycle or material new evidence.


## December 4 education-first architecture and programming reconciliation (PR #66)
Owner's later direction supersedes historical applicability instructions to maintain the free Foundation generator and parallel multiweek free builder experiences. Retain historical records above as dated audit evidence. U01–U08 remain the canonical programming logic; apply them to the 15 repeatable static weeks and Gamer Fit educational reading, not a new generator. Six Your First engines remain protected; links may change without changing programming. Historical Weekend Warrior and Glutes are phased out of promotion and preserved as research sources. The private Lab M01–M12, HO-025 v0.4, SP-01–18, AD-F01–13 and HJ-F01–13 provide provisional research directions; do not treat synthetic cases or draft paid doses as approved. Incorporate applicable taxonomy, conditional progression, roles, exposure and time accounting, not unapproved pricing or paid event programs. See [15-week arithmetic and evidence reconciliation](BFIT-FREE-GUIDE-PROGRAMMING-RECONCILIATION-2026-12-04.md). No default clusters, supersets or drop sets imposed; acute velocity and reduced time do not prove equal chronic adaptation. Keep prescription approval, actual outcomes and release gates separate.


## December 22 practitioner-informed athletic development — Auburn case study

Owner direction: learn from coaches who deliver results as well as scientific research. This supplements U01–U08, not a replacement or authorization of new numerical prescriptions. Source: owner-supplied 12-slide Instagram carousel by performanceguy_eric describing Damon Davis's Auburn basketball approach (some slides labeled AI content). Original interview, P3 rankings, 1080 testing protocols, comparator data and longitudinal graph not independently verified. Treat as practitioner-reported hypotheses, not causal or controlled evidence.

### Evidence integration standard
Use the research trio: (1) original scientific studies and reviews, (2) documented practitioner systems and real-world outcomes, (3) athlete/client feedback and implementation experience. Record source, population, context, outcome, limitations, transferability and confidence separately. Seek contradictory evidence; successful programs do not isolate which component caused success. Use Keep / Consider-Test / Change and distinguish observed outcomes from illustrative graphics. Prefer original interviews and actual training records over social summaries.

### Decisions and generator acceptance criteria
- Keep phase-prioritized concurrent development for competitive athletes; a weight-room block may coexist with concurrent sport exposure. Maintain goal-driven mixed training for general population and recreational hybrids. No mandatory linear blocks or unloading weeks.
- Consider-Test individual limiting-factor profiles: training age, calendar, available weeks, current sport load, movement competency, strength, power, speed, braking/redirection, work capacity and recovery. Assign develop/maintain/practice/not targeted roles; allow multiple development priorities. Missing or incomparable data must remain unknown; no automated diagnosis, clearance, or invented normative thresholds. Short timelines favor familiar effective methods, not compressed biological adaptation.
- Keep movement competency and appropriate effort before load progression. No universal RPE 5–7 or fixed five-pound increase; distinguish RIR-based resistance effort, whole-session exertion and explosive output. High RPE is not inherently unsafe.
- Keep Olympic lifts and derivatives optional, chosen for intended stimulus, experience, equipment and instruction time. Distinguish loaded receiving, pulling and landing demands; trap-bar jumps still involve landing. Do not infer superior neurological engagement or lateral transfer from complexity alone.
- Consider-Test deceleration metadata: approach distance/velocity, braking exposure, cut angle, planned/reactive task, resistance magnitude and direction, exit performance, side and prescribed versus measured output. Resistance may reduce entry speed; no automatic claim of increased braking load. Do not copy the reported 10 x 10 m, 10% bodyweight, 90 s protocol as a default.
- Consider-Test fresh peak output, repeated-effort output and post-work output retention as distinct assessments. Match testing setup, prior workload and recovery; report absolute and relative change only for comparable valid observations. No deliberate fatigue testing by default or inference of resilience from a single post-conditioning ranking.
- Keep longitudinal continuity across programs: preserve history, exercise identities, comparable benchmarks and prior training context; do not reset development on program switch. No assumed year-two breakthrough. Simplicity and repeatable execution take priority over novelty.
- Keep strength as a potential supporting capacity, not a universal prerequisite for speed/power or guarantee of injury prevention. Use appropriately scaled concurrent exposures.

### Applicability and validation
Athleticism, Athletic Development, Specialized Sports Performance and individual coaching: review existing source against the criteria above before proposing changes. Progress/assessment and future Coach/Team tools: consider comparable longitudinal benchmarks and explicit missing-data handling. Exercise Library/importer: preserve canonical IDs, original exercise names and distinguish movement metadata from session-specific intent; never infer a dose or substitute automatically. General population, Foundation and milestones: retain current scope and prescriptions; apply simplicity, competency and continuity only where relevant. Respect December 4 education-first architecture; do not resurrect retired generators.

Required tests before any engine change: low/high training age; short/long timelines; strong-but-slow vs weak-but-fast vs unknown profiles; dense competition and external sport load; unavailable equipment and unfamiliar Olympic lifts; pain/safety precedence; comparable vs changed testing setup; missing observations; unilateral contact counting; unchanged legacy outputs and saved records. Verify no new mandatory testing, thresholds, or workload inflation. Track strength, sprint splits, jump output, braking/exit performance, repeatability, adherence and recovery as appropriate. Review original practitioner source and relevant research before any dosage experiment; record approval and regression results separately.

Status: documentation/context update only. No live generator, workout, pricing, safety or deployment changes; no independent scientific verification of carousel claims in this entry.
