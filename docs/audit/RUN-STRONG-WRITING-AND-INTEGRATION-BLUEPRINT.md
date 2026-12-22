# Run Strong — writing and integration blueprint
December 22, 2026 | Preparation only; not approved final copy.

Companion to RUN-STRONG-EDITORIAL-FRAMEWORK.md and RUN-STRONG-CONTENT-RESEARCH-TRIO.md. Baseline inspected on main: guides/run-strong/example-week.html blob f38aa47f51ddf32844773d66c78c44b270e6d711. Shared reading router inspected after Foundation pilot #248. The owner's handwritten Foundation revision will establish voice. This blueprint specifies what to teach, not how Coach Bryan would phrase it. No runtime edits or new training prescriptions.

## Reader outcomes and chapter order
A reader should be able to (1) decide where to start, (2) identify types of running and why they are used, (3) choose and regulate effort without a watch, (4) select one appropriate example week, (5) fit resistance training around it, and (6) adjust training based on recent performance and recovery.

Use chapter numbers as display labels, never as durable routing identity. Proposed new #book-chapter-run-types between existing chapter 1 and chapter 2, with #run-types as lesson anchor. This preserves all five existing chapter IDs and section bookmarks. The router builds pager order from DOM order; it does not require numerically sequential IDs. This is a proposed implementation decision, to be checked with actual cross-guide link and browser tests. Do not rename historical #book-chapter-2 through #book-chapter-5; #book-chapter-3 remains the running-week selector.

| Display chapter | Stable group ID | Lesson sequence |
|---|---|---|
| 01 Getting started | book-chapter-1 | learn; first-run |
| 02 What kind of runs are there? | book-chapter-run-types (new) | run-types (new); running-details (relocated from prior intensity chapter) |
| 03 How hard should I run? | book-chapter-2 | zones; nested running-pace-example |
| 04 Choose a running week | book-chapter-3 | existing week with beginner-week and performance-week options; steady-week |
| 05 Strength training for runners | book-chapter-4 | strength; running-week-review |
| 06 How to improve | book-chapter-5 | repeat; event-decisions; nested running-decision-example |

Keep #safety, #book-safety, #manual-safety, #book-next-steps, #full-guide, #guide-contents, #top and all existing IDs. In the new structure #running-details intentionally leads to the relocated lesson in chapter 2; #book-chapter-2 still leads to intensity. Existing conditioning link to #zones and exercise-library links must still work. Preserve six script references byte-for-byte unless a separately approved integration change requires otherwise.

## Writing briefs

### 1. Getting started
Opening question: What can I comfortably do now? 
- Readiness: already challenging to walk; comfortable walking but little recent running; already regularly running. Clear action for each, no diagnostic label or fitness test gate invented.
- Preparation: comfortable shoes, safe route or treadmill, weather and effort. Keep symptom guidance and direct safety link, no footwear injury-prevention claims.
- Practice: original 20-minute first run–walk, exact diagram and text. Five minutes walking, six rounds of 30 seconds easy jog/90 seconds walking, three minutes walking. Show that three minutes is actual jogging, not the whole session. Easier option remains.
- Closing decision: first-distance completion via Your First 5K, or this handbook's example weeks when appropriate. Never ask a reader to run both programs at once.
- Avoid re-explaining each run type here; point to chapter 2.

### 2. What kind of runs are there?
Opening question: What am I trying to accomplish with today's run?
Use a small comparison table or three compact groups, not eleven identical cards. Distinguish primary purpose from format and intensity. The following is a content map, not fixed physiology or a prescription.

