# BFit Universal Safety / Exercise References — consolidated implementation handoff
Date 2026-12-02. Pinned main 22fe8af6ff4f99d803d0fcbeee1fa5e565615c1c. Draft PR #57. Documentation and audit test code only; no production or master edits. Read with BFIT-UNIVERSAL-SAFETY-AND-EXERCISE-REFERENCE.md and both REAUDIT and CATALOG-AND-RESTORE reports. This is a prioritized decision-ready handoff, not a release authorization or clinical/physical instruction certification. Latest public URL fetches (hub, Pistol, library) unavailable via web; local git DNS still unavailable. Do not confuse this with site outage.

## 1. Findings consolidated into six work packages
| Package / priority | Defects and requirement | Existing strengths to retain | Acceptance |
|---|---|---|---|
| W1 Critical: authoritative safety state and storage transactions | SAF-013/018/019; canonical event + scoped unresolved hold, safe conflict resolution and legacy migration; prevent stale saves, import, reload, timer, elapsed-day and contradictory flag bypass. Scope policy in W2. State not blindly copied between engines. | Pistol journal append/replay and exclusive lock; Conditioning raw snapshot conflict guard, strict import; updated three milestone acknowledgement and professional advice. | A04–A11, A21–A23, A30–A32. |
| W2 Critical: session interruption, scope, return and credit | SAF-004/014/015/016/020/026, SAF-007 and residual SAF-003; current session stops regardless of side/mode; affected hold, broader systemic or unclear hold; save actual completed/valid partial work as interrupted, no progression/readiness/new awards; appropriate explicit advice-based reentry, reduced check or clinician-directed outside logging. | Pistol approved defaults, side-specific ability and existing achievement; 5K conservative reentry; Conditioning global warnings and same-mode guard; 50+ fall/dizziness review; all existing valid logs. | A01–A03,A08–A14,A24–A27,A29,A34. |
| W3 High: canonical Exercise Library transport and schema | SAF-009/017/021: retain exact written fields, safe setup/start/action/finish/exit, review status and metadata (source/search/demo); validator allowlist, approved-only feed, fallback/cache/version and migration, no silent stripping. | Stable 242 IDs, approved Master, exact 9-field sync, two held records excluded, 11 new Pistol written approvals. | A15–A19,A28,A33. |
| W4 High: variant/reference editorial coverage | SAF-010/022/023/024/025; exact variation crosswalk, use stable canonical ID + reviewed variant fields or new ID only where materially distinct; separately label related references. Media risk review below. Preserve credits, legacy anchors and appropriate local dosing/coach cues. | Existing guide-specific detailed movement cues and credited media; exact Pistol links and withheld optional variants. | A15–A19,A33, semantic reviewer gate. |
| W5 High: proportional participant language, route and log behavior | SAF-006/011/015/020/026; common concise symptom and escalation wording at decision point, clear confirmation, accessible safe exit and print/export, not blanket questionnaire. Light loggers record interruption separately, plan builders teach safe stopping; adaptively generated recommendations require structured safety outcome. | Human Language and Journey standards, education not gated, individually consistent layouts and user flow. | A01–A03,A12–A14,A20,A25–A27,A29,A34. |
| W6 Release/governance | SAF-012, residual candidates SAF-005/008 and all remaining gates. Canonical standard, independent tests and actual browser review, clinical/legal/insurance disposition, monthly audit and decisions. | U01–U08; evidence register; owner-approved Pistol certificate and numerical defaults. | All A01–A34 plus existing tests, actual exact-head and deployment verification. |
SAF-001 and SAF-002 corrected normal single-tab paths; retain fixes. SAF-003 same-mode candidate disproven at actual workflow level, alternate-mode allowance confirmed not inherently unsafe in all cases. Do not reopen resolved dose logic. SAF-026 new reproduced Glutes finding: extract actual prior() and target() (index.html:137–175, used in card rendering :195–215). Week 1B completed/shortened record has note "Stopped because of pain during movement", RDL 20 lb, 10/10 controlled reps, room for more; Week 2B prior() returns that record and target() recommends smallest weight increase. Current logger lacks structured pain/uncertainty outcome; finish early alone cannot convey symptom interruption. Add structured safety/recovery disposition to current and prior recommendations, no increases from interrupted sessions; don't require automatic interpretation of private free text or classify every ordinary shortened workout as pain. Legacy ambiguous logs require conservative reassessment before progression. Weekends/Athleticism manual completion not equivalent to adaptive progression; prevent false completion for an explicitly interrupted session and preserve actual per-exercise entries.

