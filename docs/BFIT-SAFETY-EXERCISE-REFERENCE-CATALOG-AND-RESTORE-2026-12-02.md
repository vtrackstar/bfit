# BFit safety and exercise reference re-audit — continuation, 2026-12-02
Pinned main 22fe8af6ff4f99d803d0fcbeee1fa5e565615c1c; source unchanged at start. Documentation only on PR #57. Complements prior REAUDIT document; findings here supersede inconsistent earlier estimates. No changes to programming, Drive or live site.

## Further independent adversarial tests
- SAF-018 (P0, reproduced in actual validators and simulated controller): Push-Up fresh state + pauseContext={source:"setup",answer:"yes"} with plan.paused=false is accepted by validState(); Pull-Up fresh state + advance(state,{pain:"yes"}) then paused=false is accepted by valid(), despite pauseReason="symptoms". These are intentionally contradictory synthetic snapshots representing corruption/legacy inconsistency, not proof that ordinary single-tab user actions construct them. On restore, reject or conservatively preserve unresolved holds and actual history; explicit auditable return events, never infer return from a flag. Do not claim protection against arbitrary intentional storage tampering.
- SAF-019 (P0, reproduced): First 5K actual simulated controller: normal intake, normal pre-check creates active session. Construct contradictory persisted snapshot by setting state.paused=true, pauseReason="urgent", safetyAcknowledged=false while retaining active session. Reload accepts state; workout panel remains visible. Click Start, advance simulated clock five seconds: timer starts, fails no-timer/no-advance assertion. validateSnapshot lines 8–24 does not reject paused+active, nextPanel line 64 prioritizes active/pending, start handler does not check hold. Treat active/pending as interrupted and retain actual work, block all workout starts and timer ticks; show emergency/referral action ahead of active state. Test local reload, import, direct actions, stale tabs, contradictory return flags, and legitimate pending historical logs. This is a synthetic restore conflict, not a demonstrated normal-form path.
- SAF-020 (P1, source review): Pistol new-user symptomatic intake at guide-preview.js:74 shows referral only after Preview, and attempts full build() requiring other inputs to save paused routine. Current profile case reports immediately on submit. Ensure a symptom report can be recorded independently of unrelated equipment/ability fields and an incomplete plan; no exercise preview on unresolved hold. Explain consequences and acknowledgement consistently; distinguish pre-submission correction vs confirmed event.
- SAF-021 (P1, editorial): central catalog generic safety text appears verbatim in 158/242 records. It says stop if pain or loss of control changes movement; this can imply continuing pain until mechanics change. 32 use placeholder equipment "See setup instructions"; some steps supply suitable equipment, others need details. 37 common mistakes blank. 11 explicitly label Safe exit (all new Pistol records); other records may contain good finish/exit in steps. These counts overlap; not a count of unsafe movements or a semantic sufficiency score. Central shared concise symptom policy + per-exercise concrete setup and exit is preferable to 242 repetitions of legal text.
- SAF-022 (P1, reference variation): Build Mobility actual 18 reference mappings/16 distinct IDs include related-not-exact wall-touch hinge to bodyweight hinge, lateral-strength and side-shift to supported lateral lunge, hand/fingertip practice to hand open-and-close, bodyweight hinge-strength to dumbbell RDL, repeated supported knee-strength to alternating standing march, separate unilateral hip in/out to combined seated rotation. Existing guide acknowledges distinctions; preserve precise local cues. Create exact variants or structured variant/overrides where sufficient; don't falsely present related library entry as exact. All 18 mapping keys reviewed from source, not all levels physically verified.
- SAF-023 (P1, reference coverage): Keep Moving latest mobilityMoves 11 occurrences across seated (4), supported (3), whole (4), five linked occurrences using four IDs; six unlinked occurrences (seated arm opening/toe raises, supported split-stance and seated chest opening, whole arm opening/short forward step). Ankle rock links broader Ankle Circles and Rocks; calf raise and overhead reach require supported/seated context. Resolve exact variants or canonical structured setup metadata before signoff; existing local wording and fall screening retained.
- SAF-024 (P1, milestone variant): catalog contains wall/incline/floor push-up and machine-assisted/full pull-up, not exact named knee-supported push-up, slow lowering at prescribed support height, foot-assisted/band-assisted pull-up, or pull-up negative/dead-hang preparation. New guide-specific written routes do not imply canonical exact reference approved. Verify via full aliases and source intake, reuse appropriate canonical entries/variants or add reviewed ones; no fabricated IDs. Keep existing safe equipment guidance and reviewed media.
- SAF-025 (P2, governance): Living Master Guide Link Map sample first 7 entries uses legacy chatgpt.site deep links rather than current GitHub Pages. Some legacy crosswalks explicitly note non-equivalent movements (e.g. calf raise machine vs standing; carry vs farmer). Do not mass rewrite from title alone; reconcile approved canonical links/legacy aliases and current deployed deep links.

