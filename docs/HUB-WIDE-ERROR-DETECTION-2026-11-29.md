# BFit follow-up error-detection audit — 2026-11-29

Baseline: main release c0a3ed17790d63bcff01eee356a4eb339bf38ce4 (Gamer Fit evidence/programming, interaction and consistency release). Work on isolated branch; no production merge until exact-head tests pass.

## Scope and verified findings
- Screened source for 17 public entry pages: Hub, Coaching, Foundation, Athleticism, Run Strong, Conditioning, Keep Moving 50+, Mobility, Understanding Macros, Build Your Mobility, Build Your Conditioning, Weekend Warrior, Build Your Glutes, First Push-Up, First Pull-Up, First 5K, Exercise Library. All retrieved complete HTML with closing tags. No duplicate static IDs or missing same-page static anchor targets in this narrow scan. Checked selected high-impact/low-impact labels and stale coaching language; no new exact matching errors in scanned rendered-text candidates. Also searched selected generator source for these terms. This does not certify generated states or exercise prescriptions.
- Gamer Fit latest release changes and ledger reviewed; whole-file retrieval returned empty for its large HTML, so not independently rescanned here. Keep in CI; use source chunks or a repository checkout for fresh exhaustive review.
- Keep Moving 50+: clarified study age (60+), supervised trial design, online 2024 / journal 2025 publication, benefit differences by volume and limited impaired-population evidence. Source https://pubmed.ncbi.nlm.nih.gov/39405023/ . Exact single passage replacement, markup preserved. Commit 49366ac.
- Conditioning: checked 115-trial HIIT review https://pubmed.ncbi.nlm.nih.gov/41804294/ and 239-protocol acute review https://pubmed.ncbi.nlm.nih.gov/42237396/ ; existing distinction between acute and longitudinal evidence retained. Macros: verified current 1.2–1.6 g/kg guideline at https://www.realfood.gov/ and correct illustrative arithmetic; no changes to these sampled claims.
- README historical status labeled explicitly to avoid conflict with current catalog (64d0701).
- Public-link test was probing retired coaching form rather than current inquiry URL. Updated probe to match current coaching page (7ccb13f). Actual form submission, routing and email delivery not performed.
- Cross-page fragment validation added to static site check, including embedded BFIT record handling; also detects retired/omitted current coaching probe (ce2b855). Verified existing static target IDs for sampled coaching, Conditioning and Mobility cross-links. Full CI pending.

## Required next passes
1. Systematic claim ledger per guide: claim, actual study population, design, intervention, measured outcome, limitations, evidence strength and wording. Include exercise library and generated/downloaded content, not just educational prose.
2. Program and progression integrity: power before fatiguing strength where intended; impact vs intensity, exercise alternatives, rep/sets/rest and prerequisites, missed sessions, pain/recovery gates, weekly totals, duplicate workload across companions. Verify table, engine, exercise-library record and download agreement. For nutrition verify units, half servings, totals, and food provenance. Keep safety and individualized scope; do not silently change prescriptions.
3. Interaction regression and release: test fresh and returning users, back/forward and deep links, search/filter restoration, reload, import/export/reset, mobile/desktop, keyboard and screen-reader affordances, and date rollover. Run existing full workflow suite and inspect exact-head results; retain original IDs, pricing, storage keys, and behavior. Physical Safari, human comprehension, video playback, native workbook execution, external provider verification remain separate manual gates. No claim that all guides are error-free.

Treat automated text matching as triage, not scientific verification. Record confirmed errors separately from potential issues, and do not publish on a failed or unverified gate.


## Pass 1 — independent source verification, continuation
Initial PR head aad6e410ea7028c74c5fc3c954b475948fad95aa: site smoke workflow 46329304864 succeeded. Subsequent commits invalidate that exact-head result. Do not treat it as current release approval.