| Concept | Explain | Teaching boundary |
|---|---|---|
| Run–walk | Alternating running and walking to manage continuous running demand | Not only for beginners; walking is a valid option |
| Recovery run | Very low-demand run if already able to tolerate it | Rest or walking may suit better; no guaranteed accelerated recovery |
| Easy run | Comfortable aerobic work | Effort changes with route, conditions and individual capacity |
| Steady run | Sustained, somewhat more demanding running | Terminology varies; not every moderate run is threshold work |
| Long run | More duration relative to familiar sessions | Not a fixed mileage or mandatory weekly increase |
| Progression run | Gradual increase in effort during a run | Not a requirement to finish all-out |
| Tempo / threshold | Sustained faster work; threshold is a physiological concept, tempo is a broader coaching label | Not interchangeable exact paces; preparation matters |
| Intervals | Repeated work and recovery; purpose depends on work duration, intensity and recovery | Not synonymous with sprinting or one training zone |
| Fartlek | Variable-paced continuous or alternating running | A flexible format, not a standardized dose |
| Hill session | Terrain-based work, with different possible goals | Hills can increase demand without increasing pace |
| Strides | Brief smooth fast accelerations with recovery | Not all-out sprints, not a full training session in themselves |
| Sprinting | Speed-oriented high-intensity work | Advanced preparation and coaching as appropriate; no new novice sprint dose |
| Race pace | Pace descriptor tied to an event and individual goal | Not a standalone training type; no universal intensity |

Writing sequence: aerobic purposes first, sustained faster running second, variable/repeated formats third, speed distinction last. Race pace is a short contextual explanation, not a separate required type. Use the actual easy run and interval examples from the guide as references; don't add extra workouts. Preserve #running-details explanation: 81–96 minutes main clock, only 8 minutes controlled hard, Thursday includes 10 easy + 16 interval clock + 5 easy = 31; additional walk preparation recorded separately. If moving this explanation, keep the relationship to the performance example explicit. Where possible, avoid repeating it in full in chapter 4: cross-reference but keep workout safety/preparation self-contained.

### 3. How hard should I run?
Opening question: How can I tell if the effort matches my intended session?
- Main reading: relative effort, breathing, talk test and perceived exertion; clarify pace and heart rate are supplemental. Heat, hills, sleep, medicines and individual fitness matter.
- Keep existing five illustrative ranges and full table examples. Label overlapping ranges as teaching categories, not lab thresholds or a prescription to use all zones. Keep Z5 example caveat. Explicitly distinguish session type, effort, pace and heart rate.
- Organize deeper physiology into three lessons in natural flow: energy pathways and lactate; maximal aerobic uptake, sustainable effort and thresholds; running economy. Use precise definitions, not overextended car analogies. Research models and consumer zones differ. Short strides/sprints should not be prescribed using heart rate.
- Existing worked loop 24 versus 27 min at similar perceived effort: retain conditions and interpretation. Do not imply exact economy measurement.
- Optional advanced paragraph on intensity distribution, distinguish session count from time-in-zone; no universal 80/20 rule. Do not add a lengthy sports science lecture that duplicates chapter 2.
- Keep references near the claims they support.

### 4. Choose a running week
Opening question: Which week resembles the workload I can already recover from?
- Present three options in a concise selector; on mobile each label, audience and main-session clock should be easily scannable. Keep #book-chapter-3 selector-only entry. No implied recommendation merely from a click.
- Reuse existing data-book-choose and data-book-option behavior. Existing #week contains beginner-week and performance-week; #steady-week is separate. Keep both shared safety/preparation and selected option visible on direct links. Preserve #week direct access to both articles, print/all mode, and no-script access to all choices. No new duplicated workout objects.
- Each selected view: eligibility, safety and preparation, days/session work, main-clock total with units, recovery/alternatives, and a short explanation. Existing workout prescriptions remain the single source of truth. No automatic execution, log creation, storage change or substitution.
- Do not call main running/walking time weekly running mileage; don't silently add the performance Thursday warm-up twice. No pacing calculator, novel program doses or first-5K engine changes.

