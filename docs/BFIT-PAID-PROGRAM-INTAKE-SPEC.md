# BFit paid four-week program intake and coach handoff — draft v0.2 — HO-007 reconciliation

This specification covers initial manual programming of Build Your Mobility and Build Your Conditioning. The customer buys a four-week plan, not ongoing coaching. $29 was the initial price hypothesis; superseded by HO-026: $39.99/4 weeks for all four launch candidates. This is not a live form, validated rule engine, checkout, or promise of unlimited revisions. Use the free-to-paid programming standard and universal safety standards. No customer records in this public repository.

## Shared customer questionnaire
Show questions in the order below, with conditional follow-ups. Customer-facing copy uses familiar terms; internal field IDs stay stable. Collect only answers needed for the selected service. Offer "not sure" rather than forcing guesses. A distinct private contact/order record holds contact details; the programming record uses a pseudonymous case ID. Adult-only initial pilot is recommended until age-specific suitability, parental consent, communication and safeguarding are implemented. Safety screening and suitability review precede acceptance/payment. No diagnostic or medical-clearance claims.

| Field ID | Customer-facing question / format | Coach use |
|---|---|---|
| product | What would you like help improving? Mobility / Conditioning | Route |
| goal_text | What would you like to be able to do more comfortably or effectively? Short text | Define objective |
| priority | If we could focus on one thing in these four weeks, what would it be? | Prioritize; avoid overloading |
| experience | How often have you exercised in the last four weeks? None / occasional / regularly / competitive training / unsure; describe if relevant | Starting workload |
| existing_training | What workouts, sports, classes or physically demanding activities do you already do? For each: activity, days, approximate duration and effort; none/unsure | Integrate, account for overlaps |
| calendar | Which days can you train, and how much time do you have on each? Include hard practices, games, work constraints and variable weeks | Schedule, recovery spacing |
| equipment | Where will you train? What equipment, space and stable support can you use? | Feasible variations |
| preferences | Activities or movements you enjoy or prefer to avoid? | Adherence; distinguish preference from restriction |
| recent_recovery | How has your usual training felt recently? Typical / unusually tired or sore / unsure; optional context | Adjust or seek clarification |
| phase | If training for a sport/event, when is it and what part of the season are you in? | Phase priorities; optional |
| safety | Are you experiencing pain, concerning symptoms or uncertainty about exercise suitability, or have restrictions needing professional advice? No / yes / unsure | Pause and refer when appropriate; no symptom details required in general intake |
| age_eligibility | Are you 18 or older? Yes/no | Adult pilot eligibility; do not collect DOB unnecessarily |

Safety response yes/unsure routes to a private suitability review, with clear instructions to stop affected exercise and obtain appropriate healthcare advice; urgent symptoms route to emergency help without waiting for coach. Avoid recording diagnoses or medical documentation in this general questionnaire. Coach does not override professional restrictions. For actual intake, show privacy notice, service scope, availability and consent before collecting information. Provide safe, minimal contact route for clarification and no payment until suitability confirmed.

## Mobility follow-ups
| Field ID | Question / format | Coach use |
|---|---|---|
| mobility_goal | Whole-body practice / reach overhead / hip movement / squat or sit-to-stand / ankles / turning / other | Choose task priorities; optional side |
| mobility_task | What movement or activity matters to you? Where do you notice a limitation? | Task relevance; not diagnosis |
| mobility_side | Both / left / right / not applicable / unsure | Avoid assuming symmetry |
| mobility_ability | In your familiar comfortable range, can you move into the position, hold it, and move out under control? With support / without / unsure / not attempted, per applicable task | Select suitable practice; no forced end-range test |
| mobility_priority | Want to reach farther, control an available range, get stronger there, or maintain? Multiple allowed, rank one | Develop/maintain/practice classification |
| mobility_current | Which relevant exercises or mobility routines already form part of your week? Include approximate sets/time and how challenging | Count existing relevant work |
| mobility_baseline | Optional repeatable observation using a familiar, comfortable movement: variation, support, controlled range or hold, side, conditions; skip if unsuitable | Compare like-for-like; no max forced range or clinical assessment |
| mobility_setup | Stable chair/wall, floor access, resistance bands or weights if familiar; preferences and time | Equipment feasibility |

Coach determines exercise selection, relevant weekly doses, intensity and progression, including strength/control versus range practice. No diagnosis of restrictions, no arbitrary weekly set targets, no automatic progression from a single feedback item. End block: compare the same task/conditions where appropriate, adherence, comfort and recovery, not guaranteed flexibility change.

