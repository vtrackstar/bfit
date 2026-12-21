# Exercise Library shared-alias and search-ambiguity review

**Source:** `main` branch `exercise-library/catalog.json`, blob SHA `2b6df7c3914a1f2ff52535f9c311a8a92d554915` (264 entries)  
**Runtime inspected:** `exercise-library/app.js`, blob SHA `a7af4df4bfab002f338bedb16273ed7e59329b05`  
**Prepared:** 2026-12-21  
**Scope:** search discoverability review only; no catalog or runtime changes.

## Current search behavior

The library's search index includes each entry's canonical name, aliases, domain, family, equipment, purpose, steps, and cues. It lowercases the combined text and returns every matching entry. It does not resolve an alias to one canonical exercise or silently replace one exercise with another.

A shared alias therefore intentionally or unintentionally brings multiple exercise cards into the results. The user can see the distinct canonical names and compare the actual variations. This is preferable to silent substitution, but overly broad aliases can still make search results less clear.

## Shared aliases found

A normalized comparison of all aliases found 28 alias terms used by multiple entries. There were no cross-entry collisions where an alias exactly matched another entry's canonical name after normalization.

| Shared alias | Matching exercises |
|---|---|
| Calf Raise (Machine / Standing) | BFIT-00003 Standing Calf Raise; BFIT-00035 Standing Calf Raise Machine |
| Farmers Walk | BFIT-00006 Suitcase Carry; BFIT-00052 Farmer Carry |
| Assisted Pull-Up / Dip Machine | BFIT-00019 Machine-Assisted Pull-Up; BFIT-00020 Machine-Assisted Dip |
| Barbell or Dumbbell Row | BFIT-00022 Barbell Bent-Over Row; BFIT-00023 Dumbbell Bent-Over Row |
| Bench Press (Barbell / Dumbbell) | BFIT-00025 Barbell Bench Press; BFIT-00026 Dumbbell Bench Press |
| Reverse fly | BFIT-00027 Dumbbell Reverse Fly; BFIT-00137 Chest-Supported Reverse Fly |
| Sit-to-stand / squat to a seat | BFIT-00029 Bodyweight Squat; BFIT-00150 Sit-to-Stand |
| Standing cable or band rotation | BFIT-00033 Cable Rotation; BFIT-00139 Band Rotation |
| Cable or band triceps pressdown | BFIT-00034 Cable Triceps Pressdown; BFIT-00163 Band Triceps Pressdown |
| Overhead Press | BFIT-00046 Dumbbell Overhead Press; BFIT-00083 Barbell Overhead Press |
| Deadlift (Conventional / Trap Bar) | BFIT-00047 Conventional Barbell Deadlift; BFIT-00048 Trap-Bar Deadlift |
| Farmer carry or march | BFIT-00052 Farmer Carry; BFIT-00148 Farmer March |
| Glute bridge — bodyweight or loaded | BFIT-00058 Glute Bridge; BFIT-00131 Dumbbell Glute Bridge |
| Hamstring Slider / Nordic Curl | BFIT-00060 Sliding Leg Curl; BFIT-00061 Nordic Hamstring Curl |
| Hip Abduction/Adduction Machine | BFIT-00064 Hip Abduction Machine; BFIT-00065 Hip Adduction Machine |
| Hip CAR | BFIT-00066 Standing Hip CAR; BFIT-00067 Quadruped Hip CAR |
| Lateral Lunge (Supported / Dumbbell) | BFIT-00073 Supported Lateral Lunge; BFIT-00074 Dumbbell Lateral Lunge |
| Neck Mobility (Circles, Chin Tucks, Rolls) | BFIT-00080 Gentle Neck Rotation; BFIT-00081 Chin Tuck; BFIT-00082 Gentle Neck Half-Circle |
| Push-Up (Standard / Wide) | BFIT-00092 Push-Up; BFIT-00093 Wide-Grip Push-Up |
| Romanian Deadlift | BFIT-00099 Dumbbell Romanian Deadlift; BFIT-00100 Barbell Romanian Deadlift |
| Leg curl: seated or lying machine | BFIT-00103 Seated Leg Curl; BFIT-00132 Lying Leg Curl |
| Table/Towel Row | BFIT-00119 Inverted Table Row; BFIT-00120 Anchored Towel Row |
| Easy runs & run–walk | BFIT-00166 Run–Walk Intervals; BFIT-00176 Easy Run |
| Tempo, threshold & cruise intervals | BFIT-00180 Tempo Run; BFIT-00181 Cruise Intervals |
| Intervals, repetitions & ladders | BFIT-00184 Running Intervals; BFIT-00185 Running Ladder |
| Strides & accelerations | BFIT-00186 Strides; BFIT-00187 Running Acceleration |
| Hill repeats & short hill sprints | BFIT-00188 Hill Repeats; BFIT-00189 Short Hill Sprint |
| Ins and outs & broken distances | BFIT-00190 Ins and Outs; BFIT-00191 Broken-Distance Repetitions |

## Editorial review priorities

### Higher-priority precision checks

1. **“Farmers Walk” — BFIT-00006 and BFIT-00052.** A suitcase carry is typically a one-sided carry, while a farmer carry generally uses a load on each side. The shared alias may blur a meaningful distinction. Consider keeping “Farmers Walk” on the farmer carry and using “single-arm carry” or “one-sided carry” for the suitcase carry, if that better matches the intended exercise.
2. **“Hamstring Slider / Nordic Curl” — BFIT-00060 and BFIT-00061.** These are distinct exercise setups and loading patterns. A combined alias may be useful for broad discovery but should not imply they are interchangeable. Consider narrower aliases.
3. **“Sit-to-stand / squat to a seat” — BFIT-00029 and BFIT-00150.** A bodyweight squat and a sit-to-stand overlap, but the target, depth, and use of a seat differ. Check whether the shared phrase helps discovery without implying identical execution.
4. **“Hip Abduction/Adduction Machine” — BFIT-00064 and BFIT-00065.** The combined alias returns opposite machine actions. Search results show the canonical names, but separate aliases may be clearer.
5. **“Assisted Pull-Up / Dip Machine” — BFIT-00019 and BFIT-00020.** These are different machine movements; the shared alias should be treated as an equipment-discovery term only, not a claim that the movements are equivalent.

### Likely useful variation aliases

Shared aliases for barbell/dumbbell rows, bench presses, overhead presses, reverse flies, cable/band pressdowns, glute bridges, and supported/loaded lateral lunges may be useful because they lead to clearly named variations. Retain them if the resulting cards make the distinction obvious.

Running aliases group related session types. Keep the canonical names visible and ensure each exercise's own session purpose, execution, and units remain distinct.

## Additional structural findings

- 264 canonical exercise names are unique after case-insensitive normalization.
- No alias within an individual entry is duplicated after normalization.
- No alias collides with a different entry's canonical name after normalization.
- The 28 shared alias terms are cross-entry search groups, not duplicate exercise IDs.
- The current app returns all matching entries; it does not choose one alias target automatically.

## Boundaries and recommended handling

- Review shared aliases for precision; do not delete all shared aliases as a blanket cleanup.
- Preserve IDs, canonical names, and deep links when editing aliases.
- Test the actual search phrases after any changes and confirm the expected variations appear.
- Do not imply that a shared alias means two movements are technically interchangeable.
- This review is deterministic search-text analysis plus editorial prompts, not qualified exercise-content or safety approval.
- No catalog, guide, feed, cache, or runtime behavior changed.
