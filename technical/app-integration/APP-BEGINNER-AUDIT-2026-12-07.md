# App beginner audit — Pass 3 release gate

Owner requested the beginner audit be included on December 7. Apply BFIT_EDITORIAL_STANDARD.md, docs/BFIT-HUMAN-LANGUAGE-STANDARD.md, docs/BFIT-PURPOSE-AND-USER-JOURNEY.md and BFIT-ECAS. Baseline 28e61b355e5adb1b2bfe79f16360b28a4207a0ce. Private rehearsal only.

## Findings and corrections in this batch
| Journey | Source-review finding | Correction / evidence |
|---|---|---|
| First visit | Internal term “Initialize fictional app records”; first visit and missing history not the same | Clear local-saving action; retain sample/private-test boundary; old-record review visible before initialization |
| Learn | “Pinned educational reference” describes implementation rather than reader benefit | Plain description and reading without setup, no training writes; return to Learn rather than Train |
| Train | Generic descriptions do not distinguish five different routines | Explain goal and audience in one short sentence per routine; choose one; optional reading, no extra assessment |
| Progress | Internal “confirmed/native” language | Plain saved-training wording; no completion credit from reviewing history |
| More | “Checked evidence file” obscures purpose | Download and check saved records with explicit no-restore limitation; retain privacy warning |
| Safety | Medical limits and return requirements are consequential | Retain stop/advice requirements and explicit safety destination; no relaxation |
| Navigation and accessibility | Compare intended action with actual link, target and focus | Automated beginner task walkthrough 320/390/768/1366px; keyboard activation; 44px standalone targets |

## Required closeout beyond this batch
- Audit all nine actual training experiences, their dynamic feedback, first-workout instructions, setup/optional branches, safety and error states, progress, interrupted and returning states, glossary/exercise references, print/download content, and offline reading. Retain independent educational value. Do not require reading or account setup to access education.
- Review novice-friendly information density and progressive disclosure for different ages, attention needs and reading levels; do not assume diagnosis or disability. Review screenshots, zoom, keyboard, focus, contrast, form labels, and screen-reader output. Use measurable checks as evidence, not proof of comprehension.
- Preserve programming, safety, saved records, and product boundaries. No paid claims/pricing/checkout change; market comparison only when relevant to product decision. No new physiological claims.
- Compare actual first-visit behavior with the established website routes and reconcile unresolved links. Record every verified material finding, correction, gap, and exact build.
- Independent beginner first-click/comprehension feedback and physical-device/assistive-technology checks remain outstanding; automated walkthrough is a separate evidence class. No claim of complete human review or publication eligibility.
- Re-run on exact final candidate and carry unresolved findings into release record. Rollback: revert scoped private branch changes, not public content. No deployment.
