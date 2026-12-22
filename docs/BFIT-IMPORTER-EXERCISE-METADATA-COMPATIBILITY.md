# BFIT Importer: Exercise Metadata Compatibility

Status: design constraint for the current importer work. This is not a request to build the exercise-library filtering UI as part of importer qualification.

## Decision

The importer must remain compatible with a future BFIT exercise library that combines broad muscle-group browsing with exercise-type/category browsing. Do not delay importer completion to build that browsing experience.

## Data boundaries

Keep these concepts separate in the canonical exercise/program model:

1. **Exercise identity** — the canonical BFIT exercise identifier when a confident match exists.
2. **Original source name** — the exact exercise label from the imported file, retained even when a canonical match is selected.
3. **Muscle-group metadata** — optional, structured metadata for later browsing (broad groups first; more specific muscles only where useful).
4. **Exercise-type metadata** — optional, structured classification such as strength, Olympic lifting, sprinting, agility, plyometrics, conditioning, mobility, or recovery.
5. **Prescription and program structure** — sets, reps, load, distance, duration, tempo, rest, notes, order, grouping/superset relationships, training day, week, and session context remain independent of taxonomy.

Do not encode muscle groups or exercise types into exercise names, IDs, or importer-specific parsing rules. Metadata must be additive and versionable.

## Matching and preservation rules

- Never infer that two exercises are interchangeable merely because they share a muscle group or exercise type.
- Never silently replace an uncertain or unmatched exercise with a library exercise.
- Preserve the original source name and prescription when a match is unresolved.
- Support an explicit user-approved canonical match, a custom exercise, or leaving the source exercise unmatched.
- Missing taxonomy must not block importing, reviewing, saving, reopening, or executing a program.
- If metadata is later added or changed, previously imported programs must remain readable and retain their original source labels and prescriptions.

## Future library filtering (separate scope)

The future library experience may combine filters for:
- broad muscle groups (with selective subdivisions for major groups),
- exercise/training types,
- equipment and other useful attributes.

Movement/training categories such as Olympic lifting, sprinting, plyometrics, and conditioning are exercise types, not muscle groups. The UI can present them together as filters, but the data model should keep the dimensions distinct.

## Importer qualification implications

Importer tests should verify that:
- a source exercise label survives parse -> review -> save -> reload;
- canonical matching does not alter the source prescription or program structure;
- unmatched/custom exercises survive save and reload;
- absent muscle-group or exercise-type metadata does not cause rejection or data loss;
- future metadata can be attached without changing the identity or source label;
- table output is generated from the saved BFIT record and shows the actual imported exercise names and prescriptions.

Do not claim original-file qualification until the exact original file has been uploaded through the browser importer, reviewed, saved, reopened, and compared with its source structure.

## Scope guard

Current work remains focused on importer correctness, real-source qualification, save/reopen integrity, and readable saved-record output. Exercise-library taxonomy and filtering UI are a separate follow-up project.
