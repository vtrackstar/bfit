# BFit paid four-week program intake and coach handoff — draft v0.1

This specification covers initial manual programming of Build Your Mobility and Build Your Conditioning. The customer buys a four-week plan, not ongoing coaching. $29 is the initial price hypothesis. This is not a live form, validated rule engine, checkout, or promise of unlimited revisions. Use the free-to-paid programming standard and universal safety standards. No customer records in this public repository.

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
The other programming-capture workstream uses Start, Today, Weekly, Calendar, Training Plan, Set Log, Decisions, Benchmarks and Exercise Library. Preserve the separate optional superset/paired-set code. This is a field-level alignment, not confirmation of a live spreadsheet integration. Exact column names and IDs must be reconciled against the latest private workbook before launching.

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
5. Launch only after owner accepts pricing, delivery limits, turnaround and safeguarding. A $29 manual offer must not implicitly include ongoing coaching or unlimited changes.
6. Collect actual training feedback only if agreed and proportionate. The product must remain useful to customers who decline secondary research/data use. Review prices based on observed workload and demand.

## Acceptance checks
Each question has a defined programming or eligibility purpose. Missing optional answers remain unknown; contradictory or unsuitable responses are clarified by the coach, not guessed. Test each conditional branch and private delivery path. Independently verify free tools continue to work without purchasing, and maintain current four-week free practice, saved records and safety holds. No automated paid prescriptions in this release.