## Conditioning follow-ups
| Field ID | Question / format | Coach use |
|---|---|---|
| cond_goal | Keep going longer / recover between efforts / sustain a challenging pace / support sport or lifting / maintain | Prioritize conditioning quality; clarify meaning |
| cond_mode | Familiar available activities (walk, bike, row, run, elliptical, stairs, familiar circuit, other) | Select safe and accessible modality; manual review unsupported activities |
| cond_baseline | In a recent normal session, how long could you sustain this activity comfortably? Approx minutes/unknown; mode/setup, effort, optional distance or pace | Starting dose; no maximal test required |
| cond_week | Current conditioning sessions: modality, day, total/work minutes, approximate effort, interval work/rest if known | Workload and recovery |
| cond_hard | Which days already include hard efforts? Are you accustomed to more demanding exercise without restrictions? Yes/no/unsure | Decide whether challenging sessions are appropriate; not clearance |
| cond_event | If relevant, sport/event, frequency, typical bout duration or recovery needs | Specificity |
| cond_measure | What can you reliably record? Time, pace/distance, machine output, perceived effort, completion, recovery; optional HR if already available | Comparable progress measures; no required wearable |

Coach determines weekly aerobic exposure and challenging-session distribution with time, mode, current tolerance, concurrent training and recovery. Use suitable intensity descriptions, work/rest and progression; unsupported swimming or maximal-intensity requests require separate suitability and competence review, not a forced automated route. Compare like-for-like output/effort and recovery at block end.

## Coach workflow and data contract
The customer programming Lab uses Intake → Programs → Sessions → Workouts → Decisions → Reviews; the personal training workbook is separate. Preserve the separate optional Block / pairing field. The mapping below was reconciled against the actual Lab headers and HO-007 v0.1; no live form or automatic synchronization is implied.

| Entity | Required fields |
|---|---|
| Case | case_id, questionnaire_version, product, population, objective, priorities, intake_snapshot_id, suitability status, dated constraints, coach approval |
| Session plan | program_id, revision, case_id, week, session_id, scheduled day, quality priority, intended duration, exercise_id/name, exercise_order, optional pairing code, sets, reps OR time/distance, intensity/effort, rest, alternatives, progression criteria |
| Actual session / set log | session_id, exercise_id, set, actual reps/time/distance/load, effort, completion, recovery, symptom/stop status, timestamp; unknown separate from zero |
| Decision | decision_id, case_id, linked plan revision/session, meaningful changed choice, rationale, relevant answers/feedback, evidence when relevant, alternatives, uncertainty, coach approval |
| Benchmark | case_id, task, method/setup, unit, value or qualitative observation, date, comparability notes |
| Fulfillment | order reference separate from training record, time spent reviewing intake, planning, checking, delivery, clarification/rework; support and status |
| Review | completed vs planned exposure, comparable benchmarks, unresolved constraints, recommend maintain/repeat/progress/reduce/pause, no automatic new sale |

Record intended work before actual work; revisions must not silently overwrite the original prescription. Capture meaningful rationale rather than explanation for every exercise. Personal examples remain separate from client cases; client permission and retention/processing terms required before secondary use. Build a candidate rule only from sufficiently diverse, reviewed cases; compare against independent cases and observed outcomes, including exceptions. No numerical programming threshold is established by this specification.

## Manual pilot and delivery readiness
1. Owner reconciles exact workbook fields and confirms manual service boundaries, scope and target population.
2. Test fictional contrasting cases (beginner short sessions, experienced overlapping training, variable schedule, maintain goal, uncertain safety). Do not represent test cases as actual clients or imply any sample prescriptions are approved.
3. Coach manually writes and checks each plan: appropriate total weekly dose, available time, exercise fit, alternatives, clear instructions and progression, stop/refer rules. Record elapsed fulfillment time.
4. Test private questionnaire delivery, data access/retention, order/eligibility/payment, cancellation/refund, private delivery, and purchased access/repeatability. No customer intake in public repo. No payment links until verified.
5. Launch only after owner accepts pricing, delivery limits, turnaround and safeguarding. A $39.99 manual offer must not implicitly include ongoing coaching or unlimited changes.
6. Collect actual training feedback only if agreed and proportionate. The product must remain useful to customers who decline secondary research/data use. Review prices based on observed workload and demand.

## Acceptance checks
Each question has a defined programming or eligibility purpose. Missing optional answers remain unknown; contradictory or unsuitable responses are clarified by the coach, not guessed. Test each conditional branch and private delivery path. Independently verify free tools continue to work without purchasing, and maintain current four-week free practice, saved records and safety holds. No automated paid prescriptions in this release.


