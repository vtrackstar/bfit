# Exercise Library second-pass content revisions · 2026-12-21

## Scope

A focused second pass reviewed catalog copy beyond the 22 staged variations. It did not treat a short field as automatically defective: concise progression cues are acceptable when they name one clear, observable change. Revisions below target text that was either not actually safety guidance or too vague to tell a beginner what to change while preserving control.

## Safety wording revised

- **BFIT-00005 Pallof Press:** replaced a generic anchor reminder with manufacturer-approved anchor/attachment selection, pre-use damage check, recoil-path awareness and stable footing.
- **BFIT-00006 Suitcase Carry:** replaced a description of the in-place variation with load selection, clear walking path, slow turns and a clear stop/set-down point before grip or posture fails.
- **BFIT-00011 Biceps Curl:** replaced an editorial note about implement variations with guidance on manageable loads, avoiding swing/lean, clear foot space and setting weights down before changing grip or position.

## Progression wording revised

- **BFIT-00016 Ankle Circles and Rocks:** makes range increase conditional on heel contact and comfortable motion.
- **BFIT-00024 Bear Crawl:** describes small distance increments and a visible trunk-control limit.
- **BFIT-00032 Burpees:** sequences progression one component at a time rather than adding push-up and jump simultaneously.
- **BFIT-00053 Fast Feet:** uses short cadence bursts and quiet contacts as the control check.
- **BFIT-00070 Seated Knee CAR:** ties range increase to keeping the thigh still and motion comfortable.
- **BFIT-00079 Mountain Climbers:** ties cadence increase to shoulder support and hip control.
- **BFIT-00090 Punches to Squat Combo:** makes the hop conditional on controlled movement and quiet landings.
- **BFIT-00125 Walking Lunge:** adds load only after balanced steps, turns and returns, holding step length and reps constant.
- **BFIT-00203 A-March:** defines the coordination criteria before progressing to A-Skip BFIT-00014.

## Integrity

- The public JSON catalog and embedded offline catalog were regenerated from the same object and kept synchronized.
- The catalog revision timestamp was set to `2026-12-21T20:42:00.000Z`, not a future timestamp.
- `scripts/audit-exercise-library.mjs` now asserts the targeted safety and progression guidance.
- No IDs, aliases, taxonomy, readiness levels, or exercise status decisions were changed.
- These are editorial content improvements, not physical testing, qualified safety signoff or final public approval.

## Validation boundary

The prior PR head passed the full Exercise Library engine and browser suites and all other CI jobs. This second-pass commit changes the catalog, offline snapshot and audit assertions; its own exact-head CI run must complete before it is considered validated.
