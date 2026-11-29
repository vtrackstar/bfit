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
