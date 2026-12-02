# Exercise reference review

Baseline 576b108329ea758ccf995403482f9246104c6ed5; inspected canonical catalog.json (231 entries). IDs below verified in JSON; actual video playback and public anchor navigation not verified. Library README states written-reviewed records, demonstration approvals pending. No new catalog IDs invented.

| Existing ID | Name | Use |
|---|---|---|
| BFIT-00029 | Bodyweight Squat | Candidate core, verify exact setup |
| BFIT-00044 | Dumbbell Reverse Lunge | Optional reference, not automatic assignment |
| BFIT-00049 | Deep Squat Rock | Optional reference, not automatic assignment |
| BFIT-00108 | Single-Leg Romanian Deadlift | Optional reference, not automatic assignment |
| BFIT-00109 | Split Squat | Candidate core, verify exact setup |
| BFIT-00116 | Step-Up | Candidate core, verify exact setup |
| BFIT-00125 | Walking Lunge | Optional reference, not automatic assignment |
| BFIT-00126 | Knee-to-Wall Ankle Rock | Candidate core, verify exact setup |
| BFIT-00130 | Supported Split Squat | Candidate core, verify exact setup |
| BFIT-00150 | Sit-to-Stand | Candidate core, verify exact setup |
| BFIT-00151 | Supported Single-Leg Romanian Deadlift | Optional reference, not automatic assignment |
| BFIT-00171 | Supported Calf Stretch | Optional reference, not automatic assignment |
| BFIT-00231 | Seated Knee Lift | Candidate core, verify exact setup |

## Missing or not exact in current catalog (blocker)
- Supported partial single-leg squat; high/low single-leg box squat; full-depth assisted pistol; controlled pistol lowering with assisted return; supported bottom position and assisted stand-up; independent full-depth pistol.
- Deep/deficit split squat, Bulgarian split squat, step-down, skater squat, bodyweight reverse/forward lunge (weighted reverse/walking variants exist but are not exact matches).
- Supported straight-leg lift, seated floor straight-leg lift, supported deep squat hold, heel-elevated/counterbalanced pistol, modified free-leg setup. Deep Squat Rock is not a substitute for a stationary supported hold.

Add written-reviewed records and exact setup/demonstration mapping before assigning missing core exercises in public UI. Optional variants may remain excluded from first release. Preserve stable IDs, synchronize JSON and embedded catalog, and run the exercise-library regression. Do not use related movements' IDs as aliases for different exercises or mark videos verified merely because URL exists. No catalog or live page edits in this planning PR.
