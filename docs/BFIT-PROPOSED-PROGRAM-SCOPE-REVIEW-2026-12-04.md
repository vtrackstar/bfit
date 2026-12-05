# BFit proposed paid-program scope review — 2026-12-04

**Status: proposed, not approved for sale.** This is a commercial scope/fulfillment review, not an evidence review, automated prescription, coach approval, or authorization to change published copy. Baseline `e53e018a9f07f59c5fe47dd77bc6db2839f2ca82` (PR #68 merged); catalog blob `0900a821ae4572d285874479caae47553edf78ac`. All 24 records have state `scope-review` and no service ID. S13–S16 remain separate initial candidates, and coaching tiers remain unchanged. Owner confirmed the new Tiiny upload; independent hosted parity and post-merge checks not verified at this review.

## Shared customer deliverable and scope boundaries

Reuse the approved one-time coach-authored service model: US adults 18+, appropriate nonclinical fitness/physical preparation, individualized private schedule for the selected duration, session instructions and dose/effort/rest/setup, reviewed exercise references or written guidance, progression/hold/substitution/missed-session instructions and optional progress records. Use the existing 4/8/12-week masters and the sport-specific authoring/QA approach where appropriate, not separate templates or trackers for every product. Actual recipient permissions, populated mobile view, source preservation, case-specific authoring and workload/time checks still required. Delivery target three business days after accepted complete intake and verified payment; seven calendar days for clarification/correction; approved refund policy applies. Fixed-duration plans do not include ongoing messaging, calls, check-ins or continual adjustment. No promised outcome. Existing general/specialized scope limitations and pain/uncertainty referral standard apply. No forced unfamiliar/maximal tests.

Use reusable shared intake plus selected-product follow-ups only. Fields below are proposed decisions to support, not final question wording, required-field counts, or new field IDs. Maintain existing stable fields; unknown is not zero. Early eligibility/safety and payment architecture from PR #69 must be reconciled with existing PS04 (complete intake before payment); keep actual purchase flow closed until a versioned owner decision and implemented trusted screening/exception handling resolve this conflict. The postpayment form must not become an implicit subscription or clinical clearance. Actual plan authored/approved by owner. Only safe, applicable instructions; no technical event coaching or sport skill instruction beyond explicitly confirmed scope.

## Per-product proposed scope, differentiation and validation gates

### General Fitness — 4 weeks / $39.99 (3 proposed)

#### Build Your Foundation (`foundation`)

- Audience: First sustainable strength routine; adults new to lifting or lacking a regular routine.
- Personalized deliverable: Learn familiar foundational exercises and establish manageable weekly strength sessions; minimal equipment alternatives.
- Intake branch (decision inputs): Familiar movements, training days and minutes, available equipment, preferred setup, confidence using equipment.
- Optional progress evidence: Comfortable completion and repeatability of familiar movement/workload; optional current loads.
- Boundary/differentiation: Not a maximum-strength or physique specialization; free Foundation Training is suitable if personalization adds little.
- Next validation: New-beginner and limited-equipment cases.
- Existing free alternative: `guides/foundation/`; preserve public access. No new sales or service ID.

#### Get Back Into Fitness (`return-to-fitness`)

- Audience: Previously active adults returning after ordinary time away, without unresolved symptoms/restrictions.
- Personalized deliverable: Rebuild a manageable routine using familiar activities and a gradual return to workload.
- Intake branch (decision inputs): Reason/time away; recent comfortable activity, old vs current schedule and workload; hold unresolved medical or injury-related return.
- Optional progress evidence: Consistency and tolerance of repeatable sessions; no forced comparison with former peak.
- Boundary/differentiation: Not rehabilitation, medical clearance or return-to-play; not a deconditioning diagnosis.
- Next validation: Short/long ordinary break; prior injury/uncertainty hold.
- Existing free alternative: `start/`; preserve public access. No new sales or service ID.

#### Active After 50 (`active-after-50`)

- Audience: Adults 50+ seeking general wellness and daily function.
- Personalized deliverable: Strength, comfortable mobility, balance and aerobic activity relevant to stairs, carrying, reaching and walking; accessible support options and appropriate yoga-like mobility if preferred.
- Intake branch (decision inputs): Priority everyday tasks, familiar activity, balance confidence, supports, equipment, reported restrictions; route any pain/uncertainty.
- Optional progress evidence: Optional familiar daily task or walking comparison under same conditions; completion and comfort.
- Boundary/differentiation: Not fall-risk diagnosis, fall-prevention guarantee, clinical rehab or age-based automatic restrictions.
- Next validation: Beginner, active older adult, limited equipment/support, safety hold.
- Existing free alternative: `guides/50-plus/`; preserve public access. No new sales or service ID.

### Physical Development — 8 weeks / $69.99 (3 proposed)

#### Build Your Strength (`strength`)

- Audience: Adults with a specific strength goal and adequate experience for chosen movements.
- Personalized deliverable: Strength-focused eight-week plan, relevant lifts, complementary training and progress/hold/alternative rules.
- Intake branch (decision inputs): Priority movements, familiar sets/reps/load/effort, actual frequency, equipment and lifting experience.
- Optional progress evidence: Comparable submaximal work or familiar lift performance with same setup; no required max test.
- Boundary/differentiation: Different from Foundation: strength priority not basic routine establishment; no guaranteed lift target.
- Next validation: Novice vs experienced; time constraint and equipment substitution.
- Existing free alternative: `guides/foundation/`; preserve public access. No new sales or service ID.

#### Build Your Physique (`physique`)

- Audience: Adults prioritizing muscle development across one or more body regions.
- Personalized deliverable: Muscle-focused eight-week plan with priority muscles and appropriate complementary training.
- Intake branch (decision inputs): Priority muscles; existing weekly exercises, sets, effort and recovery, equipment; measurement preferences.
- Optional progress evidence: Training progression/adherence; optional voluntarily chosen comparable measurements, not required photos.
- Boundary/differentiation: Different from four-week Glutes; no guaranteed physique change, extreme diet or medical nutrition plan.
- Next validation: Upper/lower/full-body emphasis and realistic schedule.
- Existing free alternative: `guides/foundation/`; preserve public access. No new sales or service ID.

#### Build Your Endurance (`endurance`)

- Audience: Adults seeking longer sustainable aerobic performance without a specific race plan.
- Personalized deliverable: Eight-week aerobic development around preferred familiar modality, with strength/other activities integrated as appropriate.
- Intake branch (decision inputs): Activity type, familiar duration/distance/effort, frequency, current other training, available routes/equipment.
- Optional progress evidence: Comparable comfortable duration, pace or effort; modality-specific and optional.
- Boundary/differentiation: Conditioning targets general stamina/repeat efforts over four weeks; distance-running offer targets race-specific demands.
- Next validation: Walking/cycling/running cases; unfamiliar activity hold or alternative.
- Existing free alternative: `guides/run-strong/`; preserve public access. No new sales or service ID.

### Athletic Development — 8 weeks / $89.99 (6 proposed)

#### Build Your Speed (`speed`)

- Audience: Recreational athletes seeking general acceleration or upright speed.
- Personalized deliverable: Eight-week speed-focused training around existing sport, sprint exposure and relevant strength; clear run-out/setup guidance.
- Intake branch (decision inputs): SP01–04/09–10; acceleration vs upright speed, familiar sprint paths and effort, surface, measured run-out, schedule.
- Optional progress evidence: Optional comparable existing time or task; log sprint path/effort rather than assuming performance gain.
- Boundary/differentiation: Not race-specific 100m/200m training; no forced max sprint or unsuitable surface.
- Next validation: Existing AD-SP; complete specific case, workload/timing, references, coach-authored pilot.
- Existing free alternative: `guides/athleticism/`; preserve public access. No new sales or service ID.

#### Build Your Jump (`jump`)

- Audience: Recreational athletes improving familiar standing or running jumping tasks.
- Personalized deliverable: Eight-week jump-focused strength, jumping and landing practice with task-appropriate variations.
- Intake branch (decision inputs): SP01–03/05/09–10; standing/running, one/two-foot, current jump/landing exposures, surface and constraints.
- Optional progress evidence: Optional comparable jump task/height/distance; separately log attempts and landings.
- Boundary/differentiation: Not high-jump, horizontal-jump event coaching or specialized vertical-height campaign.
- Next validation: Existing AD-JP; finish dose/landing audit, case pilot and references.
- Existing free alternative: `guides/athleticism/`; preserve public access. No new sales or service ID.

#### Build Your Agility (`agility`)

- Audience: Athletes/recreational participants seeking braking, changes of direction or reactions.
- Personalized deliverable: Eight-week movement-focused plan with planned directional work and reactive work only with valid cues/facilities.
- Intake branch (decision inputs): SP01–03/06/09–10; current cuts/braking, cue/partner availability, space, surface and sport workload.
- Optional progress evidence: Comparable planned task or relevant reactive task if setup repeatable; do not equate planned drill with agility.
- Boundary/differentiation: Not sport tactics, opponent/contact drills or claim that solo preplanned drills train reactions.
- Next validation: Existing AD-AG; verify cue setup, workload and case pilot.
- Existing free alternative: `guides/athleticism/`; preserve public access. No new sales or service ID.

#### Build Your Athleticism (`athleticism`)

- Audience: Recreational/hybrid participants seeking balanced development across multiple athletic qualities.
- Personalized deliverable: Eight-week mixed training with prioritized qualities and realistic weekly integration of other work.
- Intake branch (decision inputs): SP01–03/06/09–10; rank goals, current athletic exposures, sport schedule, time/equipment.
- Optional progress evidence: Optional task-specific comparisons for selected priorities; track separate weekly exposure units.
- Boundary/differentiation: Not simultaneous maximization of speed, strength, jump and conditioning; specialized event plans separate.
- Next validation: Existing AD-MS; complete competing-goal case and workload/time audit.
- Existing free alternative: `guides/athleticism/`; preserve public access. No new sales or service ID.

#### Build Your Power (`power`)

- Audience: Participants with relevant strength/movement familiarity prioritizing explosive force in multiple tasks.
- Personalized deliverable: Eight-week strength/power emphasis across suitable familiar explosive tasks, complementary training.
- Intake branch (decision inputs): Relevant explosive tasks, familiar resistance/power work, available space/equipment, exposure/recovery and sport schedule.
- Optional progress evidence: Comparable familiar explosive task; distinguish movement/task outcome from direct force/power measurement.
- Boundary/differentiation: Not advanced Olympic lift technical instruction without verified skill or event-specific sprint/jump coaching.
- Next validation: New scope review; equipment, safe setup, exercise reference and progression validation.
- Existing free alternative: `guides/athleticism/`; preserve public access. No new sales or service ID.

#### Hybrid Athlete (`hybrid-athlete`)

- Audience: Adults intentionally pursuing concurrent strength and endurance goals.
- Personalized deliverable: Eight-week integrated strength and aerobic plan around ranked priorities, schedule and recovery.
- Intake branch (decision inputs): Strength/aerobic priority and current weekly work separately; time, modality, equipment, calendar and recovery.
- Optional progress evidence: Optional repeatable strength and endurance indicators separately; no combined score implying equal development.
- Boundary/differentiation: Not race-specific preparation or maximizing both qualities; avoid arbitrary block periodization.
- Next validation: New scope review; competing goals, dense schedule, low experience, recovery cases.
- Existing free alternative: `guides/conditioning/`; preserve public access. No new sales or service ID.

### Specialized Sports Performance — 12 weeks / $119.99 (12 proposed)

#### Horizontal Jumps (`horizontal-jumps`)

- Audience: Established long jump/triple jump athletes, or both, with facility and coaching access.
- Personalized deliverable: Twelve-week event-relevant physical preparation, approach practice within confirmed scope and phase/calendar priorities.
- Intake branch (decision inputs): SP01–03/07–10; LJ/TJ/both, current approach and phase combinations, attempts, runway/pit, coach and meets.
- Optional progress evidence: Comparable existing approach/jump records; log LJ attempts, TJ partial/full separately and bounding/path exposure.
- Boundary/differentiation: Not remote technical diagnosis, new full triple-jump attempts or advanced approach extension without confirmed readiness.
- Next validation: Existing SP-HJ; specific technical exercise/reference gaps, facility/case checks and owner-authored 12-week plan.
- Existing free alternative: `guides/athleticism/`; preserve public access. No new sales or service ID.

#### Vertical Jump Performance (`vertical-jump-performance`)

- Audience: Athletes with established jump practice and a defined jump-height objective.
- Personalized deliverable: Twelve-week specialized physical preparation for a repeatable vertical task, coordinated with sport demands.
- Intake branch (decision inputs): SP01–03/05/09–10; jump type/approach, current exposures, surface, priority metric and sport calendar.
- Optional progress evidence: Optional comparable standing or approach jump height (same technique/measurement); jump workload.
- Boundary/differentiation: Distinct from general Jump and track high jump; no guaranteed inch increase, dunk or rim-touch result.
- Next validation: SP-VJ future candidate; confirm audience, task scope, sport load and reference/pilot.
- Existing free alternative: `guides/athleticism/`; preserve public access. No new sales or service ID.

#### 100m / 200m Sprints (`short-sprints`)

- Audience: Established 100m/200m athletes with appropriate track access.
- Personalized deliverable: Twelve-week event-specific physical preparation coordinated with phase, meets and existing sprint practice.
- Intake branch (decision inputs): Event(s), recent acceleration/upright/race-specific work, timings if known, strength, coach, track/run-out, calendar.
- Optional progress evidence: Comparable existing sprint split/event performance if available; conditions matter.
- Boundary/differentiation: Different from general Speed; no automatic race targets, no technical coaching replacement.
- Next validation: New candidate; event needs/evidence, workload, meet-calendar and facility validation.
- Existing free alternative: `guides/athleticism/`; preserve public access. No new sales or service ID.

#### 400m Performance (`400m`)

- Audience: Established 400m athletes seeking long-sprint preparation.
- Personalized deliverable: Twelve-week event-specific speed and conditioning preparation integrated with track training and competition.
- Intake branch (decision inputs): Recent sprint/endurance exposures, familiar work/rest, event priority, coach, facility, meets and current recovery.
- Optional progress evidence: Comparable existing splits/race performance and known workload; optional, no forced time trial.
- Boundary/differentiation: Not generic Conditioning or 800m training; no automatic pace formula or all-out repeats.
- Next validation: New candidate; event-specific evidence and distinct weekly workload scenarios.
- Existing free alternative: `guides/run-strong/`; preserve public access. No new sales or service ID.

#### Speed-Based 800m (`800m`)

- Audience: Established 800m runners seeking a speed-oriented emphasis within full event demands.
- Personalized deliverable: Twelve-week phase-prioritized speed/aerobic/event preparation with coach and current training coordination.
- Intake branch (decision inputs): Recent running volume, sprint/strength exposure, aerobic and race experience, event calendar, speed priority, facility.
- Optional progress evidence: Optional comparable existing speed/aerobic/race markers; record conditions and missing values.
- Boundary/differentiation: Not exclusively sprint work, universal 800m method, or promised race improvement.
- Next validation: SP-800 future candidate; distinct event rationale, current-load audit and coach signoff.
- Existing free alternative: `guides/run-strong/`; preserve public access. No new sales or service ID.

#### High Jump (`high-jump`)

- Audience: Experienced track high-jump athletes with suitable facility and technical coaching access.
- Personalized deliverable: Twelve-week physical preparation for high-jump demands; approach/takeoff tasks only in confirmed safe scope.
- Intake branch (decision inputs): Event experience, familiar approach/takeoff/landing, mat/area access, coach, meet phase, current attempts and strength.
- Optional progress evidence: Optional comparable existing bar-height or approach record; no mandatory jump over bar.
- Boundary/differentiation: Not general vertical jumping, novel technique instruction or unsupervised facility improvisation.
- Next validation: New candidate; confirm technical scope, facility, qualified guidance, reference and pilot.
- Existing free alternative: `guides/athleticism/`; preserve public access. No new sales or service ID.

#### Distance Running (`distance-running`)

- Audience: Established runners preparing for a specified race/distance, not first-time general aerobic fitness.
- Personalized deliverable: Twelve-week event-focused running preparation with relevant supporting strength and calendar/volume coordination.
- Intake branch (decision inputs): Exact event/distance/date, current run frequency and volume, familiar efforts/durations, prior event experience, coach/terrain.
- Optional progress evidence: Optional comparable existing race/training performance; distinguish adherence and conditions.
- Boundary/differentiation: Not Your First 5K, general Endurance, clinical return-to-run or guarantee of race readiness; confirm supported distances first.
- Next validation: New candidate; define supported distances and event-specific prerequisites/validation.
- Existing free alternative: `guides/run-strong/`; preserve public access. No new sales or service ID.

#### Football Performance (`football`)

- Audience: Football athletes seeking position- and phase-relevant physical preparation.
- Personalized deliverable: Twelve-week speed, strength, power, conditioning and direction-change work matched to role and team load.
- Intake branch (decision inputs): Position, phase, practices/games, conditioning/lifting/sprint/cut exposure, surfaces and equipment, coach.
- Optional progress evidence: Comparable existing position-relevant physical tasks and known workload; no tactic score.
- Boundary/differentiation: Not contact/tackling instruction, concussion care, football skill coaching or combine guarantee.
- Next validation: SP-FB future candidate; role-specific cases, external team workload and domain review.
- Existing free alternative: `guides/athleticism/`; preserve public access. No new sales or service ID.

#### Basketball Performance (`basketball`)

- Audience: Basketball athletes seeking court-relevant physical preparation.
- Personalized deliverable: Twelve-week physical plan for role, jump/braking/directional demands, strength and conditioning around practices/games.
- Intake branch (decision inputs): Role/level, schedule, current court minutes, jump/cut/brake and strength exposure, court/access.
- Optional progress evidence: Optional repeatable physical task and known exposure; no promise of shooting/skill improvement.
- Boundary/differentiation: Not shooting, dribbling, defensive tactics or game coaching; no sport-session duplication.
- Next validation: New candidate; role, in-season congestion, jump and braking workload review.
- Existing free alternative: `guides/athleticism/`; preserve public access. No new sales or service ID.

#### Soccer Performance (`soccer`)

- Audience: Soccer athletes seeking field-relevant physical preparation.
- Personalized deliverable: Twelve-week role- and phase-relevant acceleration, change of direction, strength and repeated-effort preparation around team play.
- Intake branch (decision inputs): Position, practices/matches/minutes, running/sprinting/cutting/strength exposure, pitch and coach.
- Optional progress evidence: Optional existing repeatable field/physical measures; consider match load separately.
- Boundary/differentiation: Not technical/tactical ball coaching, return-to-play rehab or universal match fitness plan.
- Next validation: New candidate; position, match-congestion and sprint exposure validation.
- Existing free alternative: `guides/athleticism/`; preserve public access. No new sales or service ID.

#### Volleyball Performance (`volleyball`)

- Audience: Volleyball athletes seeking physical preparation for jumping and court movement.
- Personalized deliverable: Twelve-week role- and phase-relevant jump, landing, strength and movement training around practice and matches.
- Intake branch (decision inputs): Position, practice/match calendar, current jump/landing exposure, strength, surface, overhead-related restrictions through safety screen.
- Optional progress evidence: Optional comparable jump/physical task; monitor relevant jump types/landings and known team load.
- Boundary/differentiation: Not serving/spiking technique coaching, injury rehabilitation or guaranteed jump-height gain.
- Next validation: New candidate; position, jump-load and facility case review.
- Existing free alternative: `guides/athleticism/`; preserve public access. No new sales or service ID.

#### Wrestling Performance (`wrestling`)

- Audience: Wrestlers seeking physical preparation around mat practice and competition.
- Personalized deliverable: Twelve-week strength, power and conditioning matched to phase, existing mat work and recovery.
- Intake branch (decision inputs): Experience/competition phase, mat sessions/duration/effort, current lifting/conditioning, facilities and coach.
- Optional progress evidence: Optional comparable familiar physical tasks; track workload and recovery.
- Boundary/differentiation: Not weight cutting, dehydration, nutrition restriction, grappling technique or medical advice.
- Next validation: New candidate; in-season workload, recovery and explicit no-weight-cut boundary.
- Existing free alternative: `guides/conditioning/`; preserve public access. No new sales or service ID.

## Review findings and release sequencing

1. Preserve the distinction among **routine establishment, physical quality specialization, general athletic development, and sport/event-specific preparation**. The 8-week and 12-week tiers buy a longer, more tailored block, not guaranteed greater adaptation. Compare Strength vs Foundation, Endurance vs Conditioning vs Distance Running, Jump vs Vertical Jump Performance vs High Jump vs Horizontal Jumps, Speed vs 100/200m, Athleticism vs Hybrid vs Power. Include explicit free alternatives and no-value disposition.
2. Lab evidence of draft development: HO-025 v0.4/v0.5, Sports performance catalog, Sports validation review, Sports intake delivery, HJ and AD frameworks, synthetic cases and authoring templates. AD-SP, AD-JP, AD-AG, AD-MS and SP-HJ have more developed draft frameworks; still require owner-authored/pilot QA, full actual-load and time/reference checks. SP-VJ, SP-800 and SP-FB are future candidates in that register; other 16 candidates require domain-level validation. Do not re-create existing Lab records or imply all 24 passed research audit. Use private Lab cross-chat handoffs; no private links/data in public source.
3. Suggested order (not launch approval): finish initial four shared pipeline first; then general-fitness scope decisions; review four AD pathways and HJ against existing research handoffs; validate remaining physical/AD candidates; review specialized event/sport boundaries and evidence case-by-case. Reuse the same pipeline and masters. Owner can prioritize differently. Sport-specific work must account for team training, phase and competition calendar; develop/maintain/practice distinction; quality-specific weekly workloads, no invented external exposures. General/recreational programs follow goal/schedule/experience/recovery, not arbitrary blocks.
4. Price/workload risk: more technical and longer blocks may require substantially more authoring and corrections. PS14 requires actual measured minutes, fees and revisions; do not infer viability from price/week or template presence. Confirm delivery capacity before each launch; do not change prices in this review.
5. Per offer release gate: owner accepts scope/eligible audience/limitations, stable service ID assigned in existing private ledger, domain evidence + case-specific program and reference/QA, approved intake branch + screen/terms/privacy, verified Stripe test mapping and end-to-end owner-only test, actual private delivery, customer-facing copy/parity, explicit release authorization. Closed previews and draft Sandbox prep are not purchases. No new subscription, sales links or forms in this change.

## Handoff

- Product/website: use this register to update customer-facing copy only after owner review. Avoid unnecessary new HTML upload until meaningful approved changes are ready.
- Questionnaire workspace: map shared reusable families and branch inputs to existing fields; validate necessity, scope, routing and safety. No duplicate forms, no screening bypass.
- Programming Lab: retain existing AD/HJ validation, define missing evidence/case needs, owner writes and signs off plans, validate actual delivery workload.
- Stripe workspace: reconcile proposed vs approved; keep 24 scope-review products closed, do not invent service IDs or activate prices on mere preview status. Daily audit tracks unresolved dependencies.

**Open owner decisions**: (a) approve or revise these proposed audience/deliverable boundaries as a group, especially Active After 50, Return to Fitness, Power and event technical boundaries; (b) supported distance-running events and any sport-specific scope/experience limits; (c) actual phased order and authoring capacity. Existing prices are retained; no new pricing decisions proposed.
