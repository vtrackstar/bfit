# Understanding Macros release record

Status: BLOCKED FOR PUBLICATION; development isolated.
Baseline main: 6f920d3b40ca32a9cd4b4539aef624675b3669a0. Hub index blob: 6b7610023e18177d8f40dea37974ce1e2054634b.
Source manuscript: Understanding-Macros-Manuscript.md, Library version 1. Two independent audits and consolidated 90-item decision list in Jobs conversation. Preserve six chapters, approved voice changes, half-portion steps, food-first optional science, nontracking route, representative example day.

## Dependency baseline
Drive keyword searches BFit, nutrition, Food: exercise libraries only, nutrition/food targets not found. Exact spreadsheet ID, formulas, permissions and version not verified. Known reported issue: oats 393 calories returns zero workout subtotal; separate pre/post needed. Root cause unknown; no correction or retest performed. Locate exact reader sheet and food banks before writes; snapshot formulas, data and version.

## Gates
- Editorial revision: pending.
- Scientific claim-to-source verification: pending.
- Food source/date and portion verification: pending.
- Spreadsheet repair and regression: blocked on identification.
- Interactive implementation: pending.
- Accessibility, navigation and hub regression: pending.
- Publication and live verification: not attempted.

## Recovery
Resume on understanding-macros-release-20261129; inspect current branch head and this log before writing. Do not merge until critical gates pass. Keep production main intact. Baseline above is the rollback reference; use a targeted revert of release changes rather than resetting unrelated main commits.

## Checkpoint: reader estimator draft
Recovered original Nutrition_Tracker_with_Instructions.xlsx Library file 00000000a59871f5b708383ac49fd903 v1 and Washed_to_Worldclass_PLYO_PROGRESSION_UPDATED.xlsx file 000000003acc81f5a7d08896e5b14bf0 v1. Original Diet Estimation J6 wildcard SUMIF matches both workout types; J7 sums category subtotals. Saved oats row 393.2773109243697, subtotal 0, daily 1869.961764234162 vs correct 2263.239075158532. Root cause of saved zero remains unconfirmed. Original files unchanged.
Replacement workbook BFit_Reader_Estimator_DRAFT.xlsx generated in chat, file ID file_00000000fcc881f5804c52afadfdfa36. Five tabs: Start Here, Diet Estimation, Food Database (10 provisional entries), Fast Food Bank (126 inherited entries), Regression. Direct daily sum, separate exact normalized categories, unassigned bucket, invalid input checks. Banana serving provisionally changed from 105 g to 118 g; scientific source check still pending. All nine executed formula tests passed in artifact_tool: oats pre, oats post, trailing space, blank category, zero, negative, unknown food, invalid quantity text, half Chipotle side. No formula-error matches. Expected/actual values stored in Regression tab. Reader inputs cleared. Original saved value defect reproduced, original engine root cause not confirmed. Native Excel/Sheets interoperability, visual review, public food provenance, broader food bank, revised manuscript, website and integration remain pending. Do not publish this draft. No main changes.

## Editorial and source checkpoint
Manuscript committed c47505363ea24d4c726eb92b8f1401ed70ef8518 at docs/understanding-macros-manuscript.md. All six chapters revised; main path practical and optional science. Adopted both audits' scope, half-step controls, label guidance, no-scale route, meal timing, representative day, RDA context and estimate uncertainty. Rejected universal supplement dosing, mandatory prediction, default lower activity and arbitrary macro categories. USDA SR Legacy 09040 reference confirms banana 118 g/105 kcal (https://resources.finalsite.net/images/v1703097886/chambersburgk12paus/yhjldammdesimjei66dd/banana__fresh.pdf). Official Chipotle US nutrition PDF confirms black beans 4 oz, 130 kcal, fat 1.5 g, carbs 22 g, protein 8 g (https://www.chipotle.com/content/dam/chipotle/menu/nutrition/US-Nutrition-Facts-Paper-Menu-3-2025.pdf). FDA serving size guidance, ISSN 28642676, timing meta-analysis 24299050, US 2025–2030 guideline 1.2–1.6 and USDA DRI calculator description checked. Full inherited food bank provenance, RDA primary source, supplement-specific evidence and live calculator interaction still pending. Yogurt and almond milk illustrative labels. Revised day: 534,242,440,105,80,635 kcal; cumulative 534,776,1216,1321,1401,2036; protein 23.6,8.3,39,1.3,14,41 =127.2. Plate fat 12.35 g. Moving yogurt preserves total; extra yogurt +80 kcal +14 g. Workbook draft must be synchronized to 1.5 g bean fat and revised example. No production changes. Publication blocked pending implementation and integration tests.

## Implementation and integration checkpoint
- Core website: c47fab107630691bb14c3518fb41ea9e7f3c8f2f, guides/understanding-macros/index.html.
- Initial hub insertion failed with "Missing guides closing anchor"; expected adjacent closing div/section did not match actual markup. No file write occurred. Inspected real boundary before exercise-library link; inserted exactly one guide card, read back and verified removal of the card restores original bytes. Corrected commit 085c89eb74a0d600aa3691f16f8da2d84403c50e.
- Additional prediction, substitution, label activity and delta feedback committed 1a2315258c95ff5740f745c78defc96faad12044. Readback passes: six activity containers, five live regions, unique static IDs, all internal anchor links resolve. Full runtime tests, screen reader and mobile browser checks not yet executed.
- Spreadsheet release candidate BFit_Reader_Estimator_RC1.xlsx, file_0000000085b881f592a9d6fd6e05bacf, created from draft. Added almond milk illustrative 240mL serving; expanded lookup range; synchronized bean fat 1.5g/4oz and banana source. Executed artifact_tool calculation checks: full day all six meal macros and daily total match manuscript (2036 kcal, 59.65g fat, 255.2g carbs, 127.2g protein); move yogurt daily 2036/127.2 and post-workout zero, dinner protein 55; add yogurt daily 2116/141.2. Previous nine tests passed on draft, three additional passed on RC1; full nine-case rerun on RC1 still needed. Formula error scan zero. Inputs cleared. Original workbooks unchanged. Native Excel/Sheets compatibility and food-bank provenance outstanding; do not publicly link this candidate yet.
- Source follow-up: NIH https://ods.od.nih.gov/factsheets/Omega3FattyAcids-HealthProfessional/ and AIS https://www.ausport.gov.au/ais/nutrition/supplements/group_a/sports-foods2/isolated-protein-supplement2 support omega-3 distinctions and food-first protein options. USDA banana reference cross-checked. Remaining scientific claims/source coverage and full inherited entries unverified.
- Release gate remains BLOCKED: final food provenance, native spreadsheet compatibility, workbook delivery/integration, full browser/accessibility checks, current main comparison, CI and live deployment. No main merge or publication.