## Master synchronization readback (read-only)
Living Master (New Account) id 1xtxh9ey80FL0rFEi7dCHTfapFa2f7BHZhK-BsDiMuqM, Canonical Catalog A1:X245. 244 ID rows, 242 Approved publication status, 2 not approved (BFIT-00194 Long-Lever Copenhagen Hold, BFIT-00202 Paused Squat Jump) excluded from public catalog. All 242 public IDs present in master. Exact trimmed comparison: name, equipment, purpose, steps, cues, mistakes, easier, harder, safety all zero mismatches across 242. All 11 new Pistol rows are Approved with "Written instructions approved; media unverified" and "No vetted demo yet". Master and repository synchronized for these nine fields, not full metadata equivalence (search/source fields, private approved companion and public rendered feed remain separately verified). No Drive writes. Earlier report of Draft was historical, no longer true. The 37 blank mistakes exist in both master/public and must be edited through approved workflow.

## Full-catalog screening register
Every row enumerated against pinned catalog. Flags: M=blank common mistakes; Q=placeholder equipment field; G=exact generic safety sentence; X=explicit Safe exit phrase (not proof adequacy); Y=search URL present in raw JSON (validator strips it); T=targeted qualitative source review noted. No flag does not mean pass. Prior independent review of 11 Pistol written records retained, human testing deferred; not automatically re-approved. Prior structural check all IDs and 9 fields confirmed in Master. Each row requires semantic review and signoff as appropriate. Risk review prioritize loaded lifts, overhead, hanging, anchors, machine movement, high speed/braking/landing, unstable or unsupported balance and unusual setups; avoid blanket video mandates. Existing explicit equipment and normal exit cues are preserved. Direct YouTube playback/permission status not verified.
| ID | Name | Flags | Review note |
|---|---|---|---|
| BFIT-00001 | Goblet Squat | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00002 | Incline Push-Up | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00003 | Standing Calf Raise | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00004 | Dead Bug | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00005 | Pallof Press | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00006 | Suitcase Carry | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00007 | Adductor Rock-Back | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00008 | Dumbbell Floor Press | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00009 | Pike Push-Up | T | Head-down position: assess controlled exit to knees/floor, non-slip setup, visual sufficiency. |
| BFIT-00010 | Bird Dog | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00011 | Biceps Curl | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00012 | 90/90 Hip Lift-Off | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00013 | 90/90 Hip Switch | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00014 | A-Skip | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00015 | High Knees | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00016 | Ankle Circles and Rocks | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00017 | Arm Circles | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00018 | Shoulder CAR | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00019 | Machine-Assisted Pull-Up | T | Machine entry/exit depends on model; preserve staff instruction and platform-specific precautions. |
| BFIT-00020 | Machine-Assisted Dip | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00021 | Barbell Back Squat | G, T | Rack safeties named but failed-rep exit not explained; review spotting, unrack/rerack and equipment-specific emergency exit. |
| BFIT-00022 | Barbell Bent-Over Row | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00023 | Dumbbell Bent-Over Row | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00024 | Bear Crawl | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00025 | Barbell Bench Press | G, T | Normal rerack described; failed-rep handling and safety-stop/spotter setup need explicit reviewed route. |
| BFIT-00026 | Dumbbell Bench Press | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00027 | Dumbbell Reverse Fly | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00028 | Bodyweight Hip Hinge | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00029 | Bodyweight Squat | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00030 | Squat Jump | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00031 | Standing Broad Jump | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00032 | Burpees | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00033 | Cable Rotation | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00034 | Cable Triceps Pressdown | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00035 | Standing Calf Raise Machine | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00036 | Cat-Cow Flow | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00037 | Chest Press Machine | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00038 | Child’s Pose with Reach-Through | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00039 | Chin-Up | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00040 | Clamshell | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00041 | Copenhagen Plank | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00042 | Dumbbell Curl to Press | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00043 | Dumbbell Hip Thrust | T | Stable bench and weight grip described; add safe unloading/getting off bench. |
| BFIT-00044 | Dumbbell Reverse Lunge | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00045 | Supported One-Arm Dumbbell Row | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00046 | Dumbbell Overhead Press | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00047 | Conventional Barbell Deadlift | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00048 | Trap-Bar Deadlift | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00049 | Deep Squat Rock | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00050 | Easy Walk Reset | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00051 | Elbow and Forearm CARs | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00052 | Farmer Carry | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00053 | Fast Feet | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00054 | Fire Hydrant | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00055 | Floor or Seated Breathing Reset | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00056 | Foam Roller Reset | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00057 | Full-Body Integration Flow | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00058 | Glute Bridge | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00059 | Glute Bridge Marching | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00060 | Sliding Leg Curl | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00061 | Nordic Hamstring Curl | G, T | Advanced anchor/catch risk: verify equipment, assistance and safe controlled return; reviewed demo if written insufficient. |
| BFIT-00062 | Hand Open-and-Close | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00063 | Hanging Knee Raise | G, T | Secure bar described; no safe mounting/dismount or grip-loss route in steps/cues/safety. |
| BFIT-00064 | Hip Abduction Machine | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00065 | Hip Adduction Machine | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00066 | Standing Hip CAR | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00067 | Quadruped Hip CAR | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00068 | Inchworm | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00069 | Two-Foot Jump Rope Bounce | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00070 | Seated Knee CAR | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00071 | Lat Pulldown | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00072 | Lateral Bound | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00073 | Supported Lateral Lunge | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00074 | Dumbbell Lateral Lunge | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00075 | Lateral Shuffle | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00076 | Leg Extension | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00077 | Leg Press | T | Preserve machine safety-stop and staff instruction; review exact machine exit. |
| BFIT-00078 | Med Ball Rotational Throw | G, T | Clarify rebound/catch/partner and safe stop; reviewed setup demonstration if necessary. |
| BFIT-00079 | Mountain Climbers | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00080 | Gentle Neck Rotation | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00081 | Chin Tuck | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00082 | Gentle Neck Half-Circle | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00083 | Barbell Overhead Press | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00084 | Single-Arm Dumbbell Overhead Squat | T | Normal exit described; assess loss-of-balance and overhead weight control; technical review. |
| BFIT-00085 | Pelvic Tilt | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00086 | Forearm Plank | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00087 | Plank Shoulder Taps | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00088 | Prone Y Raise | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00089 | Pulse Squat to Frog Squat | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00090 | Punches to Squat Combo | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00091 | Plank Jack | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00092 | Push-Up | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00093 | Wide-Grip Push-Up | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00094 | Pull-Up | G, T | Secure bar and dead-hang movement described; safe step-down and failure exit missing. |
| BFIT-00095 | Supported Hip Airplane | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00096 | Renegade Row | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00097 | Repeat Sprint Intervals | G, T | Near-maximal sprint; short description lacks surface, progressive warm-up, run-out and safe slowing; route review. |
| BFIT-00098 | Reverse Snow Angel | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00099 | Dumbbell Romanian Deadlift | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00100 | Barbell Romanian Deadlift | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00101 | Russian Twists | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00102 | Scapular Circle | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00103 | Seated Leg Curl | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00104 | Seated Row Machine | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00105 | Shadowboxing | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00106 | Shoulder Press Machine | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00107 | Single-Leg Glute Bridge | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00108 | Single-Leg Romanian Deadlift | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00109 | Split Squat | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00110 | Squat Thrust | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00111 | Squat to Alternating Reverse Lunge | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00112 | Squat to Press | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00113 | Squat-to-Reach | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00114 | Squat to Upright Row | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00115 | Steady-State Cardio | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00116 | Step-Up | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00117 | Sumo Squat | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00118 | Superman | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00119 | Inverted Table Row | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00120 | Anchored Towel Row | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00121 | Side-Lying Open Book | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00122 | Toe Flexion and Extension | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00123 | Bench Dip | G, T | Bench setup/security and safe foot-supported exit absent; review suitability and alternative. |
| BFIT-00124 | Walking Hamstring Sweep | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00125 | Walking Lunge | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00126 | Knee-to-Wall Ankle Rock | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00127 | Wall Sit | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00128 | Wall Slide | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00129 | Wrist Circles and Flexion/Extension Flow | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00130 | Supported Split Squat | M, Q, G, T | Supported split squat lacks common mistakes and equipment is placeholder; used for Pistol specific deeper context. |
| BFIT-00131 | Dumbbell Glute Bridge | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00132 | Lying Leg Curl | Q, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00133 | Low-Incline Dumbbell Press | M, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00134 | Chest-Supported Dumbbell Row | M, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00135 | Seated Cable Row | M, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00136 | Neutral-Grip Lat Pulldown | M, Q, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00137 | Chest-Supported Reverse Fly | Q, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00138 | Seated Bent-Knee Calf Raise | M, Q, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00139 | Band Rotation | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00140 | Half-Kneeling Hip-Flexor Stretch | M, Q, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00141 | Supported Seated Hip Rotation | M, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00142 | Stationary Bike | M, Q, G, T | Mount/dismount referred to but no common mistakes; retain machine-specific guidance. |
| BFIT-00143 | Rowing Machine | M, G, T | Stroke sequence described; add safe stop, release handle/straps and dismount appropriate to model. |
| BFIT-00144 | Brisk Marching in Place | M, Q, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00145 | Low Alternating Step-Up | M, Q, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00146 | Battle Ropes | M, Q, G, T | Verify rope anchor, clear space and safe stopping; common mistakes blank. |
| BFIT-00147 | Elevated Plank Shoulder Taps | M, Q, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00148 | Farmer March | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00149 | Lateral Step-Touch | M, Q, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00150 | Sit-to-Stand | Q, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00151 | Supported Single-Leg Romanian Deadlift | M, Q, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00152 | Wall Push-Up | M, Q, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00153 | Anchored Band Row | M, G, T | Manufacturer-approved anchor/inspection noted; include tension release and common mistakes. |
| BFIT-00154 | Anchored Band Pulldown | M, G, T | Overhead anchor/inspection noted; add controlled tension release and safe exit. |
| BFIT-00155 | Heel Walkout | M, Q, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00156 | Anchored Band Leg Curl | M, G, T | Attachment instructions present; safe tension removal and cuff release require review. |
| BFIT-00157 | Supported Bent-Knee Standing Calf Raise | M, Q, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00158 | Band Pull-Apart | M, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00159 | Prone T Raise | M, Q, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00160 | Bent-Knee Side Plank | M, Q, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00161 | Unloaded Pivot-and-Turn | M, Q, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00162 | Dumbbell Lateral Raise | M, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00163 | Band Triceps Pressdown | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00164 | Athletic Stance Snap-Down | M, Q, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00165 | Small Two-Foot Jump-and-Stick | M, Q, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00166 | Run–Walk Intervals | Q, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00167 | Quadruped Shoulder Tap | M, Q, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00168 | Quadruped Weight Shift | M, Q, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00169 | Two-Foot Pogos | Q, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00170 | Step-Pattern Coordination | M, Q, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00171 | Supported Calf Stretch | M, Q, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00172 | Suitcase March | M, Q, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00173 | Standing Hip-Flexor Stretch | M, Q, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00174 | Standing Controlled March | M, Q, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00175 | Standing Supported Hamstring Curl | M, Q, G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00176 | Easy Run | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00177 | Recovery Run | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00178 | Long Run | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00179 | Steady Run | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00180 | Tempo Run | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00181 | Cruise Intervals | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00182 | Progression Run | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00183 | Fartlek Run | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00184 | Running Intervals | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00185 | Running Ladder | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00186 | Strides | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00187 | Running Acceleration | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00188 | Hill Repeats | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00189 | Short Hill Sprint | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00190 | Ins and Outs | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00191 | Broken-Distance Repetitions | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00192 | Speed-Endurance Running | G | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00193 | Short-Lever Copenhagen Hold | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00195 | Single-Leg Straight-Knee Calf Isometric Hold | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00196 | Seated Bent-Knee Calf Isometric Hold | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00197 | Supported Bent-Knee Calf Isometric Hold | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00198 | Kickstand Romanian Deadlift | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00199 | Bodyweight Cossack Squat | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00200 | Landmine Cossack Squat | T | Secure landmine described; review unloading and exit for balance loss. |
| BFIT-00201 | Countermovement Vertical Jump | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00203 | A-March | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00204 | Straight-Leg Sprint Dribbles | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00205 | Flying Sprint | T | Good explicit safe deceleration/run-out and differentiated timing; preserve, add symptom standard. |
| BFIT-00206 | Broad-Radius Curvilinear Sprint | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00207 | Progressive Sprint Build-Up | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00208 | Half-Kneeling Acceleration Start | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00209 | Sideways Acceleration Start | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00210 | Prone Push-Up Acceleration Start | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00211 | Supine Acceleration Start | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00212 | Supported Two-Leg Straight-Knee Calf Isometric Hold | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00213 | Accelerate-to-Stop Deceleration | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00214 | Planned 45-Degree Cut | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00215 | Planned 90-Degree Cut | T | Preserve prior shallow-cut readiness; review controlled abort/run-out and visual instruction. |
| BFIT-00216 | Partner Mirror Agility | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00217 | Partner Two-Gate Chase | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00218 | Random-Cue Two-Gate Response | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00219 | Rhythmic Skip | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00220 | Power Skip for Height | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00221 | Power Skip for Distance | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00222 | Forward Gallop | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00223 | Lateral Gallop | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00224 | One-Foot Penultimate Walk-through | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00225 | Two-Foot Penultimate Walk-through | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00226 | One-Foot Short-Approach Jump | T | Prior landing readiness and safe zone present; confirm landing strategy and demonstration sufficiency. |
| BFIT-00227 | Two-Foot Short-Approach Jump | T | Preserve plant/landing and clearance; review safe abort and technical instruction. |
| BFIT-00228 | Single-Leg Hop-and-Stick | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00229 | Active Overhead Reach | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00230 | Seated Chest Rotation | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00231 | Seated Knee Lift | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00232 | Foot Pressure Awareness | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00233 | Supported Wall Hand Pressure | — | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00234 | Supported Single-Leg Squat | X, Y | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00235 | Supported Single-Leg Box Squat | X, Y | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00236 | Assisted Pistol Squat | X, Y | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00237 | Supported Pistol Squat Lowering | X, Y | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00238 | Supported Pistol Bottom Hold | X, Y | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00239 | Assisted Pistol Squat Stand-Up | X, Y | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00240 | Pistol Squat | X, Y | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00241 | Heel-Elevated Assisted Pistol Squat | X, Y | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00242 | Counterbalance Pistol Squat | X, Y | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00243 | Supported Single-Leg Squat with Bent Free Knee | X, Y | Pending semantic/editorial review; no automatic approval inferred. |
| BFIT-00244 | Supported Standing Straight-Leg Lift | X, Y | Pending semantic/editorial review; no automatic approval inferred. |

## Audit closure and blockers
Latest merged Pistol source and earlier five successful PR head workflows already verified in prior report. Public hub, Pistol and library URLs could not be opened via web or local requests (DNS unavailable in container); Chromium available locally but exact repo checkout cannot be transferred from current connector into browser environment. No independent real-browser/device, live deployment, direct video playback, all-variant semantic exercise review, human reviewer, clinical/legal/insurance verification claimed. Prior CI is separate evidence; no automated release or production changes. Add A31 contradictory persisted pause markers/paused+active or pending, A32 timer direct-start/restore cannot bypass urgent hold, A33 metadata approval/source-to-render crosswalk, A34 symptomatic new intake independent of incomplete unrelated fields. Preserve source baseline and prior findings. Two implementation passes still minimum, after explicit owner approval and audit disposition; no automatic publication.