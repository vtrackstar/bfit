# BFit ecosystem consistency audit — 2026-11-29

Baseline main: 7e8f41ac82c0ce348025666b6c0fdf0a89d91bfd. Branch audit/ecosystem-consistency-20261129; PR #37. Owner will upload Gamer Fit separately after passes 1 and 2. Keep Gamer Fit source unchanged; retain existing regression coverage. No production merge authorized in this checkpoint.

## Pass 1
Corrected stale coaching availability in Foundation, Athleticism, Run Strong and editorial policy; added stale-copy check. Preserved $199/$499 pricing and inquiry link. Normalized standalone Mobility and Conditioning navigation groups, restored contextual inline links, shortened Glutes hub card, clarified legacy/purpose-specific navigation rules and added centered wrapping assertions at four widths. Existing shared CSS and evergreen coming-next card retained. Earlier audit job passed at ea278089, but overall smoke failed in first-5k-browser (run 46325687904, job 141543809248). Logs show same-day recovery assertion at 23:53 UTC after 20 minutes of simulated advancement. Fix f919d022 sets clock before intake to a fixed midday and advances relative to browser time. No production workout code changed. Exact-head regression outstanding.

## Pass 2
Targeted source review across public guide families excluding Gamer Fit. Clarified Athleticism lifting RPE vs running/conditioning exertion; Macros yogurt container units and initial result; Conditioning phosphocreatine explanation. Checked 13 unique glossary destinations across Foundation, Mobility, companion, Glutes and Macros against glossary.js; all present. Historical beginner and voice audits reviewed; do not claim fresh exhaustive rendered-state or human-reader review. Editorial standard now explicitly addresses car analogies, rhetorical repetition, technical terms, serving units, scientific qualifications and scope.

Selected evidence cross-check: Afonso ROM review https://pubmed.ncbi.nlm.nih.gov/33917036/ ; Alizadeh ROM review https://pubmed.ncbi.nlm.nih.gov/36622555/ ; post-exercise stretching https://doi.org/10.3389/fphys.2021.677581 ; Plotkin/Contreras hip thrust and squat https://pubmed.ncbi.nlm.nih.gov/37877099/ ; CDC effort https://www.cdc.gov/physical-activity-basics/measuring/index.html ; older adults https://www.cdc.gov/physical-activity-basics/guidelines/older-adults.html ; National Academies energy https://www.nationalacademies.org/read/26818/chapter/2 . These support sampled principles, not an exhaustive claim-to-source audit.

Macros release record reconciled with current main. Starter XLSX blob 8c540e32d592e1d0b60ed64c6e7cd0fafb55c60c (17847 bytes) matches previously tested release candidate; 125 unverified legacy entries excluded. Native Excel/Sheets execution remains unverified. Earlier 14 workbook checks and 18 guide logic checks documented, not independently rerun in this audit.

## Remaining gates
- Exact-head smoke, 5K, Conditioning, Mobility and Macros workflow results; investigate any failure without weakening safeguards.
- Expanded manual editorial review of generated screens, scientific claim coverage, library approved-only master reconciliation and food-source verification. External workbook binary retrieval rejected by connector; use an accessible copy or supported provider route for native execution. No claim that all media, reader or device checks passed.
- Gamer Fit standalone audit after owner upload, then Pass 3 final integrated regression and publication. Preserve storage, IDs, algorithms, pricing and independent guide use.

Rollback: leave main unchanged; review PR diff and revert isolated commits if necessary. Never force reset main. Update this ledger with exact test SHA and links.