## HO-007 interface reconciliation (2026-12-04)
Preserve existing top-level PR field IDs; earlier blueprint IDs remain aliases for traceability, not new duplicate questions. Proposed structured subfields are serialization details pending R&D review; do not collapse distinct answers into an inferred value.

| Canonical field | Earlier blueprint reference | Form contract / Lab mapping |
|---|---|---|
| product | Product | mobility/conditioning → Product |
| age_eligibility | C01 | yes/no; missing = clarify; no = proposed adult pilot ineligible |
| safety | C02,C03 | distinct pain_or_uncertainty and restrictions responses (no/yes/unsure); urgent concern directs to emergency help; Safety disposition only in Lab; unresolved never accepted |
| goal_text | C04,C05,C11 | preserve primary wording, optional secondary, expected success separately → Primary goal (original answer), Secondary goal, Baseline / relevant ability; no guaranteed outcome |
| priority | C04,M01 | ranked primary goal, clarify conflict; Other anonymized answers |
| experience | C06,M02 | current exercise and mobility familiarity; Experience / current training |
| existing_training | C06,K06 | activity, days, approximate minutes/effort or explicit none/unknown → Other sport / training |
| calendar | C07,M04 | days and available minutes per day; variable weeks; Available days / schedule, Minutes per session |
| equipment | C08,C10 | setting, available equipment and practical limits → Equipment, Non-identifying constraints |
| preferences | C09,M04 | movement preferences and short/long/no preference; Preferences |
| recent_recovery | C06 detail | typical/unusually tired or sore/unsure; separate from safety; Other anonymized answers |
| phase | C06 conditional | sport/event phase/date if relevant; Other sport / training |
| mobility_goal | M01 | movement area; goal-specific follow-up |
| mobility_task | M01,C11 | meaningful task and success criterion; original goal and baseline |
| mobility_side | M03 | both/left/right/not applicable/unsure |
| mobility_ability | M03,M05 | per-task enter/hold/exit, supported/unsupported/unsure/not attempted; separate instability/control description; pain/uncertainty about symptoms routes to safety |
| mobility_priority | M01,M05 | range/control/strength/maintain; rank primary, distinguish practice from develop/maintain in coach design |
| mobility_current | M02,C06 | relevant existing exposures, sets/time/effort; Other sport / training |
| mobility_baseline | M03,C11 | optional comparable task/setup/side/unit/value; no forced test; unknown not zero |
| mobility_setup | C08 | stable support, floor access, familiar equipment; reuse equipment answers where possible |
| order_contact | O01 | restricted order system only; not Lab |
| terms_ack | O02 | versioned acknowledgement before payment; terms not finalized |
| optional_feedback | C12 | yes/no/decide later; optional service outcome collection |
| secondary_use_permission | O03 | distinct explicit opt-in; decline/missing excludes secondary learning, never blocks purchase |

Fit screening (product, age, two safety answers) precedes full intake and payment. If urgent, show emergency guidance immediately; if yes/unsure on safety or restrictions, pause and refer as appropriate, require coach review, no checkout. Underage adult pilot path cannot proceed; no claim youth service available. Missing/contradictory essential fields route to clarification; optional missing baseline or consent does not block service. Coach must assess suitability and value (including maintenance/no added work) before any payment invitation. No client-facing questionnaire sends data from a public GitHub page. Private deployment, privacy notice and consent tests pending.

Lab header mapping: Intake Case ID, Intake version, Questionnaire version, Product and original/normalized answers; Programs Program ID, Version, Case ID, Intake version, Weeks, Sessions/week, Primary objective, Weekly structure / priorities, Progression strategy, Safety / modifications, Status, Approved date; Sessions Program ID + Version + Week + Session ID, Day / order, Primary quality, Intent, Target minutes; Workouts same keys plus Order, Block / pairing, Exercise / activity, Variation / equipment, Sets / rounds, Dose min, Dose max, Dose unit, Side / total, Load / intensity target, Tempo / pace, Rest sec, Progression / regression / cues. Decisions and Reviews preserve rationale, alternatives, confidence, planned vs actual and comparable observations. Fields for actual per-set logs and elapsed fulfillment time are required for learning/operations but not yet present as confirmed Lab columns; use private separate records until coordinated schema revision. No silent overwrite or invented integration.

HO-007 MOB-01–16 remain provisional manual design references. No changed prescription threshold or automatic progression algorithm. Review proposed serialization and adult pilot/service terms with owner/R&D before launch.