## 2. Common safety contract, not one forced user journey
- Plain educational and example routes: Hub, Learn, Mobility, Run Strong, Conditioning Learn, Macros, Gamer Fit reading, sample workouts, Exercise Library. Shared guidance and safe exits, no mandatory health intake; sample doesn't mutate personal records. Keep education accessible when training is paused.
- Plan generation/advice and manual logs: Foundation, Athleticism, Weekend Warrior, Gamer Fit training, 50+ (personalized fall/dizziness advice); retain useful planning; structured safety interruption if logging, no false full-session completion; review relevant active timer/export. Glutes is adaptive advice, not merely a log because target() recommends next load/reps; apply recommendation gate.
- Adaptive engines: all four Your First, Build Mobility, Build Conditioning and Glutes progression advice. Persistent hold/return contract, structured outcome, safety precedence on every start/save/restore/award/timer/plan mutation. No uniform workload changes. Coaching inquiry scope/referral as relevant, not a substitute for emergency care. Workout-record blank export distinguish actual and interrupted, no intake.
- Proposed participant wording: "Your muscles can feel tired while you exercise and sore afterward. If a movement hurts or you aren't sure what you're feeling, stop your workout. Get advice from a healthcare professional before returning to the affected exercise." Emergency action separate: "For chest pain, fainting, severe trouble breathing or another emergency, stop and call emergency services now (911 in the US)." Severe local symptoms prompt urgent appropriate assessment; no classification by pain number, no diagnosis or rehabilitation advice. Ordinary fatigue and familiar mild soreness: rest, repeat or reduce; unknown ordinary recovery prevents progression, not automatically clinical referral. Unusual/excessive or uncertain symptoms follow existing S03/S02. Do not repeatedly paste long safety warnings under each movement. 
- Proposed state contract (design, not code): minimally retain event ID/date, severity category (localized referral, unclear/systemic, urgent/emergency), affected training scope, interrupted session identity and optional actual completed work; acknowledgement and professional-advice-consistent return are distinct events. Do not collect diagnoses, provider details or medical records. Resolve hold only via recorded return event tied to prior concern, current symptom-negative safe status, clinician advice supports affected activity, and conservative recheck appropriate to resource. No elapsed-time unlock. Emergency help always visible immediately, before confirmation. Keep ordinary voluntary break and recovery distinct. Existing valid achievements remain; no new award derived from symptomatic attempt; preserve explicitly approved Pistol symptom-free milestone even when remainder incomplete for unrelated reasons, with its final safety checks.
- Persistence: use supported exclusive transaction/compare current stored state and merge conservatively; fail closed on conflict or unsupported storage, retain exportable actual work and do not claim persistent save. Import stale/contradictory snapshot cannot clear hold; current valid events win; legacy flags without verifiable return remain review-needed; no silent data repair. Timer cancels/blocks before active panel priority. Consider cross-resource overlapping activity warnings; default no medical details, no cross-device tracking. Same-origin shared minimal systemic hold across BFit personalized routes is a proposed owner decision; don't share user state silently or treat a different guide as proof of safety. Where no shared history, repeat relevant entry guidance.
- UI: confirm consequences before acknowledgement, report immediately on confirmed safety selection, correction before confirmation only; correction of recorded error retains annotation and does not self-clear unresolved hold. No requirement to fill setup/reps/equipment before recording symptoms. Retain current individual visual hierarchy and navigation. Accessibility, focus and meaningful label; no dominant continue action on hold.

