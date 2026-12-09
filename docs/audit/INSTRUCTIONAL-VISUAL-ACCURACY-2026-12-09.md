# BFit instructional visual inventory and accuracy audit — 2026-12-09
Owner request: review every guide image for angular/anatomical accuracy; retain useful accurate visuals. Main snapshot: 118f6888d9604b02d012e813ef2947e0ea3c996c. Reviewed 27 HTML pages under guides/, milestones/ and exercise-library/ (including secondary/retained pages), selected linked rendering scripts, and inline SVG markup. 24 inline SVG occurrences / 18 distinct graphics, including one decorative running track. Six duplicated occurrences verified by identical source (50+ muscle/bone and Conditioning four charts). Three encoded SVG data assets are excluded from instructional count. Social cards and external video frames are excluded; no claim of reviewing their actual image pixels. No full rendered-browser inventory or physical-device validation.
 
| ID | Graphic | Source | Disposition |
|---|---|---|---|
| V01 | Incline push-up | milestones/first-push-up/index.html | Revised candidate: collinear landmarks, fixed limb lengths, contact |
| V02 | Floor push-up | same | Revised candidate: same person and segment dimensions as V01 |
| V03 | Pull-up positions | milestones/first-pull-up/index.html | Revised candidate: fixed bar, grip spacing, exact equal upper/forearm lengths, torso/leg proportions |
| V04 | Muscle fiber adaptation | guides/50-plus/index.html; example-week.html | Keep conceptual; not measured histology |
| V05 | Bone network | same | Revise candidate pending anatomically grounded reference: original parallel crossing bands are not representative of interconnected trabeculae |
| V06 | Weekly activity counts | guides/50-plus/example-week.html | Keep |
| V07 | Standing start/flying segment | guides/athleticism/example-week.html | Keep |
| V08 | Weekly squat budget | guides/foundation/example-week.html | Keep |
| V09 | Oxygen deficit | guides/conditioning/index.html; example-week.html | Keep conceptual; no predicted kinetics |
| V10 | HR lag | same | Keep conceptual, relative scales |
| V11 | Work-rest density | guides/conditioning/example-week.html | Keep; 6 x (30s+90s) = 12min; 6 x (30s+30s) = 6min |
| V12 | Pacing | guides/conditioning/index.html; example-week.html | Keep; example cadence not prescription |
| V13 | Repeatability | same | Keep; comparable setup and recovery |
| V14 | Muscle actions | guides/mobility/example-week.html | Keep with chair-squat context; direction alone is not contraction type |
| V15 | Run-walk clock | guides/run-strong/example-week.html | Keep; 5+6x(0.5+1.5)+3=20min |
| V16 | Track illustration | guides/run-strong/index.html | Keep decorative; not scaled |
| V17 | Screen-day rhythm | guides/gamer-fit/walkthrough.html | Keep illustrative |
| V18 | Food vs protein weight | guides/understanding-macros/index.html | Keep; 94.24/304=31% |
 
No inline exercise drawings found in Your First Pistol Squat, 5K, Mobility, Conditioning, Weekend Warrior, Build Your Glutes or Exercise Library (including inspected exercise card renderer). No obligation to create illustrations for all exercises; written references and verified demonstration links remain useful.
 
## Accuracy standard proposed for visual QA
- Classify instructional exercise, conceptual anatomy, data/timeline, or decoration. Use accurate geometry for instructional exercise; use reviewed anatomical references for tissue depictions and label conceptual art.
- Use consistent views, fixed segment lengths and joint landmarks across poses. Validate contacts, support and range. Do not prescribe arbitrary joint angles or infer clinical safety from an image. Show distinct start/end poses when a movement demonstration requires them. Explain angle variability rather than treating a schematic as a universal technique target.
- Use accessible descriptions, mobile/desktop rendering, clear labels; independently assess novice comprehension; verify linked demonstrations separately.
- Correct or remove misleading illustrations rather than add decorative images as a substitute. Do not alter workout prescriptions during a visual-only change.
 
## Executed checks and limitations
V01/V02 unrounded generated coordinates: torso 87, thigh 52.2, shin 34.8, upper arm 36, forearm 36, head offset 28 in common drawing units; two distinct body inclinations 33.881 and 17.044 degrees; rounding only at serialization. V03: each pose forearm 39 and upper arm 42, bar y=50, top chin y=45 in common drawing units. These are geometric checks only, not anatomical validation or universal movement criteria. SVG source replacement isolated; no programming or video changes. Human biomechanics review, exact-head CI, browser/mobile visual QA, external demonstration verification, and bone anatomy revision remain outstanding. Do not claim all images certified or deployed.

