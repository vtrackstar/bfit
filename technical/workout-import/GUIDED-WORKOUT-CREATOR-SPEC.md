# Guided Create Your Own Workout — UX, language and launch specification

Status: **approved product direction; not implemented or release-qualified**. This specification records the guided creation experience for the guest-first BFit launch plan. It does not claim that the current public app has a production Personal workout authority, universal runner, or manual builder.

## Product goal

Help a first-time user create a usable workout without understanding training terminology, while preserving the depth required by experienced lifters, runners and coaches.

The guiding interaction is: **ask what the person wants to make, then show only the fields needed for that kind of workout.** This takes inspiration from the quick activity selection of Apple Watch and the reusable routine model of established strength trackers, without copying either product's branding or exact interface.

## Entry point and first decision

Personal should offer three clear ways to get started:
- **Import a workout** — bring in an existing plan or file.
- **Create a workout** — build one session or a reusable workout template.
- **Start an empty workout** — begin training now and add exercises as you go.

After choosing Create a workout, ask:

**“What kind of workout do you want to make?”**

Show large, tappable choices with a plain-language explanation:
- **Strength** — “Exercises, sets, reps and weight”
- **Running** — “Distance, time, pace and intervals”
- **Speed & power** — “Sprints, jumps and throws”
- **Conditioning** — “Work periods, recovery and rounds”
- **Mobility** — “Movements, holds and sides”
- **Mixed workout** — “Combine different kinds of training”

Do not force a user to choose a permanent category. It is a starting point and can be changed; a mixed workout can contain different movement types.

A separate, later choice distinguishes **One workout** (a single session or reusable template) from **Training plan** (multiple workouts arranged across days or weeks). Keep One workout the default, and do not route a simple session through a multi-week planner.

## Adaptive fields

The selected workout type chooses sensible initial fields and defaults. Advanced fields stay collapsed under **More options** until requested.

| Type | First-view fields | Optional advanced fields |
|---|---|---|
| Strength | Exercise, sets, reps, weight, rest | RPE/RIR, tempo, percentage, load basis, side |
| Running | Run type, distance, duration, pace | Intervals, work/recovery, effort, warm-up/cool-down |
| Speed & power | Activity, distance or contacts, reps, recovery | Intensity, approach/run-up, surface, execution cues |
| Conditioning | Activity, work time, recovery, rounds | Distance, pace, effort, interval structure |
| Mobility | Movement, duration or reps, side | Hold intensity, tempo, sequence, coaching notes |
| Mixed | Each movement chooses its own modality | All supported modality-specific options |

Do not show irrelevant fields merely because they exist in the data model. Do not infer units, loads, pace, intensity, or training zones. Defaults may be offered from the user's explicit prior choices or prior performance, but must be editable and visibly identified as suggestions.

## Builder interaction

- Search and browse an exercise library filtered by the chosen type.
- Add an exercise with one action; create a custom exercise if it is missing.
- Reorder exercises; group supersets/circuits where supported.
- Add notes, equipment and coaching cues.
- Add, remove and duplicate sets or blocks.
- Save an incomplete draft and return later.
- Show previous performance beside an exercise when available, with its date and units.
- Keep the primary action obvious: **Save workout** or **Start workout**.
- Use touch-friendly controls and avoid requiring drag gestures as the only way to reorder; provide accessible move-up/move-down actions.

## During-workout behavior

The runner must use the same Personal execution and history authority as imported workouts and existing supported programs. It must not create a separate manual-workout database or a second history timeline.

- Keep the current movement and next action prominent.
- Make set completion and actual-value editing fast.
- Show previous performance without hiding today's entry fields.
- Provide a rest timer when relevant.
- Save progress incrementally and safely; support interruption and resume.
- Only expose execution controls for modalities with a tested handler. Preserve unsupported prescriptions as visible but not executable.
- On completion, save actual performance separately from the planned prescription.

## Template and change language

At save time, distinguish a one-time session from a reusable template.

During a session, when the user changes a planned movement or prescription, explain the scope:
- **Just this workout** — change today's session only.
- **Update saved workout** — change the reusable template for future sessions.
- **Save as a new workout** — keep the original and create a separate template.

Never silently change the saved template because the user adjusted today's load, reps or substitution.

## Language and terminology audit

Use short, direct, action-led language. Explain training terms at the point they first appear. Avoid jargon in the primary path; preserve technical precision in optional details.

Preferred copy:
- “What kind of workout do you want to make?”
- “Add exercise”
- “How many sets?”
- “How many reps?”
- “How much weight?”
- “How long should you rest?”
- “More options”
- “Save workout”
- “Start workout”
- “Just this workout”
- “Update saved workout”
- “Save as a new workout”

