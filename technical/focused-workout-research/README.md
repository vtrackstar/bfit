# Focused workout execution — source audit and first implementation
2026-12-13 · post-launch isolated research · baseline efc95863e7b42e6ce8d95649d88b04745f32b262

Owner wants the transition after initial setup, not a reduction of educational material. Canonical main state explicitly freezes redesign until initial launch. No consumer release change, hosted access, new workout authority, real records, spending, or deployment. The existing coach research branch remains separate. Its initial connected contract regression 49177969319 passed; it does not authorize merging.

## Audit of actual native workout source
| Family | Existing transition / friction | First focused adapter priority |
|---|---|---|
| First Push-Up | Starting check leads to workout card, long native form/table, rest timer, lowering and post-session checks on same page | One prescribed set at a time, existing input and timer, then explicit native review/save; preserve assessment credit and safety |
| First Pull-Up | Starting reps may count as first set; two-set form, optional lowering, several post-session questions | Resume at appropriate remaining work, preserve credited starting check, assisted setup and optional lowering |
| First Pistol Squat | Separate route anchors and adaptive screen renderer | Native active route, progress, no inferred attempt or pain clearance |
| First 5K | Workout preview, steps, timer, buttons, recovery form already separate; verbose timer instructions | Make active timer/phase the visual focus, retain interruptions and required recovery |
| Build Your Glutes | Exercise cards, week/day selection and native logging | Focus current exercise/set, existing substitutions and load/rep fields |
| First Mobility Routine | Setup and workout anchor on long page, multiple exercise/side cards and history | Current movement and side, hold/count, optional instructions; preserve symptom checks |
| Build Conditioning | Setup saves plan, workout panel; interval/timer-specific controls | Clear start/resume and native work/rest phases, no new timer |
| Weekend Warrior | Expandable session cards, circuit timer and entry state | Enter selected session; current station/activity and native interval timer |
| Keep Moving 50+ | Weekly plan and check-ins across separate pages, self-directed activities | Low-friction activity view using actual plan, no forced gym-style set sequence or false completion |
| Advanced multi-session | Existing qualified focused presentation experiment (WORKOUT-DISPLAY-DEFAULTS.md) | Reuse existing authorized modalities and draft safeguards; one current session, then current effort; no parallel authority |

## Design contract
Setup → today's plan → explicit start → current work / native recovery → required review → native save acknowledgement → progress. Required safety controls remain available at all times; no auto-completion, guessed targets, false zero, auto-started timer or credit inferred from navigation. Only existing native data, safety, timer, offline and receipt authorities may change records. Preserve native full-workout view, optional educational detail and explicit modifications. If an adapter cannot represent the actual state or it changes, fall back to native view. Do not hide unfamiliar required metrics or discard unsaved entries. Existing app uses BFit tokens from assets/bfit-design.css; align later after actual integrated review.

First narrow implementation: presentation-only shared focus controller, native push-up set adapter, explicit start and previous/next/full-workout review, native controls untouched, no extra storage. Existing substitution, lowering and safety UI remains visible (not yet complete visual redesign). Browser test uses actual pinned **public native guide source**, locally, with a fictional fresh check and explicit original native save. This is not the sealed connected app transaction runtime. A subsequent isolated test must reuse exact assembled connected candidate bytes and verify actual authority/replay, then expand other families. Never attach to live release until exact qualification and owner approval.

## Acceptance before integration
Measure first setup and returning user, steps/taps to first exercise, visible words and controls on the same actual rendered state, time and errors (no guessed improvements), 320/390/768/1280, keyboard and zoom, screen reader, safe stop, draft/reload, timer interruption, offline/reconnect, separate sessions, no records changed by viewing or navigation; successful native save exactly once. Compare baseline and focused paths with identical inputs. User/device qualification after stable consumer release, then coach presentation reuse.

## Dec 13 — expanded native strength rehearsal
Initial CI 49181790711 failed because the native push-up guide transforms the pain select into visible radio options. Correct the test to exercise actual radio controls and hide only non-safety review fieldsets and the original save action during active set navigation; capture premature form submit without changing original save or safety callbacks. Add pull-up adapter that advances to the remaining set only when native credit text or explicit readonly recovery field proves the first set is not due; exact targets parsed from native metric, no inferred targets. Browser checks extend to actual fresh assisted pull-up setup, credit retention, remaining set, review and single native save. Pending qualification; still separate from connected release.

## Dec 13 — timed workout presentation slice
Add native 5K timed presentation adapter. On successful actual native Start/resume, put existing timer and controls ahead of the original preview and steps, moved into an expandable disclosure. Do not create, restart, synthesize or pause a clock; safety and screen warnings stay in the native view. Returning to overview or navigating to the native finish/logging panel restores original order. Actual pinned public guide browser path checks fresh setup, plan, native start, disclosure, elapsed checkpoint, pause, overview, resume and finish handoff with no automatic history credit. Pending qualification. No implementation in deployed app, no claim other timed guides are adapted.