## Expansion pass — 2026-12-09
The initial inventory above describes the original main snapshot, not the expanded candidate. V05 has now been revised in both locations as an explicitly conceptual connected-network schematic, with mobile-sized labels. V01/V02 share the same illustration scale with the new wall variation.
 
| ID | New graphic | Placement and reason |
|---|---|---|
| V19 | Supported partial pistol squat | Pistol Squat Learn the Movement: distinguish working foot, elevated free leg and fixed hand support |
| V20 | 90/90 top-view schematic | Mobility example-week 90/90 lesson: distinguish front/rear hip roles; knee geometry is not measured hip rotation |
| V21 | Shallow unloaded overhead squat | Mobility example-week lesson: explain combined shoulder reach, hip, knee and ankle movement, without implying assessment or compulsory depth |
| V22 | Hinge versus squat | Foundation example-week exercise selection: same segment lengths, contrasting knee bend and hip displacement |
| V23 | Chair rise | 50+ example-week supported instructions: fixed chair and foot coordinates; seated forward lean and standing finish |
| V24 | Wall push-up | First Push-Up starting-position reference: same body scale as incline/floor, fixed wall contact |
 
Placement review: retain existing Athleticism start/flying diagram and Conditioning work/recovery diagrams, Run Strong run-walk clock, Gamer Fit day-rhythm, Macros food/protein comparison, Foundation set budget, Mobility muscle actions and 50+ weekly activity counts. No additional figures forced into adaptive 5K or Conditioning workout screens, Weekend Warrior, Build Your Glutes legacy guide, exercise-library cards or general mobility routine builder: existing timers, written references, links and goal-specific lessons cover the current needs. Do not duplicate or introduce unvalidated technique images simply to populate each page. New illustrations are not prescribed joint-angle targets; side views collapse depth and cannot determine out-of-plane rotations, individual movement quality, balance or safety.
 
References consulted for education/placement, not certification of BFit drawings:
- International Osteoporosis Foundation: https://www.osteoporosis.foundation/health-professionals/about-osteoporosis/bone-biology
- Trabecular bone microarchitecture review: https://pubmed.ncbi.nlm.nih.gov/19019718/
- Cleveland Clinic 90/90: https://health.clevelandclinic.org/90-90-stretch
- NHS chair rise: https://www.nhs.uk/live-well/exercise/strength-exercises/
- CrossFit overhead squat reference: https://www.crossfit.com/essentials/the-overhead-squat (loaded/full movement reference, not the beginner prescription)
 
Executed: source-signature and length regression checks on 15 position/segment fixtures against branch files, all passed within 0.015 drawing units; identical V05 SVG in both placements confirmed. Pistol guide JS parsed successfully. Added scripts/instructional-visual-geometry.mjs to the existing visual teaching workflow, including isolated browser label/overflow checks at widths 260/320/560 for 10 SVGs. Isolated browser results and full page/device results are not claimed as executed here. Source signatures tie fixture coordinates to reviewed source rather than independent detached drawings; fixtures are not an anatomical simulation. Human coaching review and exact-head CI remain gates; no programming or exercise library catalog changes, no publication claim.


## Owner review — supported and full pistol squat comparison
Owner approved the side-by-side direction with less forward torso inclination in the supported example and hip below knee in the full example. Replaced V19's standalone supported SVG with a comparison (still one unique figure; 24 distinct instructional/educational SVGs total). Both example positions use matching torso (50), thigh/shin (45 each), free-leg segments (45 each), and upper arm/forearm (22 each) drawing units. Approximate torso inclination from vertical 25° supported / 23° full; knee flexion from full extension 102.71° / 165.40°. These are drawing measurements, not normative human technique or evidence of biomechanical feasibility for every individual. Both poses show planted stance foot and clear free foot; supported hand reaches fixed rail, full has no external support. Source-linked regression now checks 18 fixtures, all passed in tool execution, including explicit depth and inclination. JS syntax check passed.
Prior exact-head CI at 6bc40270: existing visual teaching baseline/candidate comparison passed (32 rendered cases and eight print checks), but new isolated visual check failed 90/90 label overlap. Increased label spacing and viewBox height; latest browser result must confirm. Site smoke also failed the app-guide source-evidence synchronization gate; not fixed by modifying or bypassing unrelated app evidence. Other completed relevant checks passed: SEO, coaching regression, pistol preview, mobility, navigation. New head remains staged; no merge until checks and app evidence reconciled. Human technique and in-context device review remain outstanding. Gallery in chat reproduces source geometry with display styling adapted, not actual page screenshots; duplicate art shown once, external video frames and branding/social assets excluded.