Terminology rules:
- Prefer **weight** in beginner-facing copy; reveal **load** or **load basis** only in advanced programming.
- Use **reps** in the interface; define it as “how many times you do the movement” when needed.
- Use **rest** or **recovery** according to context; do not use them interchangeably when the prescription distinguishes them.
- Use **time** and **distance** with visible units.
- Use **effort** before exposing RPE/RIR; explain those scales if selected.
- Distinguish a **workout** (one session), a **saved workout** (reusable template), and a **training plan** (multiple scheduled workouts).
- Use **exercise** for a movement users add; use **activity** where running, mobility or conditioning is more natural.
- Avoid unexplained abbreviations, unexplained acronyms, placeholder lorem ipsum, and vague buttons such as “Continue” when a more specific action fits.

Errors and empty states must say what happened and what the user can do next. Examples:
- “Add at least one exercise to save this workout.”
- “Choose a unit so BFit can record this distance correctly.”
- “This activity can be saved, but workout tracking for it isn't available yet.”
- “Your changes are saved on this device.”
Do not claim cloud sync, backup, or cross-device access in the guest-only launch.

## Accessibility and mobile requirements

- Design mobile-first for one-handed use where practical.
- Entire choice cards are tappable and expose clear accessible names.
- Support screen readers, visible focus, adequate contrast, dynamic text and reduced motion.
- Do not communicate modality or validation state by color alone.
- Provide non-drag alternatives for ordering.
- Keep units visible beside numeric fields and preserve entered values when switching advanced options.
- Validate fields inline without discarding the rest of the draft.

## Architecture constraints

- Manual creation uses the manual-workout adapter and the same versioned native program definition, active instance and session-history model as import.
- A workout template is distinct from an active instance and completed session history.
- Each movement stores a typed modality and provenance; repetitions are not the universal unit.
- The existing Personal local authority, schema validation, archive/export, Progress projection and runner must be extended together.
- Do not use the diagnostic common-transaction fixture as production storage, widen its allowlist as a shortcut, or create another IndexedDB/localStorage workout history.
- Preserve existing guide, nutrition and safety records; migration and rollback must be tested.
- Do not imply that running, sprint, jump/throw, interval, timed-hold or other modality can be executed until its handler is implemented and qualified.

## Acceptance criteria

1. A first-time user can create and save a basic strength workout without encountering advanced fields.
2. Selecting each modality changes the visible fields appropriately; irrelevant fields are absent.
3. A mixed workout can contain different modalities without flattening them into repetitions.
4. A custom exercise can be created, searched, reused and edited.
5. Sets, movement order, supersets/circuits and notes survive save/reload.
6. Incomplete drafts can be resumed; invalid critical prescriptions cannot be activated.
7. Previous performance is visible with correct date and units and does not overwrite planned values.
8. Session edits do not silently mutate the reusable template.
9. Completed actuals are distinct from the planned prescription and appear in the same Personal Progress history.
10. Offline create/edit/execute/reopen behavior is qualified on desktop browsers and physical iOS/Android devices.
11. Existing guest records, nutrition, safety, guide histories and exports remain intact.
12. Unsupported modalities remain visible and safely non-executable.
13. Screen-reader, keyboard, touch-target, dynamic-text and reduced-motion checks pass.
14. Copy review confirms consistent use of workout/session/template/plan, reps, weight, rest/recovery, time and distance.

## Launch sequencing

This feature is part of the **Personal workout experience**, not a prerequisite to claiming the importer is production-ready.

1. Complete importer source/review qualification, including the Monday owner workbook stress test when supplied.
2. Resolve the production Personal authority blocker: versioned program, instance and history records; migration; Progress projection; shared runner; backup/export/recovery/deletion.
3. Prove imported workout save/reload/offline and execution through the shared Personal system.
4. Implement the guided one-workout creator on that same system. Start with strength as the first complete execution modality; preserve other types in the schema and enable each only after its handler passes.
5. Add empty-workout start, reusable templates and explicit “just this workout / update saved workout / save as new” behavior.
6. Qualify all acceptance criteria, physical-device behavior, existing-record preservation, and the exact sealed release package.
7. Add multi-workout Training Plan creation only after the single-workout workflow is reliable.
8. Keep Coach/Team authoring, accounts and cloud sync outside the guest-only launch unless separately approved and qualified.

**Release status:** approved as product direction and launch-plan scope only. No implementation, production admission, merge or deployment is implied by this document.