### 5. Strength training for runners
Opening question: How can I complement running without accumulating more fatigue than I can handle?
- Explain purpose and likely benefits with research limits. Strength, economy, fatigue management; do not promise prevention or performance improvement from the exact novice routine.
- Distinguish the current general strength starting option from research on heavier resistance/plyometric methods. Advanced context is educational, not a new prescription.
- Present actual six movements in their original order, sets, reps, sides, effort/rest and equipment alternatives; 10 dynamic resistance-pattern sets plus 2 trunk-control sets per visit, 35–50 min estimate; up to two optional visits only when recovery allows.
- Explain choose/replace existing lifting instead of stacking it; avoid hard legs immediately before priority hard run, possible easy-day or separate-day option. No fixed mandatory separation duration.
- Preserve running-workload-and-strength comparison and its nuances; consider an example schedule diagram only if it adds a clear choice not repeated in table. Link to Foundation and exercise library.

### 6. How to improve
Opening question: Should I repeat, reduce, change or progress?
- Start with comparable sessions: duration, actual jogging/walking, effort, conditions and next-day recovery. Leave missing comparable data unknown.
- Establish repeat as valid, reduce when current demand exceeds capacity, change one relevant variable when appropriate; modest increase only after manageable repeatability. Stop for symptoms per safety guidance. Distinguish ordinary fatigue from symptom safety, no diagnosis or algorithm added.
- Retain original example changing one 60 s jog/120 s walk repetition to 70/110 with same overall time. Retain no automatic percentage and no doubling missed workouts.
- Explain recent session demand and cumulative workload without making the observational distance-spike research a hard injury cutoff.
- Preserve event comparison: first vs faster 5K/10K, 800m, 1500m/mile. Completion vs continuous running vs performance are distinct. Half/full marathon context remains optional scope decision, not a new training schedule.
- Keep worked Alex review, #running-decision-example, and referral to existing adaptive First 5K.

## Exact-prescription ledger (baseline extraction)
| Source | Invariant |
|---|---|
| #first-run | 5 min walk + 6 x (30s jog + 90s walk) + 3 min walk = 20 min, 3 min jogging; comfortably walks 20–30 min; easier alternative |
| #beginner-week | Mon 6 x (1 min easy jog + 2 min walk), 18 min; alternative 30s/150s. Thu 15–20 min comfortable walk or walk/jog using Monday's times. Sat repeat Monday or walk 18 min. 51–56 min main time; 12–18 min jogging conditional, lower if shorter bouts/walking |
| #steady-week | Already comfortable about 75–90 min across three days; Mon 25 min easy, Thu 25 easy, Sat 30–40 easy; 80–90 main min; Tue/Fri optional strength/walk, Wed/Sun rest/normal activity. Shorten all three if beyond recent exposure |
| #performance-week | Tue 20–25 easy; Thu 10 easy + 4 x (2 controlled hard + 2 easy jog/walk) + 5 easy; Sun 30–40 easy only if already comfortable. 81–96 min main, 8 hard. If unfamiliar, same time easy. Existing volume limit |
| #week / #steady-week | 5–8 min walking/easy jogging prep and 5 min walking finish, except performance Thu already includes prep/finish. Extra jogging counts in workload |
| #zones | Z1 1–2, Z2 2–4, Z3 4–6, Z4 6–8, Z5 8–10. Preserve examples: 10–15 walk; 20 easy if comfortable; 10 easy + 10 steady + 10 easy; prepared 10 easy + 2 x 6 hard with 2 easy between + 8 easy = 32; no Z5 in sample weeks |
| #strength | 2 x 8–10 chair stands/goblet squat; 2 x 8–10 dumbbell hinge; 2 x 10–15 calf raise; 2 x 8–12 incline push-up; 2 x 8–12 supported row per side; 2 x 5–8 dead bug per side. 90–120s rests up to 3 min; about 2–3 good reps left (no mandatory estimation); one visit 10 + 2, two 20 + 4 |
| #event-decisions | 60/120 to 70/110 seconds in one bout, same total; no automatic percent rule |

Note: source's 12–18-minute conditional beginner jogging total is an educational example, not a calculation for every possible Thursday variant; if a reader varies the walk/jog pattern or stops a partial round, actual jogging time differs. Review wording against exact source rather than silently changing the prescription. Preserve existing table values, articles, exercise library links, safety notices and lower-effort alternatives. A change to any dose requires separate programming review.