## 3. Exercise Library instruction queue
All 242 names, movement instructions and readiness descriptions read at source; 242 structural rows already screened and Master 9-field equality verified. Below is a **provisional editorial triage, not exercise safety certification**. T = technical/setup review first (potentially reviewed demo or supervised/equipment orientation required if written insufficient); S = explicit setup, finish/exit and context review; R = simpler written-first review; C = session/flow or recovery format whose component exercises and dosage are guide-specific. Counts {"T":70,"S":133,"R":20,"C":19}. Do not treat C as exemption from safety, T as automatic video mandate, or R as approval. M = blank common mistakes; Q = placeholder equipment; G = generic safety. For each row record exact variant, adequate written setup/start/action/finish/exit, appropriate easier/harder options or N/A rationale, reviewed status/date, risk decision and source. Check physical/coach demonstration sufficiency and actual video playback separately. Do not unapprove the 11 Pistol approved rows merely because T marks technical review; respect owner-approved written-only route and outstanding human review.
| ID | Exercise | Review queue | Structural flags |
|---|---|---|---|
| BFIT-00001 | Goblet Squat | S |  |
| BFIT-00002 | Incline Push-Up | S |  |
| BFIT-00003 | Standing Calf Raise | S |  |
| BFIT-00004 | Dead Bug | S |  |
| BFIT-00005 | Pallof Press | S |  |
| BFIT-00006 | Suitcase Carry | S |  |
| BFIT-00007 | Adductor Rock-Back | S |  |
| BFIT-00008 | Dumbbell Floor Press | S |  |
| BFIT-00009 | Pike Push-Up | T |  |
| BFIT-00010 | Bird Dog | R |  |
| BFIT-00011 | Biceps Curl | S |  |
| BFIT-00012 | 90/90 Hip Lift-Off | S |  |
| BFIT-00013 | 90/90 Hip Switch | S |  |
| BFIT-00014 | A-Skip | S | G |
| BFIT-00015 | High Knees | S | G |
| BFIT-00016 | Ankle Circles and Rocks | S | G |
| BFIT-00017 | Arm Circles | S |  |
| BFIT-00018 | Shoulder CAR | S |  |
| BFIT-00019 | Machine-Assisted Pull-Up | T |  |
| BFIT-00020 | Machine-Assisted Dip | T |  |
| BFIT-00021 | Barbell Back Squat | T | G |
| BFIT-00022 | Barbell Bent-Over Row | S | G |
| BFIT-00023 | Dumbbell Bent-Over Row | S | G |
| BFIT-00024 | Bear Crawl | R | G |
| BFIT-00025 | Barbell Bench Press | T | G |
| BFIT-00026 | Dumbbell Bench Press | S | G |
| BFIT-00027 | Dumbbell Reverse Fly | S | G |
| BFIT-00028 | Bodyweight Hip Hinge | R | G |
| BFIT-00029 | Bodyweight Squat | R | G |
| BFIT-00030 | Squat Jump | T | G |
| BFIT-00031 | Standing Broad Jump | T | G |
| BFIT-00032 | Burpees | T | G |
| BFIT-00033 | Cable Rotation | S | G |
| BFIT-00034 | Cable Triceps Pressdown | S | G |
| BFIT-00035 | Standing Calf Raise Machine | S | G |
| BFIT-00036 | Cat-Cow Flow | R | G |
| BFIT-00037 | Chest Press Machine | S | G |
| BFIT-00038 | Child’s Pose with Reach-Through | S | G |
| BFIT-00039 | Chin-Up | T | G |
| BFIT-00040 | Clamshell | R | G |
| BFIT-00041 | Copenhagen Plank | T |  |
| BFIT-00042 | Dumbbell Curl to Press | S | G |
| BFIT-00043 | Dumbbell Hip Thrust | S |  |
| BFIT-00044 | Dumbbell Reverse Lunge | S | G |
| BFIT-00045 | Supported One-Arm Dumbbell Row | S | G |
| BFIT-00046 | Dumbbell Overhead Press | S | G |
| BFIT-00047 | Conventional Barbell Deadlift | S | G |
| BFIT-00048 | Trap-Bar Deadlift | S | G |
| BFIT-00049 | Deep Squat Rock | S | G |
| BFIT-00050 | Easy Walk Reset | C | G |
| BFIT-00051 | Elbow and Forearm CARs | R | G |
| BFIT-00052 | Farmer Carry | S | G |
| BFIT-00053 | Fast Feet | S | G |
| BFIT-00054 | Fire Hydrant | R | G |
| BFIT-00055 | Floor or Seated Breathing Reset | C | G |
| BFIT-00056 | Foam Roller Reset | S | G |
| BFIT-00057 | Full-Body Integration Flow | C | G |
| BFIT-00058 | Glute Bridge | R | G |
| BFIT-00059 | Glute Bridge Marching | R | G |
| BFIT-00060 | Sliding Leg Curl | S | G |
| BFIT-00061 | Nordic Hamstring Curl | T | G |
| BFIT-00062 | Hand Open-and-Close | R | G |
| BFIT-00063 | Hanging Knee Raise | T | G |
| BFIT-00064 | Hip Abduction Machine | S | G |
| BFIT-00065 | Hip Adduction Machine | S | G |
| BFIT-00066 | Standing Hip CAR | S | G |
| BFIT-00067 | Quadruped Hip CAR | S | G |
| BFIT-00068 | Inchworm | S | G |
| BFIT-00069 | Two-Foot Jump Rope Bounce | T | G |
| BFIT-00070 | Seated Knee CAR | S | G |
| BFIT-00071 | Lat Pulldown | S | G |
| BFIT-00072 | Lateral Bound | T | G |
| BFIT-00073 | Supported Lateral Lunge | S | G |
| BFIT-00074 | Dumbbell Lateral Lunge | S | G |
| BFIT-00075 | Lateral Shuffle | S | G |
| BFIT-00076 | Leg Extension | S | G |
| BFIT-00077 | Leg Press | T |  |
| BFIT-00078 | Med Ball Rotational Throw | T | G |
| BFIT-00079 | Mountain Climbers | S | G |
| BFIT-00080 | Gentle Neck Rotation | R | G |
| BFIT-00081 | Chin Tuck | R | G |
| BFIT-00082 | Gentle Neck Half-Circle | R | G |
| BFIT-00083 | Barbell Overhead Press | T | G |
| BFIT-00084 | Single-Arm Dumbbell Overhead Squat | T |  |
| BFIT-00085 | Pelvic Tilt | S | G |
| BFIT-00086 | Forearm Plank | S | G |
| BFIT-00087 | Plank Shoulder Taps | S | G |
| BFIT-00088 | Prone Y Raise | R |  |
| BFIT-00089 | Pulse Squat to Frog Squat | S | G |
| BFIT-00090 | Punches to Squat Combo | S | G |
| BFIT-00091 | Plank Jack | T | G |
| BFIT-00092 | Push-Up | S | G |
| BFIT-00093 | Wide-Grip Push-Up | S | G |
| BFIT-00094 | Pull-Up | T | G |
| BFIT-00095 | Supported Hip Airplane | T |  |
| BFIT-00096 | Renegade Row | T | G |
| BFIT-00097 | Repeat Sprint Intervals | T | G |
| BFIT-00098 | Reverse Snow Angel | R | G |
| BFIT-00099 | Dumbbell Romanian Deadlift | S | G |
| BFIT-00100 | Barbell Romanian Deadlift | S | G |
| BFIT-00101 | Russian Twists | S | G |
| BFIT-00102 | Scapular Circle | S | G |
| BFIT-00103 | Seated Leg Curl | S | G |
| BFIT-00104 | Seated Row Machine | S | G |
| BFIT-00105 | Shadowboxing | S | G |
| BFIT-00106 | Shoulder Press Machine | S | G |
| BFIT-00107 | Single-Leg Glute Bridge | S | G |
| BFIT-00108 | Single-Leg Romanian Deadlift | T | G |
| BFIT-00109 | Split Squat | S | G |
| BFIT-00110 | Squat Thrust | T | G |
| BFIT-00111 | Squat to Alternating Reverse Lunge | S | G |
| BFIT-00112 | Squat to Press | S | G |
| BFIT-00113 | Squat-to-Reach | S | G |
| BFIT-00114 | Squat to Upright Row | S | G |
| BFIT-00115 | Steady-State Cardio | C | G |
| BFIT-00116 | Step-Up | T | G |
| BFIT-00117 | Sumo Squat | S | G |
| BFIT-00118 | Superman | S | G |
| BFIT-00119 | Inverted Table Row | T |  |
| BFIT-00120 | Anchored Towel Row | T |  |
| BFIT-00121 | Side-Lying Open Book | R | G |
| BFIT-00122 | Toe Flexion and Extension | R | G |
| BFIT-00123 | Bench Dip | T | G |
| BFIT-00124 | Walking Hamstring Sweep | S | G |
| BFIT-00125 | Walking Lunge | S | G |
| BFIT-00126 | Knee-to-Wall Ankle Rock | S | G |
| BFIT-00127 | Wall Sit | S |  |
| BFIT-00128 | Wall Slide | S | G |
| BFIT-00129 | Wrist Circles and Flexion/Extension Flow | R | G |
| BFIT-00130 | Supported Split Squat | S | M Q G |
| BFIT-00131 | Dumbbell Glute Bridge | S | G |
| BFIT-00132 | Lying Leg Curl | S | Q G |
| BFIT-00133 | Low-Incline Dumbbell Press | S | M G |
| BFIT-00134 | Chest-Supported Dumbbell Row | S | M G |
| BFIT-00135 | Seated Cable Row | S | M G |
| BFIT-00136 | Neutral-Grip Lat Pulldown | S | M Q G |
| BFIT-00137 | Chest-Supported Reverse Fly | S | Q G |
| BFIT-00138 | Seated Bent-Knee Calf Raise | S | M Q G |
| BFIT-00139 | Band Rotation | S | G |
| BFIT-00140 | Half-Kneeling Hip-Flexor Stretch | S | M Q G |
| BFIT-00141 | Supported Seated Hip Rotation | S | M G |
| BFIT-00142 | Stationary Bike | S | M Q G |
| BFIT-00143 | Rowing Machine | S | M G |
| BFIT-00144 | Brisk Marching in Place | S | M Q G |
| BFIT-00145 | Low Alternating Step-Up | S | M Q G |
| BFIT-00146 | Battle Ropes | T | M Q G |
| BFIT-00147 | Elevated Plank Shoulder Taps | S | M Q G |
| BFIT-00148 | Farmer March | S | G |
| BFIT-00149 | Lateral Step-Touch | S | M Q G |
| BFIT-00150 | Sit-to-Stand | S | Q G |
| BFIT-00151 | Supported Single-Leg Romanian Deadlift | S | M Q G |
| BFIT-00152 | Wall Push-Up | S | M Q G |
| BFIT-00153 | Anchored Band Row | T | M G |
| BFIT-00154 | Anchored Band Pulldown | T | M G |
| BFIT-00155 | Heel Walkout | S | M Q G |
| BFIT-00156 | Anchored Band Leg Curl | T | M G |
| BFIT-00157 | Supported Bent-Knee Standing Calf Raise | S | M Q G |
| BFIT-00158 | Band Pull-Apart | S | M G |
| BFIT-00159 | Prone T Raise | R | M Q G |
| BFIT-00160 | Bent-Knee Side Plank | S | M Q G |
| BFIT-00161 | Unloaded Pivot-and-Turn | S | M Q G |
| BFIT-00162 | Dumbbell Lateral Raise | S | M G |
| BFIT-00163 | Band Triceps Pressdown | T | G |
| BFIT-00164 | Athletic Stance Snap-Down | S | M Q G |
| BFIT-00165 | Small Two-Foot Jump-and-Stick | T | M Q G |
| BFIT-00166 | Run–Walk Intervals | C | Q G |
| BFIT-00167 | Quadruped Shoulder Tap | S | M Q G |
| BFIT-00168 | Quadruped Weight Shift | S | M Q G |
| BFIT-00169 | Two-Foot Pogos | T | Q G |
| BFIT-00170 | Step-Pattern Coordination | S | M Q G |
| BFIT-00171 | Supported Calf Stretch | S | M Q G |
| BFIT-00172 | Suitcase March | S | M Q G |
| BFIT-00173 | Standing Hip-Flexor Stretch | S | M Q G |
| BFIT-00174 | Standing Controlled March | S | M Q G |
| BFIT-00175 | Standing Supported Hamstring Curl | S | M Q G |
| BFIT-00176 | Easy Run | C | G |
| BFIT-00177 | Recovery Run | C | G |
| BFIT-00178 | Long Run | C | G |
| BFIT-00179 | Steady Run | C | G |
| BFIT-00180 | Tempo Run | C |  |
| BFIT-00181 | Cruise Intervals | C |  |
| BFIT-00182 | Progression Run | C | G |
| BFIT-00183 | Fartlek Run | C | G |
| BFIT-00184 | Running Intervals | C | G |
| BFIT-00185 | Running Ladder | C |  |
| BFIT-00186 | Strides | C | G |
| BFIT-00187 | Running Acceleration | T |  |
| BFIT-00188 | Hill Repeats | C |  |
| BFIT-00189 | Short Hill Sprint | T |  |
| BFIT-00190 | Ins and Outs | C |  |
| BFIT-00191 | Broken-Distance Repetitions | C |  |
| BFIT-00192 | Speed-Endurance Running | T | G |
| BFIT-00193 | Short-Lever Copenhagen Hold | T |  |
| BFIT-00195 | Single-Leg Straight-Knee Calf Isometric Hold | S |  |
| BFIT-00196 | Seated Bent-Knee Calf Isometric Hold | T |  |
| BFIT-00197 | Supported Bent-Knee Calf Isometric Hold | S |  |
| BFIT-00198 | Kickstand Romanian Deadlift | S |  |
| BFIT-00199 | Bodyweight Cossack Squat | S |  |
| BFIT-00200 | Landmine Cossack Squat | T |  |
| BFIT-00201 | Countermovement Vertical Jump | T |  |
| BFIT-00203 | A-March | S |  |
| BFIT-00204 | Straight-Leg Sprint Dribbles | T |  |
| BFIT-00205 | Flying Sprint | T |  |
| BFIT-00206 | Broad-Radius Curvilinear Sprint | T |  |
| BFIT-00207 | Progressive Sprint Build-Up | S |  |
| BFIT-00208 | Half-Kneeling Acceleration Start | T |  |
| BFIT-00209 | Sideways Acceleration Start | T |  |
| BFIT-00210 | Prone Push-Up Acceleration Start | T |  |
| BFIT-00211 | Supine Acceleration Start | T |  |
| BFIT-00212 | Supported Two-Leg Straight-Knee Calf Isometric Hold | S |  |
| BFIT-00213 | Accelerate-to-Stop Deceleration | T |  |
| BFIT-00214 | Planned 45-Degree Cut | T |  |
| BFIT-00215 | Planned 90-Degree Cut | T |  |
| BFIT-00216 | Partner Mirror Agility | T |  |
| BFIT-00217 | Partner Two-Gate Chase | T |  |
| BFIT-00218 | Random-Cue Two-Gate Response | T |  |
| BFIT-00219 | Rhythmic Skip | S |  |
| BFIT-00220 | Power Skip for Height | T |  |
| BFIT-00221 | Power Skip for Distance | T |  |
| BFIT-00222 | Forward Gallop | S |  |
| BFIT-00223 | Lateral Gallop | S |  |
| BFIT-00224 | One-Foot Penultimate Walk-through | T |  |
| BFIT-00225 | Two-Foot Penultimate Walk-through | T |  |
| BFIT-00226 | One-Foot Short-Approach Jump | T |  |
| BFIT-00227 | Two-Foot Short-Approach Jump | T |  |
| BFIT-00228 | Single-Leg Hop-and-Stick | T |  |
| BFIT-00229 | Active Overhead Reach | S |  |
| BFIT-00230 | Seated Chest Rotation | S |  |
| BFIT-00231 | Seated Knee Lift | S |  |
| BFIT-00232 | Foot Pressure Awareness | S |  |
| BFIT-00233 | Supported Wall Hand Pressure | S |  |
| BFIT-00234 | Supported Single-Leg Squat | S |  |
| BFIT-00235 | Supported Single-Leg Box Squat | S |  |
| BFIT-00236 | Assisted Pistol Squat | T |  |
| BFIT-00237 | Supported Pistol Squat Lowering | T |  |
| BFIT-00238 | Supported Pistol Bottom Hold | T |  |
| BFIT-00239 | Assisted Pistol Squat Stand-Up | T |  |
| BFIT-00240 | Pistol Squat | T |  |
| BFIT-00241 | Heel-Elevated Assisted Pistol Squat | T |  |
| BFIT-00242 | Counterbalance Pistol Squat | T |  |
| BFIT-00243 | Supported Single-Leg Squat with Bent Free Knee | S |  |
| BFIT-00244 | Supported Standing Straight-Leg Lift | S |  |
Representative priorities: 00008/00026/00133 dumbbell pressing need safe load entry/unload; 00021/00025 rack setup and failed rep exit; 00019/00020/00077/00196 actual model/lock/platform instructions, staff orientation; 00039/00063/00094 secure bar and controlled step-down; 00061/00119/00120/00153/00154/00156/00163 approved anchors and tension release; 00009/00084/00096 overhead/head-down/unstable support; 00097/00205/00206/00213–00228 clear run-out, safe abort, landing and prior readiness. Prior generic safety instruction is insufficient alone, but several entries have appropriate normal finish in steps: 00006, 00052, 00086, 00127, 00148, 00205, 00224, new 00234–00244. Preserve them. A reviewer should judge exact setup and skill demands, not length or advanced label alone.

