# BFit cross-guide information consistency standard

Approved scope: independently usable educational resources that teach compatible concepts. Individualized combination of full programs, workload redistribution and shared tracking are outside this standard and remain coaching decisions. Existing useful overlap, workout prescriptions, saved data, public paths, prices and guide identities stay intact. Follow the Universal Programming Framework and editorial/design standards.

## Information ownership
| Concept | Primary BFit reference |
|---|---|
| Resistance training and general progression | Foundation; Universal Programming Framework |
| Athletic performance and workload accounting | Athleticism |
| Energy systems, fatigue, cardiovascular perceived effort | Conditioning |
| Pace, running-specific zones and workouts | Run Strong |
| Flexibility, mobility, movement control | Mobility |
| Food, portions, nutrients and food-reference data | Understanding Macros |
| Definitions and exercise technique | Exercise Library |
| Sedentary habits and everyday recovery | Gamer Fit |
| Functional fitness and balance | Keep Moving 50+ |

A primary reference is an editorial source, not a prerequisite for another guide. Explain unfamiliar terms where first needed; link only when the reader benefits from further depth. Preserve legitimate differences in target audience, intent, setup, progression, dose and modality. Repetition is useful when it builds understanding. Use consistent general aerobic effort cues (2–3 easy, 4–5 steady, 6–7 challenging/controlled hard, 8 hard, 9–10 near-maximal/maximal); running zones can have overlapping approximate ranges. The scales are not exact conversions to heart-rate, threshold or public-health categories. Lifting RPE/RIR, holds and explosive technique use modality-specific cues. Count qualifying aerobic minutes, not all elapsed time. Preserve individual safety and readiness checks.

For repeated food examples, specify edible/raw/cooked state, reference serving, units, provenance and rounding. Different brands and preparations can legitimately differ; only match equivalent references. Scale nutrients from the same gram basis, sum unrounded values, round for display. Distinguish BMR under standard resting conditions from resting-energy estimates; TDEE includes resting energy, activity and digestion. Different equations and activity factors can yield different estimates.

## Contextual link behavior
- Optional educational/technique/research links to another guide: ordinary inline links, relevant section when stable, open in new tab with rel=noopener and an accessible new-tab cue. Keep the explanation locally sufficient.
- Intentional navigation (hub, chapters, start or switch to companion program): retain normal same-tab navigation and established centered destination cards.
- Existing glossary tooltips and exercise-library references retain their appropriate behavior. No floating universal back button, no duplicate links solely to satisfy a quota, no combined-plan generator. Back to top stays on the current page. Do not add a new hash route merely to force a deep link; use a working landing page and identify the lesson where necessary.
- Preserve human beginner-friendly language; define only terms needed, keep examples practical, avoid unnecessary defensive sentences.

## December 1, 2026 — Pass 1 checkpoint
Branch: cross-guide-information-consistency. Source baseline: main following PR #46. Scope narrowed by owner after audit; this is a staged update, not publication.

| Resource | Applied / retained |
|---|---|
| Coaching | Banana serving 105 g → 118 g edible, consistent with Macros FDC 173944 reference. Sample one/two banana quantities 105/210 → 118/236 g preserve intended food amounts and sample totals. Oats and yogurt match sample-label references. Link to Macros section opens separately. Other foods are different entries, not interchangeable; private workbook not edited or revalidated. |
| Run Strong | General effort table matches Conditioning rating bands; preserve overlapping zone estimates, explain distinction, link to Conditioning effort lesson. |
| Weekend Warrior | Align progression wording for push-ups, split squats, rows, gym lifts, bridges and holds with effort/control/recovery; clarify qualifying aerobic time. No timer or prescribed sets/reps changes. |
| Foundation | Add contextual Macros and Conditioning references. Generator and energy formula unchanged. |
| Athleticism | Clarify exercise-modality effort distinction with link to Conditioning; embedded prescription JSON unchanged. |
| Gamer Fit | Refine optional Macros, Mobility and Conditioning references, qualify activity minutes; existing companion program links retained. |
| Keep Moving 50+ | Explain equivalent vigorous/moderate activity and qualifying time; progression wording accounts for recovery; optional Foundation reference. |
| Mobility and Build Your Mobility | Preserve complementary teaching and actual practice engine; optional educational references open separately. |
| Conditioning and Build Your Conditioning | Contextual running and technique links, research/lesson references; companion navigation and adaptive engine retained. |
| Understanding Macros | Link to Foundation Food and recovery estimator, explain different equation/activity estimate. Food bank untouched. |
| First 5K | Optional Run Strong effort and Foundation links open separately; running engine untouched. |
| Glutes, Push-Up, Pull-Up, Exercise Library, hub | Keep current working logic, definitions and navigation unless verification identifies specific inconsistency. Planned Pistol Squat inherits standard. |

Source checks performed: shared oats/Greek yogurt/banana data match exactly (40 g/150 kcal; 170 g/80 kcal; 118 g/105 kcal respectively, plus macro values). Foundation actual Mifflin estimator gives resting 1767.5 and maintenance 2474.5 kcal for coaching example (30 y, 80 kg, 178 cm, male equation, 1.4 factor); sample targets 150 g protein, 70 g fat, 311.125 g carb total 2474.5 kcal. Coaching planned sample calculation 2441.7931 kcal, 150.8069 g protein, 307.65 g carbohydrate, 73.5853 g fat; preserve distinction between planned totals and example target. Classic script parsing checked for Coaching, Macros, Foundation, Run Strong, Weekend Warrior, Athleticism and Gamer Fit at inspected revisions. Embedded JSON and inline style blocks unchanged in compared Athleticism, Foundation, Gamer Fit, Macros and Mobility files; Foundation generator identical. These are source-level checks, not browser/CI certification.

## Pass 2 release requirements
Independent final concept review and targeted exercise/food reference review; verify any remaining discrepancies rather than rewriting compatible content. Confirm exact section links, new-tab behavior, original session state, mobile/keyboard accessibility, plain-language wording, saved-state regression, existing programming tests and unchanged prescriptions. Add permanent checks for duplicated food references, effort table bands, targeted contextual links and section anchors. Run repository workflows; document failures and fix genuine regressions before release. Record release revision and verify live GitHub Pages. Include shared-information consistency in future monthly evidence audits. Physical devices, independent first-reader trials, private workbook reconciliation and exhaustive external food-label/exercise verification remain separate limitations; do not claim tested. No publication until release gate met.
