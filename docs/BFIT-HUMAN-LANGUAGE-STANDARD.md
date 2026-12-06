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

Baseline audited: main 9d08f5cf2d979bf7745e9f9d20fed4517c4de7e1. This checklist records the proposed scope; see the dated implementation checkpoint below for completed work and remaining verification. Exact wording is a starting point: inspect context, preserve safety and factual meaning, and document actual replacements. No blanket find/replace.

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


## Pass 1 implementation checkpoint — November 30, 2026

Baseline: ce5b66f9640b16f79b5cf30f1f84830557a29b17. Branch: audit/human-language-standard-pass1. The targeted editorial implementation is saved for verification, not published. Changed all eight educational guides, all four training plans, three milestone guides, the hub, coaching, printable record, additional 50+ pages and shared Exercise Library (including glossary and UI). The 50+ progress page and 404 were reviewed and retained. Applied the sample-client-record wording and simplified technical-sounding language in instructions, charts, research explanations, feedback, labels and selected data-driven messages. Contextual substitutions retain medically significant screening, referral, race-result, estimate and evidence distinctions. Existing already-natural copy was retained. The first-pass inventory is a targeted source review, not a claim that every generated state, physical device or download was read end to end.

Catalog: 67 exact field edits across 57 exercises applied to both active master and approved feed; all edits read back. A final baseline comparison revealed 22 additional steps/cues differences whose origin was not established; all matched both active spreadsheets, so retained and documented separately. All eight public text fields checked across all 231 approved entries matched both sheets; 231 unique IDs, identical ordering and catalog/embedded JSON equality verified. Foundation and Gamer Fit copies updated where exact old values were found. See [field-level before/after record](human-language-exercise-edits.json). No additional writes needed for the 22 reconciled differences.

Changed source paths before this checkpoint:
- coaching/index.html
- docs/human-language-exercise-edits.json
- exercise-library/app.js
- exercise-library/catalog.json
- exercise-library/glossary.js
- exercise-library/index.html
- guides/50-plus/activities/index.html
- guides/50-plus/index.html
- guides/50-plus/plan/index.html
- guides/athleticism/index.html
- guides/build-your-conditioning/index.html
- guides/build-your-glutes/index.html
- guides/build-your-mobility/index.html
- guides/conditioning/index.html
- guides/foundation/index.html
- guides/gamer-fit/index.html
- guides/mobility/index.html
- guides/run-strong/index.html
- guides/understanding-macros/index.html
- guides/weekend-warrior/index.html
- index.html
- milestones/first-5k/index.html
- milestones/first-pull-up/index.html
- milestones/first-push-up/index.html
- resources/workout-record.html
- scripts/editorial-smoke.mjs

Pass 2: review exact diff, generated states, semantic safety and regression checks (including copy-sensitive assertions, library parity, downloadable records and responsive navigation); confirm publication only after successful tests. Native workbook execution, independent beginner and physical-device testing remain open unless independently verified. No production merge authorized solely by this checkpoint.


## Pass 1 implementation checkpoint
The targeted source-language pass is implemented on the audit branch, with 21 public HTML files revised, shared glossary and library interface updated, 67 approved exercise fields revised on 57 IDs and 22 earlier approved fields reconciled. The detailed [implementation ledger](ECOSYSTEM-CONSISTENCY-AUDIT-2026-11-29.md) and [exercise-field before/after inventory](human-language-exercise-edits.json) record the actual scope, readback results and residual limits. Pass 2 is required before production publication; not all generated states, downloads or independent reader/physical-device behavior have been verified.

## Owner-approved discovery and recommendation standard — 2026-12-03

Preserve the established homepage layout, cards, resource order, branding and main navigation. The homepage answers what BFit offers; the dedicated /start/ page answers which resource fits a visitor's interests. Consolidate redundant introductory collection links, recommendations and guide-combination advice there while retaining direct guide cards and meaningful cross-references inside resources. Four centered category links jump to readable sections on the same page; no mandatory questionnaire, assessment, account or training-state changes. Recommendations explain who a resource fits, what it offers and how it differs from related resources. Each new resource must update the discovery inventory, sitemap and journey tests as applicable. Use the actual destination and behavior to choose action wording. Preserve safety semantics, emergency access, data boundaries and programming doses. Explain reporting consequences before selection; never delay stopping exercise or obtaining urgent help for UI confirmation. Verify new and returning journeys, accessible focus, responsive layout and links independently before release.

## Coach Bryan identity and weekly support (December 6, 2026)
Use Coach Bryan for client-facing name references and signatures. Keep legal identities, addresses, IDs and citations accurate. Apply the [weekly program support standard](../technical/scaling/WEEKLY-PROGRAM-SUPPORT.md) to eligible paid programs; natural language, no false personal review, no unnecessary automation disclaimer. Verify rendered copy and delivery before making any storefront promise.


## Mandatory comprehensive final language gate — owner direction, December 6, 2026

Apply to each release and future material change, including small copy changes and provider configuration. This is part of the existing three-pass ECAS workflow, not another permanent parallel audit. Review affected content and downstream representations; do not repeat unchanged unrelated resources except when a shared change or contradiction requires it.

**Pass 1 — coach/customer comprehension.** Read the exact affected source and the generated customer-facing copy. Identify first-time visitor, returning reader, buyer, trainee, claimant and coaching prospect as applicable. Use the car-store/mechanic test: can a beginner explain what it is, why it matters, what they receive, what they do next and what happens if something goes wrong? Define useful fitness vocabulary in context. Read aloud; preserve natural Coach Bryan voice, actual scientific evidence and exercise distinctions. Avoid unexplained jargon, filler, unnecessary contrasts and defensive AI-sounding language. No arbitrary readability score substitutes for understanding.

**Pass 2 — actual journey and cross-channel reconciliation.** Inventory every affected client-facing surface and relevant state: Hub, storefront, Stripe product/checkout/confirmation, Forms (including conditional branches and validation), emails (purchase, inquiry, delivery, weekly, failure, cancellation and rewards), private delivered files, every generated workout screen and exercise instruction, tracker errors/statuses/safety/history/backup, print/download, offline/update/storage messages, accessibility names and empty states. Compare prices, eligibility, included service, required steps, timing, refund/cancellation, privacy, local storage vs sharing, actual support, reward credit and next action against the approved decision and implemented behavior. Do not introduce implied guarantees, unauthorized changes, medical clearance, extra work for rewards or unavailable features. Keep technical owner evidence separate from customer copy. Check actual rendered values, not only source strings; use representative mobile/desktop and independent reader review for material new experiences.

**Pass 3 — skeptical final release review.** Reopen the exact final generated artifacts and actual provider/hosted wording where accessible, test positive/negative paths and verify that all meaningful claims remain supported. Before Tiiny generation/upload and after hosting, check Hub/Tiiny/Stripe/forms/email/delivery consistency; repeat affected checks if the source or wording changes. No stale development labels on approved purchasable offers, but do not hide real unavailability or remove genuine safety/legal limitations. Keep private content private. No fabricated human approval or automated proofreading as a proxy for clinical, commercial or independent reader review.

For each affected surface record release ID, exact revision/version/hash, audience/state, source/actual rendered/provider evidence, issue, before/after, meaning/decision preserved, reviewer, applicable regression and PASS/FAIL/BLOCKED/NOT RUN/N/A (reason). Material contradictions or inaccessible mandatory evidence block the affected feature, not unrelated approved releases. Approval, implementation, actual verification and deployment are separate. Integrate findings into the existing ECAS record and daily ecosystem monitoring. This gate applies now; no claim that all current surfaces have passed.