## Visual teaching briefs
1. Existing runwalk-clock: keep SVG, native caption and exact proportions; 20-minute total, six equal repeated bouts, 3-minute jog total. Do not replace verified diagram for appearance alone.
2. Owner-directed revision: replace abstract effort strips with useful, geometrically accurate worked session examples. Owner's suggested caption: “Here’s an example of how each run type can be structured within a 30-minute session with a warmup and cooldown jog included.” Use a common 30-minute horizontal scale, explicit preparation, work, recovery and cooldown durations; all segments sum to 30 and are proportional. Use actual worked examples, not arbitrary heights or fake physiological curves. Use plain coaching language. Illustrations of continuous, interval, progression and fartlek formats are proposed; review any newly specified session structure with owner and programming evidence before publication. Warm-up/cooldown jog applies only to these prepared-runner examples, not a requirement for everyone; walking alternatives remain in beginner material. Do not present every run type (strides, maximal sprinting, long runs, etc.) as fitting one 30-minute template. Preserve original guide prescriptions.
3. Existing five-zone comparison: normal text wrapping, accessible semantic table, responsive scroll region and explicit hint when necessary. Keep all teaching examples. Color not needed to understand intensity. Avoid gauge/gradient that suggests precise boundaries.
4. Week selector: accessible text-first choices with explicit main-clock units; no graph that treats all time as running or hard work. Separate 8 hard minutes from elapsed main clock. Existing sample rows remain readable even at 320px.
5. Progress decision: small flow or short numbered decision text; safety first, repeat/reduce/change/progress; not a medical screening tool or app logic. If diagram, include equivalent native text and noncolor labels.
Visual decisions are provisional pending owner voice samples and actual rendering. No decorative stock photography or manufactured charts.

## Voice capture protocol
Owner feedback, December 22: abstract caption “Heights and durations are illustrative, not prescribed intensities” sounded AI-generated. Prefer useful coach explanations tied to actual examples, as in the 30-minute-session caption above. Change the underlying diagram to match that explanation; do not merely relabel arbitrary geometry. Necessary limitations belong in clear context rather than repetitive generic caveats. This is a direct voice reference, not inferred style.
When Foundation handwritten material arrives, extract observable patterns rather than inventing a persona: sentence length and rhythm, explanation order, preferred terminology, how examples are introduced, transitions, degree of direct address, and how technical terms are explained. Keep exact submitted examples separate from inferred guidance. Do not claim Coach Bryan personally experienced an example unless he supplied that fact. Create a short shared style sheet after owner acceptance; do not edit source in advance. Scientific claims and coach-authored prose are reviewed separately.

## Implementation and acceptance handoff
- Rebase/reconcile this isolated planning branch against then-current main before implementation. Confirm guide blob and shared router, record any differences; no force overwrite.
- Preserve existing route, stable IDs, script references and safety data. Add only scoped design changes as needed; no cross-guide shared changes without compatibility tests.
- Exact source parity: workout article text/rows/links, tables and numbers, original safety notes and figure/caption. Use narrow explicitly reviewed editorial expectation changes, never remove candidate text wholesale to make a test pass.
- Browser tasks: fresh home, keyboard-open contents/reference tools, Begin reading, six lessons in display order, previous/next/history/reload, all old chapter IDs and direct lesson anchors, #running-details relocated correctly, three week options and their prep, all-print and JS-disabled states, safety hold persistence, glossary, reading only with no session writes, links to actual exercise library/First 5K/Foundation.
- Layout 320/390/768/1366, reflow at enlarged text, supported themes, focus visible, no page overflow, no individual-letter table fragmentation. Actual screenshots and human reading review (no synthetic participants). All shared site regressions; review app fingerprint separately and never change production Worker merely for reading page.
- Research evidence: verify each new factual claim directly from the source before final publication; prior research log is a targeted evidence inventory, not proof every cited link has been independently revalidated in this pass. Do not change dosage based on unverified citations.
- Owner feedback required for final voice and visual choices; document decisions, not assumed approval. Framework work can proceed without publication.

