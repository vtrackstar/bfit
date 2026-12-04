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


## Pass 2 — continuation and regression checkpoint (2026-12-01)
Resumed draft PR [#47](https://github.com/vtrackstar/bfit/pull/47) from head `c807e7889add78bf16189b538fa8900e02fbf2fc`; main baseline remains `9219264a793acad9a5bff0166b3522002ffcbefb` (merged programming PR #46). No new combined programming or prescriptions approved.

- Initial [site smoke run](https://github.com/vtrackstar/bfit/actions/runs/46772248926): static links/syntax/editorial, milestone/program data, shared design, desktop/mobile page loads, hub navigation/accessibility, core flows, guide layout and beginner entry passed; separate 5K browser job passed. Gamer Fit source assertion failed because the previous exact home-page URL check no longer accepted intentional deep links. Remaining 50+ and live-link/form steps were skipped by CI. Coaching, Macros and Conditioning workflows passed on the initial head; Mobility was still running at initial inspection.
- `94806410`: updated Gamer Fit regression to require the actual optional Mobility Methods, Macros and Conditioning effort anchors, new-tab cue/target/noopener and existence of destination sections; companion workout links must remain same-tab. Verified the five link tags from the PR patch and three target IDs from repository source. The failing check is replaced with a stricter check, not removed.
- `c4101991`: permanent shared-reference regression in existing audit-program-data.mjs. Tested the added block in-memory with branch source: all three food entries match gram basis and calories/fat/carbs/protein; both general aerobic effort tables match 2–3, 4–5, 6–7, 8, 9–10; reciprocal Running/Conditioning lesson links have required attributes and existing anchors. This is a targeted source check, not full Node/Chromium certification.
- `8eb17d2d` and `e7d27312`: independent follow-up found a remaining running-technique reference in both Conditioning and its companion that replaced the reader's current tab. Both now open Run Strong's effort lesson separately. Deliberate resource selection and companion navigation remain same-tab. No workout logic modified.
- Targeted follow-up read of Mobility, its companion, Conditioning companion, Weekend Warrior, 50+ plan, Glutes and milestone source retained existing compatible goal-specific guidance. Not an exhaustive independent scientific claim-by-claim review; no unverified new dose or clinical claims were added.
- Release gate remains open: require all applicable workflows to pass on the latest PR revision, including Gamer Fit browser and 50+ steps, then merge only with release authorization and verify deployed Pages. Do not infer publication from a staged commit. Source-only inspection and automated browser tests do not replace physical-device, manual first-reader, private-workbook or independent clinical review. Keep unrelated legacy PRs out of this release.

Additional Pass 2 regression: [Mobility workflow 46772926875](https://github.com/vtrackstar/bfit/actions/runs/46772926875) passed engine/library checks but timed out in the old same-tab Gamer Fit navigation expectation. Commit `b33e455e` tests the actual popup, destination, unchanged original lesson URL, and existing saved-plan archive check instead. No Mobility engine or exercise prescription changed. Final smoke and Mobility browser results are required before release; this checkpoint does not claim they passed.

## BFIT-EIS v1.0 — ecosystem integration contract (2026-12-04)
Owner authorized integration passes and the existing weekly audit extension. This contract governs coordination, not a change in prescriptions, prices or launch authority. Read current main and open PRs, current approved decisions and verified hosted behavior before each change. Historical records remain historical; a newer explicit decision supersedes only its scope.
 
### Authority and dependency triggers
| Domain | Authority | Review affected dependencies when changed |
|---|---|---|
| Service identity, price, billing, status | Private Acquisition Workbook service catalog and dated owner decisions | Hub, Tiiny, Lab launch register, approved terms, actual Stripe prices |
| Payment facts | Stripe verified processor records | Accepted order, exact currency/total, fees/refunds, private ledger and fulfillment |
| Public implementation | GitHub main; canonical storefront generated build/index.html | Public Pages and separately manually uploaded Tiiny; record exact commit/blob and observed hosted date |
| Actual service policy | Versioned owner-approved terms and privacy notice reflecting verified practices | Form notice, acceptance, retention, email templates, customer delivery and refund workflow |
| Programming and evidence | Universal Programming Framework, Coaching Decision and Evidence Standard, private Programming Lab | Affected guide/engine, exercise references, QA, decisions and handoffs |
| Exercise instructions | Approved Exercise Library master and public release feed | Exact stable IDs in guides, builders and customer templates |
| Safety | Universal Safety and Exercise Reference Standard | All affected state transitions, forms, delivery, feedback, restore, referral and reentry |
| Visual, language, navigation | Existing visual, editorial, language and purpose standards | Affected routes, cards, links, accessibility and mobile tests |
| Resource audience/purpose/next step | config/bfit-journeys.json and actual source behavior | Hub, discovery, companion links, legacy paths and saved-state compatibility |
 
### Collaboration and release invariants
- Keep learning, assessment, build, train, reference, track, review and coaching inquiry distinct. Contextual links optional and locally understandable; no mandatory reading or unnecessary assessments. Free education and six Your First resources remain useful independently. Your First precedes paid programs. Original Weekend Warrior/Glutes URLs and state stay accessible but are not separately marketed as new free products. 
- Catalog: S13 Mobility, S14 Conditioning, S15 Weekend Warrior $29/4 weeks each; S16 Glutes $49/8 weeks; S10 Premium $199/month, S11 Elite $499/month. Changes require explicit owner decision. Glutes remains women-focused; no expansion inferred. Paid standalone program orders stay closed until separate coordinated release; inquiry is not enrollment.
- One private Acquisition Workbook for business operations, one Lab for research and programming, Stripe for verified transactions. Use stable inquiry/order/buyer, case/intake/program/version and service IDs with restricted identity mapping; do not store customer data, private payment links or keys in public repo. No duplicate financial counting, no research consent inferred, unknown not zero.
- Policy decisions HO-016/021/022/023: US adults 18+, sole proprietor, 3 business days after accepted complete intake and verified payment, 7 calendar days clarification, full refund before authoring and individual review afterward subject to rights, 90-day retention review. Actual seller identification, eligibility/state/insurance/tax/privacy applicability, notice and deletion practices, capacity and account settings must be verified. Do not treat policy approval as live release.
- Manual sequence: suitability/value review -> versioned accepted offer -> private order-specific payment invitation only after release -> verify processor -> coach-authored/approved plan -> isolated recipient delivery -> record actual time and corrections. Urgent/pain/uncertainty/referral and unresolved age/location never proceed to payment; resolve financial exceptions independently. No automated customer prescription or fulfillment.
- Separate source, synthetic/CI, actual browser/account/device, owner-reported and verified deployed evidence. Preserve previous release and decision records. Exact-head checks do not establish human review, hosted form routing or payment/recipient evidence. Store hosted upload revision and hash in release evidence; don't assume deployment from merge.
- Weekly audit: extend existing Weekly BFit Ecosystem Audit with catalog, cross-resource and commercial dependencies; do not add another scheduled task. Review changes and high-risk gaps, coordinate with monthly research and programming audits, report open INT IDs and maintain existing decision and handoff records. No auto publication, price or safety changes. Record meaningful decisions, source, alternative, limitation, approval, tests and update trigger in existing evidence register.