## Owner request — shallow and deep overhead squat comparison
Replaced V21's single shallow pose with two same-scale unloaded poses (still one unique figure). Matched torso 50, thigh/shin 45 each, upper arm/forearm 22 each in drawing units; same ankle and hand x-coordinate; planted-foot geometry and straight arms. Shallow knee flexion 56.34°, torso inclination 18.66°, shin inclination 19.47°; deep knee flexion 150.69°, torso inclination 20°, shin inclination 43.54°. Orange hip/knee markers and deep knee-height reference show depth. These are illustrative coordinates, not an assessment or required range; deep example is optional. No programming changes. Source-linked fixtures expanded to 21; all passed in tool execution. Exact-head browser/CI and human anatomical review remain pending; unrelated app-guide sync gate previously failed. Not published.


## Exact-source qualification and app-guide reconciliation
2026-12-09: run 48240522103 (head fb7c922da134d42b43ce9f76e1ca3688ed216bc1) completed successfully: 21 source-linked geometry fixtures, 32 existing guide render checks, 8 print checks, 30 isolated SVG checks and 44 in-context illustration renders at four viewport widths (320,390,768,1200). See https://github.com/vtrackstar/bfit/actions/runs/48240522103. No physical-device or independent human anatomical validation is claimed.
The source fingerprint guard includes guides and milestones, so the visual changes invalidated the existing Hub fingerprint without altering the hosted app. The same workflow independently computed base 118f6888d9604b02d012e813ef2947e0ea3c996c fingerprint 9f8f3cd1f514fd7072529c1f750b0bf4fb55d11217e51080efa7437f7fd6a3e1 (exact match to previously approved Hub record) and candidate fingerprint a8ee5e46f5184de21349cbf22e54def5d50ffa157deb976466b5ef98d9c3e2c2. Git tree comparison established exactly seven changed files in the fingerprint scope; exact source comparison after removing only the added/revised figures, their captions, the pistol figure function and invocation, and replacing the two preexisting diagram functions established no remaining differences. The original hosted release revision, provider seal, URL, features, saving/installation/privacy evidence and all generated user-facing app-guide copy remain unchanged. The config fingerprint was updated only, not the guard or host evidence. This is a Hub visual-source reconciliation, not a newly hosted app build or a new claim of live app verification. Rerun full smoke and release checks before merge; if the protected source changes again, require a new scope review. Owner approved the pistol and overhead comparisons in chat. Remaining physical-device/independent human review is not represented as completed.


## Release review follow-up — 2026-12-09
All seven applicable workflows passed on 5239617dbb95de1f1571d78cf48644e08dc887de (full site run 48241665820; visual run 48241665691). On owner request to finish review/publication, a further source-based technical examination identified a small but meaningful orientation issue: the floor and incline push-up hand strokes pointed toward the feet rather than toward the head. Corrected both strokes while preserving wrist coordinates, segment lengths, support contact and all program logic; added direction assertions that passed in direct execution. Reference: ACE Push-up (https://www.acefitness.org/resources/everyone/exercise-library/41/push-up/) specifies fingers forward or slightly inward. Checked the 90/90 front/rear rotation distinction against https://health.clevelandclinic.org/90-90-stretch and overhead comparison against https://www.crossfit.com/essentials/the-overhead-squat; these are instructional references, not independent validation of the drawn angles. Retain the owner-approved pistol and overhead poses unchanged. The prior green commit's fingerprint is now stale by design; use the new workflow's exact-source evidence to reconcile the changed Hub fingerprint and rerun all release gates. The assistant's reference-based technical review does not constitute independent human anatomical approval. Do not describe it as such or merge until the stated release gate is satisfied or the owner explicitly revises the release gate with the limitation recorded.