| Resource / claim | Original evidence checked | Finding and action |
| --- | --- | --- |
| Keep Moving: resistance volume | https://pubmed.ncbi.nlm.nih.gov/39405023/ | 151 randomized trials, 6306 participants aged 60+, physical function vs strength, limited evidence in physically impaired population; confirmed prior revision, corrected source label to online 2024 / journal 2025 (16ae911). |
| Keep Moving: bone density | https://pubmed.ncbi.nlm.nih.gov/28975661/ | LIFTMOR: supervised resistance and impact training in screened postmenopausal women with low bone mass. Existing population/supervision qualification retained. |
| Glutes: squats vs hip thrusts | https://pubmed.ncbi.nlm.nih.gov/37877099/ and https://www.frontiersin.org/journals/physiology/articles/10.3389/fphys.2026.1987823/full | Similar glute growth in studied groups; did not compare combination against either alone. 2026 correction is funding disclosure, not an updated training result. Clarified (ca4666d). |
| Glutes: frequency | https://pubmed.ncbi.nlm.nih.gov/30558493/ | Existing volume-equated frequency claim supported; two-day schedule remains practical coaching choice. |
| Run Strong: injury risk | https://pubmed.ncbi.nlm.nih.gov/40623829/ and https://bjsm.bmj.com/content/59/17/1203 | Observational adult cohort, 5205 runners, mostly men, distance of individual session vs longest preceding 30 days; association not causal or a safe threshold. Added population/limitations (93a4f78). |
| Run Strong: tendon training | https://pubmed.ncbi.nlm.nih.gov/11408409/ | Eight subjects, 12 weeks, loaded knee extensions. Existing separation from calf-hold example retained. |
| Run Strong: strength and fatigue | https://pubmed.ncbi.nlm.nih.gov/40016936/ | Trained men and maximal strength/plyometric program; existing limitation retained. |
| Run Strong: taper | https://pubmed.ncbi.nlm.nih.gov/30608885/ | Ten trained runners, 1500m; existing note distinguishing 5K example retained. |
| Mobility: resistance training and ROM | https://pubmed.ncbi.nlm.nih.gov/36622555/ | 55 studies in healthy participants; bodyweight-only subgroup not statistically significant. Existing qualification retained. |
| Mobility: eccentric training | https://pubmed.ncbi.nlm.nih.gov/36730587/ and https://pubmed.ncbi.nlm.nih.gov/35574461/ | Lower-limb passive ROM, healthy samples; existing qualification retained. |
| Mobility: warm-up alternatives | https://pubmed.ncbi.nlm.nih.gov/38244921/ | 38 studies, low-to-moderate evidence certainty; added limitation (61a5d22). |
| Foundation: split vs full body | https://pubmed.ncbi.nlm.nih.gov/38595233/ | Generated lesson source identifies correct volume-equated review; existing qualification retained. |
| Weekend Warrior: weekly health guidance | https://www.cdc.gov/physical-activity-basics/guidelines/adults.html | Clarified equivalent combination and all major muscle groups on at least two days (24aed96). |
| Conditioning: interval reviews | https://pubmed.ncbi.nlm.nih.gov/41804294/ and https://pubmed.ncbi.nlm.nih.gov/42237396/ | Confirmed study identities, including 239 protocols across 86 papers; deeper long-term outcome verification remains open. |
| Macros: protein guidelines | https://www.realfood.gov/ | Confirmed 2025–2030 guideline 1.2–1.6 g/kg/day; distinct from RDA and athlete guidance in existing text. |

Five guide edits committed. No intentional changes to exercise tables, code, IDs, storage, or pricing. Reviewed generated Foundation lesson excerpt and public guide source references; source checks are selective, not a full review of every study or generated route. Remaining: Athleticism generated lesson claims, Macros food/energy claims and inputs, full Conditioning bibliography/outcomes, library technique content, milestone educational/safety content, remaining 50+ pages and Gamer Fit large-file review; then Pass 2 and 3. 

## Athleticism generated lessons and workload checks

