# Exercise Library purpose and progression-language triage

**Source:** `main` branch `exercise-library/catalog.json`, blob SHA `2b6df7c3914a1f2ff52535f9c311a8a92d554915` (264 entries)  
**Prepared:** 2026-12-21  
**Scope:** editorial review prompts only; no catalog or runtime changes.

## Why this pass exists

The required fields are populated, but presence alone does not establish that a beginner can distinguish the purpose of one movement from another or understand a useful next step. This pass identifies exact repeated purpose and progression strings. Repetition is a review signal, not an automatic defect: a shared description can be appropriate for closely related movements.

## Purpose text requiring a specificity check

### 28 entries — “Build strength and movement control.”

- BFIT-00130 Supported Split Squat
- BFIT-00131 Dumbbell Glute Bridge
- BFIT-00132 Lying Leg Curl
- BFIT-00133 Low-Incline Dumbbell Press
- BFIT-00134 Chest-Supported Dumbbell Row
- BFIT-00135 Seated Cable Row
- BFIT-00136 Neutral-Grip Lat Pulldown
- BFIT-00137 Chest-Supported Reverse Fly
- BFIT-00138 Seated Bent-Knee Calf Raise
- BFIT-00145 Low Alternating Step-Up
- BFIT-00147 Elevated Plank Shoulder Taps
- BFIT-00148 Farmer March
- BFIT-00150 Sit-to-Stand
- BFIT-00151 Supported Single-Leg Romanian Deadlift
- BFIT-00152 Wall Push-Up
- BFIT-00153 Anchored Band Row
- BFIT-00154 Anchored Band Pulldown
- BFIT-00155 Heel Walkout
- BFIT-00156 Anchored Band Leg Curl
- BFIT-00157 Supported Bent-Knee Standing Calf Raise
- BFIT-00158 Band Pull-Apart
- BFIT-00159 Prone T Raise
- BFIT-00160 Bent-Knee Side Plank
- BFIT-00162 Dumbbell Lateral Raise
- BFIT-00163 Band Triceps Pressdown
- BFIT-00167 Quadruped Shoulder Tap
- BFIT-00172 Suitcase March
- BFIT-00175 Standing Supported Hamstring Curl

**Review prompt:** name the primary muscle group, movement pattern, or control demand that makes each purpose useful. Avoid simply swapping in muscle names where the exercise's actual role is coordination, stability, or endurance.

### 12 staged entries — “Practice the strength movement assigned by your guide.”

- BFIT-00251 Hip-thrust machine
- BFIT-00252 Supported bodyweight reverse lunge
- BFIT-00253 Side-lying straight-leg hip abduction
- BFIT-00254 Cable pull-through
- BFIT-00255 Cable hip extension
- BFIT-00256 Hands-and-knees bent-knee hip extension
- BFIT-00257 Feet-elevated push-up
- BFIT-00258 Backpack-loaded split squat
- BFIT-00259 Offset-stance glute bridge
- BFIT-00260 Supported one-arm backpack row
- BFIT-00261 Chest-supported row machine
- BFIT-00266 Staggered-foot straight-leg side plank

**Review prompt:** replace guide-dependent placeholder copy with a plain-language description of what the exercise trains. A guide can supply dose and readiness, but should not be the only explanation of the movement's purpose.

### Other repeated purpose groups

| Count | Shared purpose | IDs |
|---:|---|---|
| 9 | Strengthen the upper back and pulling muscles. | 00022, 00023, 00027, 00045, 00096, 00098, 00104, 00119, 00120 |
| 8 | Strengthen the legs through a squat pattern. | 00021, 00077, 00084, 00089, 00111, 00112, 00114, 00117 |
| 7 | Build single-leg strength, balance, and hip control. | 00044, 00073, 00074, 00108, 00109, 00116, 00125 |
| 7 | Practice comfortable controlled movement. | 00245–00250, 00262 |
| 6 | Train the trunk to resist unwanted movement and transfer force. | 00024, 00063, 00079, 00086, 00087, 00118 |
| 6 | Build active control through a usable range of motion. | 00038, 00040, 00054, 00057, 00068, 00113 |
| 5 | Strengthen the chest, shoulders, and triceps through a forward pressing pattern. | 00025, 00026, 00037, 00092, 00093 |
| 5 | Strengthen the hips, hamstrings, and back through a hip-hinge pattern. | 00028, 00047, 00048, 00099, 00100 |
| 5 | Build work capacity and the ability to repeat effort. | 00032, 00053, 00069, 00105, 00115 |
| 5 | Improve usable hip motion and control. | 00049, 00066, 00067, 00085, 00124 |
| 5 | Practice comfortable movement and control. | 00139, 00140, 00168, 00171, 00173 |
| 5 | Follow your guide’s activity and effort instructions. | 00142, 00143, 00144, 00146, 00166 |

The IDs in this table omit the `BFIT-` prefix for compactness. Groups are review clusters, not a direction to rewrite every member.

## Progression language requiring an exercise-specific check

### 38 entries — “Progress only when the current version is controlled; follow your plan rather than adding work automatically.”

BFIT-00130, 00133–00136, 00138, 00140–00147, 00149, 00151–00162, 00164–00165, 00167–00175.

**Review prompt:** decide whether the exercise has a meaningful progression that can be stated safely and concretely. If the movement is a mobility drill, reset, or coordination pattern, a generic “make it harder” instruction may be less useful than explaining how to increase control, range, or duration, or when not to progress it.

### 22 staged entries — “Follow your guide's progression; do not add difficulty automatically.”

BFIT-00245 through BFIT-00266.

This is draft-level guide dependency, not final progression guidance. Each staged entry needs an exercise-appropriate progression or an explicit statement that it is not intended to be progressed independently. Coordinate the decision with the staged-variation triage and the guide that references the entry.

### 17 running entries — shared recovery-based progression sentence

BFIT-00176 through BFIT-00192 use: “When you can complete the workouts consistently and recover well, change one thing at a time. Keep the workout focused on its original goal.”

**Review prompt:** this is a sensible general principle, but the relevant variable differs between easy running, long runs, tempo, strides, hill sprints, and speed endurance. Final wording should match the session type and its guide prescription; do not invent universal mileage, pace, or recovery rules.

### 8 mixed entries — similar generic easier/harder text

BFIT-00131, 00132, 00137, 00139, 00148, 00150, 00163, 00166 use broadly interchangeable resistance/assistance/range wording in `easier` and one-variable progression wording in `harder`.

**Review prompt:** confirm that the stated regression and progression are actually available for each exercise. “Less resistance,” “more assistance,” and “shorter range” are not interchangeable for every movement.

## Review boundaries

- Exact strings and counts are derived from the identified catalog snapshot.
- The flags identify repetition and specificity questions; they do not prove an entry is wrong, unsafe, or unpublishable.
- Preserve IDs and guide references during any later content revision.
- Review exercise purpose and progression in the context of the actual movement, intended audience, equipment, and guide prescription.
- Do not infer qualified review, beginner comprehension testing, or owner approval from this triage.
- Optional query/source links remain non-blocking.
- This document changes no catalog entry, guide, feed, cache, or runtime behavior.