## HO-014 reconciliation — draft v0.3 supplement (2026-12-04)
Scope extends to all four one-time coach-authored products: Mobility, Conditioning, Weekend Warrior and Glutes ($39.99/4 weeks each; HO-026). Above v0.2 retained for traceability; this supplement governs the staged v0.2 draft Forms definitions, not a live form. Product keys mobility, conditioning, weekend_warrior, glutes. Prior HO-007/010/011 fields and meanings preserved. No programming or payment authorization from a completed form.
- Map C01 to age_eligibility; C02/C03 to separate safety.pain_or_uncertainty and safety.restrictions. Operational safety.urgent and safety.followup are separate. Original goal wording preserved in goal_text.primary/secondary/success. Common existing_training, calendar, equipment, priority, experience, preferences, recent_recovery, phase retained. Free-text schedule and activity descriptions require manual semantic review and normalization; nonempty is not sufficient. Explicit none vs unknown must remain distinct; do not infer zeros or doses.
- Mobility: whole-body skips mobility_task, mobility_side and mobility_ability (null/not applicable); targeted choices require them. mobility_familiarity maps M02 and mobility_frequency_preference maps M04; proposed operational subfields preserve the previously documented meanings rather than imply new exercise rules. mobility_goal, mobility_priority, mobility_current, mobility_setup and optional mobility_baseline retain meaning. Any pain or symptom uncertainty disclosed in task answers overrides apparent fit.
- Conditioning: cond_goal/mode/baseline/week/hard/event/measure retain their established purpose. cond_week includes number/range and effort (K03/K04), cond_style_preference explicitly captures K05 (steady/interval/mixed/no preference/unsure; optional). cond_hard records familiarity with demanding exercise separately from healthcare restrictions. Existing training captures K06; confirm actual hard days during manual review. No assumed intensity clearance.
- Weekend Warrior: ww_priority, ww_access, ww_disrupted, ww_familiar, ww_cardio, ww_fallback remain proposed IDs from parity spec. Review actual available time, equipment and fallback, clarify contradictions with common schedule/goal. Do not automatically generate a fixed weekend routine.
- Glutes: gl_goal, gl_current, gl_patterns, gl_access, gl_other, gl_baseline remain proposed IDs from parity spec. Review current lower-body weekly work, relevant lift familiarity, access and competing training; no mandatory measurements/photos or max testing. Use actual duration four weeks and an optional Week 4 review; glute priority plus complementary quadriceps/hamstring work. No fixed set ratios or guaranteed visible growth.
- Optional preferences, benchmarks and research/feedback choices are not required for service. A draft fictional contact field is not order_contact or a real customer record; preview_secondary_use_preference is not secondary_use_permission; terms_ack remains restricted and required before actual payment. Never infer consent. Use original answer snapshots, stable case/intake/program/session/version IDs and manual review of conflicting or stale branch answers. Restrict raw contact/terms/consent and keep case-level data private.
- Staged Forms script is now draft-form-v0.2; existing v0.1 drafts, if any, are not overwritten by rerun. Requires real Google Forms permission, actual branching/terminal submission tests and approved privacy/terms before collection. Prior offline HTML prototypes remain historical test assets; do not use them as final field contracts.
- Run scripts/paid-intake-review-fixtures.mjs. 55 synthetic assertions passed in tool runtime against exact draft definitions, including four-product mandatory fields, missing safety, urgent/pain/restriction/followup holds, adult eligibility, stale and other-branch data, competitive phase clarification, no-value outcome, and optional consent independence. No prescription, payment or secondary-use eligibility is granted. Tests are structural only, not a production parser or clinical clearance. R&D acceptance of proposed semantics remains pending.

## HO-023 reconciliation — required operational geography gate
Approved US adult launch. Existing stage-customer-copy.gs closed-customer-v0.2 adds us_eligibility separately from age_eligibility. No/Unsure/missing US location must not proceed to acceptance/payment; resolve eligibility with minimal self-reported information, no IP/address collection. Historical draft definitions are not hosted evidence. Intake fixture validates geography semantics independently of earlier product-field definitions; actual stage script execution, ID map, hosted branches, privacy notice and permissions still require verification. Never infer consent or suitability from a submission.


## Current implementation reconciliation — 2026-12-04
Use [the pre-Work decision reconciliation](BFIT-PREWORK-DECISION-RECONCILIATION-2026-12-04.md) for the current restricted implementation sequence and policy status. Prior complete-intake-before-payment language is the conservative earlier contract, not an instruction to duplicate the new short-screen/detailed-intake workflow. The new route may be exercised with fictional Sandbox cases; the effective customer terms, final suitability/refund handling and release gate must be reconciled before real orders. No actual payment or collection is enabled by this document.