Reviewed the generated isometric, agility and jump lessons against their linked research. The isometric review covers how the training position and effort affect adaptations (https://pubmed.ncbi.nlm.nih.gov/30580468/). The agility review covers team-sport players responding to cues (https://pmc.ncbi.nlm.nih.gov/articles/PMC12912675/). The jump test repeated one- and two-foot jumps in 108 youth basketball players within a week (https://pubmed.ncbi.nlm.nih.gov/40257354/). The separate biomechanics study examined how male basketball players used each leg during a two-foot takeoff (https://pubmed.ncbi.nlm.nih.gov/39217917/). Revised the two jump link labels to identify their actual subjects and questions.

Revised the reader-facing lessons to explain an approach, an isometric hold and the adductors where they first appear within those lessons. Replaced abstract descriptions of skipping, takeoffs and calf holds with actions. The Athleticism workload audit passed for 1,128 rows across 32 program-weeks. All 18 local static, editorial, design, workout-data, engine and simulated-interface commands passed, including the site scan across 22 pages. This checkpoint covers selected Athleticism lessons. The other evidence and browser items listed above remain open.

## Macros serving calculations and estimator inputs

Compared all 25 built-in food records across the web estimator and downloadable workbook for food identity, base amount, unit, calories and three macros. All matched. Compared the 15 restaurant records with the adult ingredient rows in the official US Chipotle [nutrition table](https://www.chipotle.com/content/dam/chipotle/menu/nutrition/US-Nutrition-Facts-Paper-Menu-3-2025.pdf). All matched, including serving sizes. Independently scaled the 14 sample-day entries with decimal arithmetic. All six meal totals matched the guide table in all four nutrient columns. The day adds to 2,036 calories and 127.2 g protein. Workbook food records were inspected directly. Native workbook recalculation and independent sourcing for every nonrestaurant food remain open.

Clarified the web estimator's restaurant quantity prompt so readers know to enter 0.5 for half of the displayed serving. Fixed a form validation issue where an invalid custom-label value could block adding a preset after switching foods. The hidden fieldset is now disabled, and switching back restores the draft with validation active. Added a browser regression covering the switch, half serving and restored custom input.

Follow-up food source check: retrieved the USDA FoodData Central records for roasted chicken breast (171477), cooked long-grain white rice (168878), avocado (171705), hard-boiled egg (173424), raw apple with skin (171688) and banana (173944). Checked edible weights and per-100-g energy, protein, carbohydrate and fat against the teaching portions. The rice example uses an illustrative 0.5 g fat compared with 0.28 g in the cited entry. The egg uses 77 calories per 50 g compared with 77.5 when scaling USDA. Retained the guide's approximate numbers consistently across chapters and workbook. Updated reader references with named links for all six and marked all four example product labels. Together with the 15 Chipotle entries, this accounts for all 25 presets.

## Reader voice

Removed defensive comparisons from nine public resources, including the Macros workday, Mobility practice block, Conditioning lessons, Run Strong, Gamer Fit, the 5K milestone and coaching sample. The guide now introduces its sample workday by telling the reader whose meals to follow and which columns to read. The permanent editorial standard asks editors to teach the action or state the evidence directly and retain warnings that change what the reader should do. It also records what Bryan means by the car comparison. The Macros, Mobility and site workflows passed on the preceding Macros revision 71397947. The wording changes require fresh checks.

## Conditioning research and reader decisions

Checked three passages against their cited reviews. Bi and colleagues compared repeated training in 115 randomized trials involving 3,196 participants, ranging from sedentary people to competitive athletes. The guide now identifies the comparison group as moderate-to-vigorous continuous training. Schoenmakers and colleagues compared time near maximal oxygen uptake within individual sessions across 239 protocols. That outcome now appears as the question the study asked. Schumann and colleagues compared adding aerobic work to the same strength program across 43 studies. The guide explains explosive strength when it appears and gives a scheduling example for someone who wants to jump higher. The training plans and progression rules are unchanged. The rest of the Conditioning bibliography and the exercise-library technique review remain open.

## Combined evidence, exercise cue and reader check

Matched all 27 unique journal links in the Conditioning guide to Europe PMC title and abstract records. Compared their topics and conclusions with the associated lessons and reference labels. This was an abstract-level check. Coaching examples and BFit workout doses were reviewed separately from study findings.

| Topic | Study scope and editorial decision |
| --- | --- |
| [Cycling and running](https://pubmed.ncbi.nlm.nih.gov/42267259/) | Group comparisons on aerobic fitness and running tests had wide intervals. Qualified the cross-training lesson, FAQ and reference note. |
| [Heart and circulation](https://pubmed.ncbi.nlm.nih.gov/26756625/) | Endurance training can change pumping capacity and oxygen delivery. Narrative review includes human and animal data. |
| [Changes within trained muscle](https://pubmed.ncbi.nlm.nih.gov/39390310/) | Human exercise-training review examined mitochondrial and capillary changes. Initial fitness and the outcome measured matter. |
| [Oxygen use at the start of exercise](https://pubmed.ncbi.nlm.nih.gov/23798293/) | Mechanistic review of oxygen uptake as effort changes. The everyday second-wind example illustrates one possible explanation. |
| [Overlapping energy systems](https://pubmed.ncbi.nlm.nih.gov/11547894/) | Review of maximal efforts describes simultaneous energy supply. Exact proportions depend on the effort. |
| [Energy during intense exercise](https://pubmed.ncbi.nlm.nih.gov/21188163/) | Physiology review describes interactions among energy pathways. No timing cutoffs added to the workouts. |
| [Repeated-sprint fatigue](https://pubmed.ncbi.nlm.nih.gov/21780851/) | Review identifies several possible contributors across sprint protocols. No single cause assigned to readers. |
| [Lactate metabolism](https://pmc.ncbi.nlm.nih.gov/articles/PMC13559195/) | Broad review distinguishes associations from causal effects. Corrected the link label that implied a review dedicated to delayed soreness. |
| [Lactate as fuel](https://pubmed.ncbi.nlm.nih.gov/29617642/) | Mechanistic review describes movement and reuse of lactate. No individual diagnosis drawn from a burning sensation. |
| [Training for repeated sprints](https://pubmed.ncbi.nlm.nih.gov/21846163/) | Athlete-oriented review covers sprint ability and recovery. Match-performance transfer remains uncertain. |
| [Effort terminology](https://doi.org/10.1249/MSS.0000000000003795) | Joint expert statement on intensity terminology. BFit reader cues are practical estimates. |
| [Recovery after hard intervals](https://pmc.ncbi.nlm.nih.gov/articles/PMC12294763/) | Retrospective analysis measured heart rate and oxygen uptake in specific interval sessions. The guide graph is illustrative. |
| [Heart-rate drift](https://pubmed.ncbi.nlm.nih.gov/22410803/) | Review covers rising heart rate during prolonged effort, especially in heat. No universal heart-rate adjustment. |
| [Exercise in heat](https://doi.org/10.1152/physrev.00038.2020) | Physiology review addresses heat strain, hydration and mitigation. General guidance preserves symptom-based stopping. |
| [Interval structure](https://doi.org/10.1007/s40279-013-0029-x) | Programming review focuses on cardiopulmonary responses to combinations of work and recovery. |
| [Repeated sprint training](https://pubmed.ncbi.nlm.nih.gov/38041768/) | Meta-analysis in athletes reports fitness adaptations with uncertainty about the best way to vary the workouts. |
| [Interval types in athletes](https://pubmed.ncbi.nlm.nih.gov/40605061/) | Network meta-analysis compares changes in oxygen uptake. Its protocol rankings do not determine a beginner dose. |
| [Energy contribution measurement](https://pmc.ncbi.nlm.nih.gov/articles/PMC12507823/) | Methods review compares estimates of aerobic and anaerobic contributions. The reader gets qualitative descriptions. |
| [HIIT over weeks](https://pubmed.ncbi.nlm.nih.gov/41804294/) | Randomized trials comparing hard intervals with moderate-to-vigorous steady training. See previous checkpoint for the corrected comparator. |
| [Oxygen uptake during a workout](https://pubmed.ncbi.nlm.nih.gov/42237396/) | Review of interval protocols examines time spent near maximal oxygen uptake in one session. |
| [Resistance circuits](https://pubmed.ncbi.nlm.nih.gov/33924785/) | Training review examines strength, fitness and body composition across circuit programs. The cited programs differ from the BFit circuit. |
| [Strength alongside cardio](https://pubmed.ncbi.nlm.nih.gov/34757594/) | Review compares the same strength program with and without aerobic exercise. Outcomes differ for explosive strength and maximal strength. |
| [Marathon fatigue](https://pubmed.ncbi.nlm.nih.gov/42647332/) | Integrative review discusses interacting factors in hitting the wall during marathons. The FAQ limits the analogy to that context. |
| [Fuel during exercise](https://pmc.ncbi.nlm.nih.gov/articles/PMC12375902/) | Human metabolism review focuses on fuel use during aerobic exercise. |
| [Change in body composition](https://pubmed.ncbi.nlm.nih.gov/34822354/) | Meta-analysis finds little average difference between interval and steady exercise for changes in fat mass and fat-free mass. |
| [Body fat in apparently healthy adults](https://pubmed.ncbi.nlm.nih.gov/39003682/) | Umbrella review compares intervals with steady exercise and inactive controls. Outcomes and comparison groups matter when interpreting differences. |
| [Energy during recovery](https://pubmed.ncbi.nlm.nih.gov/32656951/) | Review measures post-exercise oxygen consumption and energy use across recording periods. FAQ now names the comparison and the measurement window. |

Screened the 231 approved Exercise Library records for missing fields, repeated instructions, and cues that assumed knowledge of another exercise. Revised 18 entries (18 sets of instructions and four additional cues), including all three glute bridge entries, plank variations, the curl to press and the walking lunge. Propagated matching standalone Gamer Fit text and verified the two repository catalogs agree. Verified 22 revised cells in each of the living master and writable approved feed. The changes cover entry and return positions, controlled holds and what to repeat. No new exercise doses or demo approvals.

Reviewed the four Keep Moving 50+ entry pages and the milestone entry copy, including the pull-up research label and 5K pace interpretation. Updated the Foundation schedule choice, Gamer Fit break example and sleep wording, and selected shared glossary definitions. Native LibreOffice Calc recalculated a temporary copy of the reader workbook. Half a yogurt, half a Chipotle bean serving and half a custom food produced 155 calories and 12.5 g protein together. An unknown food and incomplete label each displayed a check message and contributed nothing. Original workbook retained.

Outstanding firsthand checks include physical iOS Safari, a screen-reader session, first-time reader comprehension and real Excel or Google Sheets import/recalculation. This pass did not manually verify every external video, commission independent clinical review or submit a coaching inquiry.
