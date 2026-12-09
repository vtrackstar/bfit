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