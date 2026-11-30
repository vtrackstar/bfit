# BFit human language and teaching standard

Owner feedback, November 30, 2026. Companion to [BFit editorial and release standard](../BFIT_EDITORIAL_STANDARD.md). Applies to every new or revised public resource, including generated messages and exercise data. This document records the requested standard and the proposed implementation backlog; it is not evidence that the backlog has been implemented.

## What the owner means by AI-sounding language

The owner's example is the existing coaching sentence "The coaching examples below use fictional client records." Preferred: "The examples below show sample client records." The issue is unnecessary formality in an ordinary customer interaction, not a factual error or a claim that a specific author is AI. Clearly identify sample data once; never imply sample records are actual clients.

Use the voice of an experienced coach speaking to someone face to face. Teach fitness the way a knowledgeable car-store employee explains an unfamiliar part to a customer who knows little about cars: explain what matters now, use words the customer knows, introduce useful technical terms when they first need them, and offer more detail when it helps. Car analogies are optional, not a required theme.

## Permanent editorial rules

1. Use everyday words for ordinary concepts; avoid academic, clinical, bureaucratic and software-development vocabulary unless the precise term matters.
2. Prefer direct affirmative explanations and observable actions. Remove formulaic "this is X, not Y" contrasts and unsolicited reassurances when they add nothing. Retain distinctions that change safety, choices, scientific interpretation, privacy or eligibility.
3. Speak directly to the person ("you"); use the coach's first-person voice where natural. Avoid impersonal "the reader," canned encouragement and repetitive rhetorical patterns.
4. Teach useful technical vocabulary in context, with an immediate simple definition and optional glossary link. Retain hypertrophy, eccentric, concentric, isometric, dead hang, ROM, hip rotation, aerobic capacity, progressive overload, BMR/TDEE, RPE/RIR, threshold and other terms worth learning. Do not conflate different meanings of effort, exercises or clinical terms.
5. Introduce sample data, example workouts and illustrative figures accurately once at the appropriate location. Keep meaningful source/measurement limitations close to the claim; no invented client results or misleading portrayal of real data.
6. Explain research as what researchers asked participants to do, what happened, who was studied and what it means for this situation. Preserve effect, population, uncertainty, evidence boundaries and citations; do not turn observations into causal claims.
7. Keep internal terminology in internal docs. Public copy should explain available features, actions, workout adjustments and saving progress. Error messages state what happened, what to do next, and what happened to existing data if verified.
8. Review headings, labels, dropdowns, validation, timers, workout feedback, chart captions, tooltips, search text, certificates, print/download content, accessible labels and strings rendered from code or catalog data, not just static paragraphs.
9. Preserve meaningful medical cautions, referral advice, emergency instructions, restrictions, contraindications, eligibility and screening semantics, workout doses, units, progress rules, privacy, scope and evidence limitations. Never imply comfort alone constitutes clearance, related exercises are identical, or an estimate is a measurement. Do not make promises about future features, progress safety or outcomes unless supported.
10. Read each passage aloud: Would a coach say it? Would a beginner understand it? Is the technical word worth learning here? Can it be simpler without changing meaning? Keep already-natural wording; do not rewrite for the sake of rewriting.

## Review triggers (not a ban list)

| Review | Prefer when accurate |
|---|---|
| fictional | sample, example |
| illustrative | example, sample |
| individualized | personalized, built around you |
| prescribed | planned, listed, scheduled (retain clinical prescription where applicable) |
| exposure | practice, gradually building up |
| execution | technique |
| protocol | steps, testing method |
| modality | activity |
| provocation | pain, irritation |
| intolerance | discomfort (when equivalent) |
| subsequent / prior to / following completion | next / before / after you finish |
| utilize | use |
| adherence | consistency |
| intervention | training program (or specific treatment) |
| appropriate | safe, suitable, comfortable (not interchangeable) |
| intended | planned, meant |
| equivalent | similar only if similarity is accurate; explain differences |
| the reader | you |
| in this release | currently available, available yet |
| scope | what this guide/certification covers |
| data persistence / export | saving progress / download history |

## Consolidated change checklist (proposed)

Baseline audited: main 9d08f5cf2d979bf7745e9f9d20fed4517c4de7e1. All items below are pending implementation and verification. Exact wording is a starting point: inspect context, preserve safety and factual meaning, and document actual replacements. No blanket find/replace.