## 4. Targeted variant work queue
Source-grounded proposals, not approvals; no new ID invented. All candidate IDs exist at pinned main. Check aliases and Source Intake before creating new rows.
| Resource / prescribed route | Candidate or gap |
|---|---|
| Glutes machine hip thrust (Nautilus demo) | Separate from dumbbell 00043; machine type/lock/release exact reference needed; no exact canonical named machine hip thrust. |
| Glutes floor bridge | 00058 bodyweight, 00131 dumbbell; use separate setup and reviewed loading/exit. |
| Glutes chair, supported split, supported reverse | 00150, 00130, supported reverse distinct from dumbbell reverse 00044; use exact hand-support variant. |
| Glutes abduction / side-lying raise | 00064; side-lying straight-leg raise distinct from bent-knee clamshell 00040; check alias. |
| Glutes leg press / goblet / RDL | 00077, 00001, 00099; leg press explicitly distinguishes 45-degree sled and seated stack demos; review equipment-specific variants and release. |
| Glutes pull-through / kickback / hands-and-knees hip extension | No exact named canonical entries found; review low cable rope, ankle cuff/tension release, bent-knee posterior hip extension, not lateral fire hydrant. |
| Weekend wall, incline, floor push-up | 00152, 00002, 00092; feet-elevated harder route needs exact setup/exit. |
| Weekend split squat/stand, bridge | 00130/00109/00150, 00058; staggered-foot bridge and supported/loaded backpack variation separately reviewed. |
| Weekend backpack row and plank | 00045 related supported row, not backpack exact; 00160 bent-knee side plank; straight-leg staggered side plank needs exact context. Preserve explicit non-equivalence to pulling exercise. |
| Weekend gym row/chest press/RDL | 00135, 00104 (chest-supported machine variant check), 00037, 00099, 00028 related wall-touch hinge. |
| Weekend nine stations | 00144 brisk march; 00149 related side steps; 00105 related alternating punches; step jacks/heel digs/back taps/cross-body knee drive exact review; 00053 fast feet is in-out steps vs short in-place steps; station 9 user's pick is same reviewed selected station, not invented exercise. Keep walking/bike/swim optional effort, pool competence and appropriate activity guidance; do not force nine new records if exact structured variants suffice. |
| Weekend ankle rock/stretch | 00126,00171; preserve assigned support. |
| Mobility 18 mappings | See continuation document: six related variant families plus unilateral in/out distinction; preserve local precise instructions until exact canonical setup. |
| 50+ eleven mobility occurrences | See continuation doc: five linked using four IDs, six unlinked; supported split stance, toe raise, chest/arm opening, short forward step variants, preserve seated and supported context. |
| Push-Up / Pull-Up | Exact variants for wall/incline/floor, knee-supported/slow lowering, feet/band assisted, slow lower/dead-hang as applicable; secure support, separate assistance and safe exits. |
| Pistol | 11 new written-approved rows, 16 literal IDs in reference snapshot; six optional withheld; no expansion without decision. Retain 23 exact search URL occurrences and unvetted label. |
| Foundation / Athleticism / Gamer Fit / Run Strong / Conditioning | Literal IDs exist, but exhaustive generated variation and media-specific semantic mapping still pending. Enumerate all actual program options, alternate routes, exports, samples and timed stations; canonical ID + setup or reviewed variant. No blanket linking by similar label. |
Existing directly credited Glutes and Weekend demonstrations should remain unless actual review finds mismatch; 10 literal YouTube links in Glutes and five in Weekend plus other sources, no playback verified. The new schema must maintain separate reviewed written, reviewed exact demonstration, external search states, validate URLs, and keep optional searches separately accessible without losing workout progress. Guide Link Map's legacy links require reconciliation, not deletion of valid redirects.

