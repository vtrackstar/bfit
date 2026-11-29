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
