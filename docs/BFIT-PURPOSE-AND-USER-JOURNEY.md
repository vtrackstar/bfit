# BFit Purpose and User Journey Standard — draft v1
Status: preparation only; not a production release or authorization to implement fixes. Owner asked to prepare while Gamer Fit navigation is completed independently.

## Principles
1. Each named experience has one primary purpose (Learn, Assess, Build, Train, Reference, Track, Review, Coaching inquiry). A resource may offer several; these are internal classifications, not mandatory public nav categories.
2. Navigation is a promise: label, description, destination, first meaningful action and outcome agree.
3. Required inputs must have an explicit plan, safety or task consequence. Educational reading and reference access must not require unrelated setup. Keep necessary safety gates; make optional experiments genuinely optional.
4. Apply the car-store test: explain the next useful action in familiar words, define technical terms when relevant, offer depth on demand. Avoid unnecessary defensive prose; retain meaningful limitations.
5. Distinguish sample demonstrations, optional self-exploration and personal assessments. Examples do not mutate real records.
6. Transitions between purposes are explicit; references support the task and allow return. Preserve independent guide use rather than force uniform templates or dependencies.
7. Saved progress is a convenience, not a redirect that overrides explicit intent. Preserve legacy links, records, backup schemas, and completed history; destructive changes require clear consent.
8. Provide actionable recovery for incomplete setup, empty states, skipped workouts, safety pauses, unavailable equipment, invalid imports, unavailable storage, and completion.
9. Completion reflects actual achievement, not opening a screen, attendance alone or submitting intake. Preserve approved programming and safety rules, coaching price/benefits and interaction functionality unless separately justified.
10. Approve intended behavior independently of implementation. Tests must establish both required outcomes and forbidden behavior; never validate a manifest only against itself.

## Acceptance workflow
Use config/bfit-journeys.json as a draft inventory; resolve actual selectors and reviewed expectations after rebase. Each journey should identify audience, entry, purpose, required/optional inputs with reasons, allowed state writes, forbidden behavior, meaningful exit/next action, reference return, relevant states, evidence and owner decisions. Test public UI actions rather than only internal navigation functions. Test fresh storage, saved and incomplete states; direct links; Back/Next; refresh; skipping optional choices; state isolation; safety; legacy import/export; reference return; relevant failure states. Exercise every meaningful branch using representative equivalence classes, not a combinatorial explosion.

Automatable: destinations, form visibility/requirements, storage diffs, expected outputs, navigation state, history, accessibility automation, responsive layout, exports/imports, recovery and safety invariants. Human review: beginner comprehension, proportional friction, teaching sequence, copy and tone, evidence and professional scope, physical device and assistive technology usability. Record these separately; no inference of human pass from CI.

Integrate with existing BFIT_EDITORIAL_STANDARD.md, BFIT_DESIGN_STANDARD.md, docs/BFIT-HUMAN-LANGUAGE-STANDARD.md, docs/BFIT-PROGRAMMING-EVIDENCE.md, milestones/BUILD_STANDARD.md and cross-guide information standards. Existing guide-specific architecture and safety requirements remain authoritative within their scope. Monthly programming audits should flag changed journey decisions. No edits to these files during preparation.

## Release
After owner resumes: re-read current main and Gamer Fit changes; compare with this baseline, retire already-corrected findings and retest. Add independently approved journey tests (start with failing reproduction where appropriate); wire into site-smoke-tests only after approval. Run exact candidate checks including path-filtered Conditioning and Macros suites; document manual reviews, missing evidence and exceptions. Verify deployed critical paths separately. No merge or deployment during preparation. External inquiry checks read-only unless owner separately approves test submission; transient failures must be distinguished from confirmed blockers.

## Gamer Fit reconciliation
The guide-specific docs/GAMER-FIT-NAVIGATION-STANDARD.md documents its separate Learn, Build, Browse, Train and Reference experiences. Treat PR #53 navigation as current baseline, not an instruction to impose its structure on other resources. Existing regression checks are evidence for specific assertions only; independent visible CTA-to-exit, state isolation and human comprehension checks remain mandatory.