## 5. Reproducible independent audit tests
Audit-only file docs/audit/bfit-safety-adversarial.cjs now committed. Run with Node in checkout of exact source or equivalent isolated source reader. It was independently executed against pinned main: 0/11 passed, 11 intended invariant failures reproduced, no execution errors. This is not 11 unique defect IDs; several probes cover same shared issue. Existing 256 named tests passed, plus prior schedule/route/50+ sweeps as separately recorded. Baseline intentionally red, do not wire to production CI or falsely report success. For post-fix verification, fixtures must use actual new transaction/session APIs (e.g. Mobility per-item API has no session argument; Glutes currently free-text note must become structured symptom event, not require text mining). Update harness adapters only for changed interfaces; keep independent expected invariant and add actual browser end-to-end tests; if fixture breaks report execution error, not pass. All A01–A34 remain required, plus A35 Glutes symptom vs voluntary finish/ordinary fatigue/recovery/legacy notes (structured event), A36 all generated/printed variants and exact canonical transport. Existing human and technical review remain explicit release gates. No source modification until owner review.

## 6. Decisions for owner (consolidated, avoid re-asking approved topics)
Already approved: pain/referral general direction, optional exercise-specific external search and written-only where sufficient, Pistol specific coaching defaults and symptom-free certificate exception, three older milestone acknowledgement screens. Do not change those.
D1 Return and scope: approve recommended current-session stop, affected hold, broad systemic/unclear/emergency hold; professional consultation and advice consistent with return, current safe status, conservative recheck; ordinary recovery separate. Decide whether minimal same-origin broad hold shared across personalized guides or isolated with entry warnings (recommend minimal shared broad hold only, no cross-device/private medical data; privacy and clinical review).
D2 Persistence and history: approve append/correction audit, no self-clear of confirmed symptom event, fail-closed legacy conflicts, actual partial work without credit and prior valid historical achievements preserved; no new clinical data. No claim that local storage protects against intentional deletion or other devices.
D3 Reference/editorial and release: approve triage and exact-variant approach; independent qualified reviewer for technical written sufficiency and exact demos, withhold affected route if insufficient; do not force videos; legal/insurance/clinical review disposition and human/device review. Pistol previously granted human-review deferral is specific, not universal. Approve implementation only, publication separate. Urgent confirmed P0 should be addressed first rather than awaiting all routine editorial work; any proposed safety hotfix still requires targeted independent verification and explicit release approval. 
## 7. Two-pass plan
Preflight (this handoff): main pin, four prior audit docs + this plan, 242 instruction/readiness reviews and structural triage, nine-field Master match, executable baseline red probes; unresolved exact generator/media/physical instruction semantic audit and live/browser/clinical/legal/human checks listed, not silently closed. PR branch behind main; rebase/merge current main before edits and inspect changed paths. No production changes.
Pass 1: W1/W2 first with failing test fixtures, shared safety contract and resource-specific changes; urgent blockers prioritized, no dose redesign. W3/W4 schema and canonical editorial work; review each exact variant; W5 copy and manual logs/exports. Maintain decision register with alternatives, owner/reviewer and evidence type. Code, approved Master updates, migration, tests staged coherently; no automatic publication. 
Pass 2: W6 fresh independent skeptical reviewer against A01–A36 plus current existing CI, real-browser concurrency, timers, restore, mobile/keyboard/assistive tech, exact generated/print/offline reference parity, human beginner and qualified coach/technical reviews, clinician/legal/insurance disposition, deployment/rollback. Reproduction and re-verification of all critical defects required, no blanket signoff on previous CI. If gate fails, fix/retest; minimum two passes not guarantee. Prioritization and queue categories are assistant proposals, not owner approvals. Monthly audit uses canonical safety policy and updated coverage/tests, no automatic release.


## Latest-main reconciliation at handoff close
Main advanced to 8d9beaba75be33bc098f7371b221cee02530cdfe during work. Compared against pinned source 22fe8af6ff4f99d803d0fcbeee1fa5e565615c1c: only docs/BFIT-PROGRAMMING-EVIDENCE.md changed (December monthly evidence checkpoint). Read added checkpoint; it keeps existing U01–U08/doses, explicitly separates universal safety workstream, and proposes optional Athleticism taxonomy/measurement work subject to approval. Consistent with this handoff; no source/runtime or catalog changes, no rerun needed for unchanged code. Rebase on newest main before implementation. PR diff verified to contain only audit documentation and standalone audit test file, not production code. Monthly evidence checkpoint is not a safety signoff.