| Area | Current examples / issue | Proposed change |
|---|---|---|
| Coaching | Fictional client records; kind of information we can review together; general nutrition information into practice; NASM nutrition coaching scope | Sample client records; here's some information we'd review together; eating habits that fit your day; what my nutrition certification covers. Personalize training language; clarify food log/meal planner; disclose sample status once. |
| Foundation | Illustrative gym example; workout prescription; professional assessment; weekly set budget; prescribed set; intended range; individualized plan | Sample gym workout; set that counts toward your workout; get persistent pain checked; spread planned sets across the week; next listed set; range of motion you're aiming for; plan built around you. Review calculator, glossary, equipment alternatives and generated advice. Preserve distinctions between alternatives and dietary restrictions. |
| Understanding Macros | Illustrative product/partial yogurt label; estimated daily energy number; universal minimum or optimal target; inherited food values | Sample product/label; daily calorie estimate; explain differing needs and reference intake purpose; approximate food values and honest verification limits. Keep label arithmetic, food provenance, nutrition scope and non-prescriptive examples. Review plate, meal, calculator and feedback strings. |
| Conditioning | Illustrative stationary-bike example; fictional readings; unchanged bike setting; choose the purpose; if tolerated; readiness; output incomparable; in this release; universal prescriptions | Stationary-bike example; sample readings; same resistance; what are you trying to improve; if comfortable where medically appropriate; explain readiness in practical terms; changing machines/routes makes comparisons harder; available workouts; sample weeks. Simplify conceptual graphs, effort and energy-system explanations, training records, evidence and chart labels. Preserve safety and distinction between hypothetical and measured values. |
| Build Your Conditioning | Research and scope; not sure/not appropriate; readiness/recovery; suggested workout and clearance | Research behind this plan; clearer answer labels without collapsing screening meanings; explain how training/recovery determines difficulty. Keep clearance, restrictions, thresholds and decision logic unchanged. |
| Run Strong | For the reader; pace exposure; event-relevant speed; intended quality; current readiness; prescribed speed; consistent execution | If you're just getting started; practice a particular pace; practice race speed; maintain pace and form; what you're ready for today; planned speed; consistent technique. Teach threshold/tempo/fartlek/VO2 max/cadence in context. |
| Athleticism | Appropriate entry; total exposure; prescribed muscular effort; conservative Wednesday; W1 familiarization; suitable variable; protocol; hamstring exposure | Where to start; weekly workload including sport; build tension then hold for the listed time; keep Wednesday lighter for Friday's sprints; get familiar in week 1; change one thing at a time; same testing method (preserve setup details); hamstring work. Review all workout-data notes, counting rules and test labels. |
| Gamer Fit | Readers who want; frequent exposure for each region; intended challenge; optional skill exposure; already conditioned readers; individualized; exact replacement | Address the person; train each muscle group less often; this version feels too easy; optional skill practice; people already prepared for demanding work; workouts built around you; explain loading differences. Review all 43 chapters, six program tables, exercise cards, evidence summaries and reader-note messages. Retrieve large HTML via Git blob if normal contents response is empty. |
| Mobility | Individualized professional guidance; symptomatic instability; recurrent dislocations; rehabilitation program | Natural healthcare referral; explain joints giving way or causing symptoms; repeated dislocations; explain rehab while retaining medical scope. Keep active/passive mobility, rotation, end-range strength and CARs. |
| Build Your Mobility | Paused due to reported symptoms; related movement, not exact demonstration; strength-oriented practice; assigned side; appropriate guidance | Explain why routine paused; video shows similar movement, follow your version; strength-building exercises; complete reps on one side; appropriate healthcare advice. Review progress and adjustment messages. Avoid unsupported video availability promises. |
| Fitness After 50 | Appropriate support; possible adaptation; training volumes; physical function; intervention | Sturdy support; how muscles may change with training; amounts of strength training; everyday movement; what the study's training program did. Preserve scientific outcomes and supervision/medical cautions. |
| Weekend Warrior | Your log is selected; Choose Copy on your device | Your workout log is ready to copy (preserve fallback instructions). Review schedule, missed sessions, substitutions and next-workout messages; retain existing natural copy. |
| Build Your Glutes | Replace similar leg exercises rather than adding both days on top | If you already train legs, replace similar exercises with this plan. Preserve replace-not-stack guidance; review alternatives, weight changes and feedback only as needed. |
| First Push-Up | Actual lowering surface; self-recorded milestone; supporting sets; invalid or unsupported backup | Different surface used for lowering; first floor push-up you recorded; check which raised surface to use for remaining sets; couldn't open this backup. Keep current data unchanged only if verified; preserve pain, effort and certificate rules. |
| First Pull-Up | Tutorial covers progressions; practice paused due to pain or uncertainty; unsupported backup | Video shows ways to work toward a pull-up; explain pause and next step; couldn't open backup. Preserve dead-hang teaching, assistance, pain gates and saved state. |
| First 5K | Equivalent splits are arithmetic; prescribed time limit; personal milestone certificate; gradual exposure; adaptive rules | Times at average pace, explicitly not pace targets or predictions; workout time limit; BFit completion certificate (personal, not official race result); gradually build running; explain coaching choices and evidence limits. Preserve timer/logging requirements and calculations. |
| Exercise Library | Pubic-area provocation; exact alias; progression equipment; entry-level first-day; wrist/knee intolerance; alternate as prescribed; appropriate plates | Stop if groin/pubic bone pain; explain march vs walk; name a next resistance option when appropriate; start with easier version; wrist/knee discomfort; follow workout sides; suitable plates. Review canonical descriptions, safety, equipment and alternatives. Reconcile master, approved feed, catalog and embedded copies without changing IDs or approval status. |
| Hub/shared interface | Modality, initialize assessment, progression criteria, reassessment, prescribed workout, insufficient readiness, unsupported file, data persistence, export history | Choose activity, find starting point, when ready to move up, check progress, your workout, start easier if appropriate, couldn't open file, saving progress, download history. Proposed conventions; confirm actual occurrences before editing. Review glossary, 404, printable workout record, downloads and accessible UI. |

## Implementation and release gates

- Pass 1: complete contextual editorial review and record actual changes by file and source field. Update permanent rules and examples; include dynamic strings and catalog content. Preserve pricing ($199/$499), form links, navigation, layout, exercise IDs, training math, storage keys and algorithms. For catalog edits, use the authorized active master and approved-only feed, verify row/field identity and readback before regenerating website snapshots. If access is unavailable, record the blocker rather than creating conflicting copies.
- Pass 2: inspect actual diff and affected rendered states; test labels, accessibility, mobile layout, links, persistence, workout/certificate calculations, exports and all regression workflows at exact head. Update wording-sensitive assertions to test intent without weakening safety. Merge only after release gates pass. Verify Pages production revision and live content separately. Record human-reader, physical-device and external resource checks honestly.
- Keep a durable ledger: baseline, branch/PR, changed paths, before/after examples, what remains, test run IDs and results, merge/deploy status, rollback parent and limitations. Future work reads this file and the main editorial standard before editing.
