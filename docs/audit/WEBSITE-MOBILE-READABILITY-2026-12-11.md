# BFit website mobile content standard — 2026-12-11

Status: website-only candidate; not a release approval. Owner requested improved mobile readability and explicitly excluded the app.

## Editorial acceptance

Lead with the answer/action, then a simple explanation and a practical example when useful. Optional deeper science, citations and advanced examples may follow without hiding essential information. Do not force education before training. Use familiar words and define useful technical terms at first use. Use descriptive headings and 2–3 sentence paragraphs where practical. Aim for 20–45 words per paragraph, 15–30 per guide card (shorter is fine), 20–50 for introductory copy, 100–250 for a core learning unit and 3–5 concise takeaways. These are review prompts, not hard limits or claims of accessibility. Avoid repeating a concept unless needed to safely complete a task. Preserve coaching voice, exact training instructions, doses, stop/modify instructions, readiness rules, evidence limitations, links, navigation, legal terms and checkout eligibility. Never reduce font size to fit text. Keep essential information visible; use labeled optional disclosures sparingly. Provide textual equivalents for instructional visuals.

Evidence anchors to consult in every substantive pass: W3C COGA (https://www.w3.org/TR/coga-usable/), CDC Clear Communication Index (https://www.cdc.gov/ccindex/), Nielsen Norman Group (https://www.nngroup.com/articles/how-users-read-on-the-web/), GOV.UK details guidance (https://design-system.service.gov.uk/components/details/). Compare NHS Couch to 5K, Nike Running, Nerd Fitness, Fitness Blender and ACE reference structure; consider beginner forum reports as qualitative, nonrepresentative evidence. This document does not claim fresh external verification or usability testing.

## Batch 1: first impressions

Static HTML word estimate (excludes script, style, SVG, template and comments; includes collapsed content): Hub 1066 → 777; Getting Started 1013 → 813; Services 181 → 163. Total 2260 → 1753 (22.4% reduction). Exact generated app teaser and app-path article, scripts, styles, link targets and IDs retained. Existing commercial sequence wording preserved in substance; verify actual video-review scheduling and storefront purchase terms separately before any commerce change. No pricing, checkout, program status or app copy changes intended. Tiiny storefront generator and deployed artifact are out of this initial batch; verify deployed version before editing.

## App isolation and further work

This batch allows only index.html, start/index.html, services/index.html, this document, its test, the isolated CI workflow, and six text-only generator substitutions in scripts/sync-program-catalog.mjs (required for reproducible Hub and Services output). Do not modify app/, guides/, milestones/, exercise-library/, shared/, assets/, technical/ or config/bfit-app-guide.json; the existing source fingerprint includes those dependencies. Never bypass release checks or refresh evidence without observation. Subsequent guide work requires an isolated preview or website-only presentation path and a dependency review, including app Learn links, offline and saved-state compatibility. No app or shared content publication in this initiative until separately evaluated and authorized. Preserve all existing user data.

Prioritize actual entry routes first: Gamer Fit walkthrough, Run Strong example week, Conditioning example week, then linked legacy/deep chapters. Audit Mobility, Macros, 50+, Foundation, Athleticism and Your First rendered journeys. Evaluate storefront routes independently of the app release. Record baseline vs candidate visible words per task, paragraphs over 50 words, first useful action, time and clicks to find it, and comprehension of essential instructions. At 320/375/390/430 CSS pixels and desktop, check overflow, keyboard, zoom, focus, readable heading order, expandable content and touch targets. Use actual beginner and older reader teach-back where available; do not infer participant results. Run existing CI and exact-scope check, verify deployed content before marking published. Include website-only readability in existing quality review after separately confirming schedule scope.

## Current evidence and limitations

Source inspection and controlled replacements only. No physical-device, live Tiiny or hosted browser result claimed. Current candidate must pass existing checks before merge; review app fingerprint and current release coordination without changing any app files. No new spending.


## Batch 2: canonical source and actual visitor entry paths

Initial PR #141 workflow run 48828787878 failed the generated catalog check (Catalog drift: index.html); the storefront browsing job passed. Six copy substitutions in the canonical generator repair that discrepancy without changing paid-preview generation. Verified by independently evaluating the Hub and Services template substitutions and comparing exact resulting bytes to the branch pages. Added branch-specific CI and exact-scope checks; their final results are pending. App source fingerprint inputs remain outside the allowlist.

The first audit counted legacy guide content. Current Hub links actually lead to example-week pages or Gamer Fit walkthrough first. Revised static source inventory (all words / excluding details, paragraphs over 50 words):
- Athleticism example week: 5086 / 4869, 0.
- Foundation example week: 3966 / 3470, 0.
- Run Strong example week: 2959 / 2678, 1.
- Conditioning example week: 2682 / 2344, 0.
- Mobility example week: 2533 / 2311, 0.
- Keep Moving example week: 2424 / 2230, 1.
- Gamer Fit walkthrough: 2065 / 1590, 0.

These are source totals, not simultaneous visible text; scripts, styles, SVG, comments and templates excluded. Existing chapter and workout path controls may already hide content. The new findings shift the priority: assess actual entry route choice and visible decision load before touching long legacy reference books. Do not shorten already compact paragraphs merely to meet a quota. Athleticism and Foundation have substantial training tables and alternatives; retain complete prescriptions and show only selected-path information at once where a safe website-specific rendering is feasible. Run Strong: clarify first-run entry before zones, keep talk-test and intensity caveats. Conditioning: expose first example workout before theory for training intent. Gamer Fit walkthrough: preserve the three-book navigation, provide the practical movement/food/sleep action first, and defer full reference chapters. Mobility and 50+: keep accessible support options, movement instructions and safety guidance prominent. Test a direct workout path and a learn-first path separately.

## Storefront workstream: proposed copy architecture, not a deployed edit

Current tracked architecture: canonical catalog JSON and docs/paid-catalog-preview/index.html; split renderer and commercial packaging; closed single-file build; private direct-checkout overlay via scripts/build-live-storefront.mjs. The live source and verified payment-link map are not stored in the public repo. Public Tiiny retrieval failed again. Do not infer live content from the closed fixture or rebuild with fake links. The live overlay uses exact-string transformations and validates 28 distinct links and existing IDs; changes to upstream wording may invalidate that contract.

Suggested candidate structure by route:
- Home: one short value statement, four category cards, one coaching entry, video review entry. Each card shows duration, price/billing and one concrete benefit, without duplicate descriptive prose.
- Programs: select category, then compare individual goals in a concise list; show one selected program detail with Who it's for, What you'll receive, and a clear next action. Include duration, price, eligibility, delivery, refund and service limitations before payment. Keep comparison and return links intact.
- How it works: separate program purchase → questionnaire → delivery from video review schedule confirmation before payment and coaching inquiry → fit review before payment. The existing Hub/Services wording groups video reviews with program checkout; flag this pre-existing difference for reconciliation against current approved terms and deployed source before changing commercial claims. Do not change Stripe state, pricing, refunds or forms in a readability pass.
- Coaching: keep concise overview and tier comparison before optional example logs, nutrition explanation and full scope. No changes to the inquiry or ongoing service contract.

Illustrative program detail (not active checkout or a new service promise): “General fitness · 4 weeks · $39.99 one-time. A training plan for your goals, schedule and equipment. Includes a workout schedule, exercise instructions and guidance for adjusting your training. Follow the plan independently.” Add the exact approved program-specific eligibility, delivery/refund details and verified checkout action on the real candidate. Do not replace distinct program fit/choice content with one generic card.

Next gate: obtain exact owner-uploaded Tiiny source or matching reproducible private input without exposing payment secrets, review source and compare route-by-route, stage a separate commercial preview, run synthetic-only regression checks, verify all links and purchasing terms against owner-approved records, then verify live hosting separately. Do not deploy or edit shared guide files from this PR. Physical phone testing remains outstanding.


## December 11 — storefront progressive disclosure and website shortcut pass

Exact private storefront candidate: BFit-Storefront-Readability-Candidate.html, 180511 bytes, SHA-256 385dab0ce5b2a2aec69e2ffdc7a73dec3edd39bfe817806a683ac47986d224b2. Saved and independently retrieved with matching checksum in the established private Drive recovery folder. REVIEW ONLY; do not upload. 28 related-program disclosures and six additional secondary-content disclosures; all 36 offer keys, all href/target/rel combinations, original scripts, original CSS, existing IDs, terms/privacy/FAQ and coaching comparison/billing unchanged. Safety and eligibility remain visible; selection text with scope caveats stays visible. Terms/privacy/workbook and coaching deep links reveal their enclosing disclosures. 795 regression + 108 new assertions passed in Chromium offline at five widths (additional metrics at 320/390/1280). Default visible page words measured by browser innerText on fresh route load: home 149→149; program chooser 248→248; coaching 605→415; video 688→511; ordering 1164→365; median program detail 169.5→153.5; median CTA top relative to detail at 390px 924.5→846.5 px. No actual hosted, physical-device or independent reader test.

Nine exact website Start links now jump to existing learning sections or example-week/goal choices, validated against main source IDs. The shared reading router already supports chapters, section choices and deep-link disclosures; no new app route, extra intermediate page or duplicate workout/safety implementation. App-generated block preserved byte-for-byte. Original protected guide files not changed. Exact-head CI and hosted checks pending. The older app release fingerprint includes guides/; changes to these files must not be merged or disguised as app-neutral until the release isolation boundary is reviewed.

### Deferred guide copy candidate (not applied to protected sources)

The following plain-text edits have been matched exactly once to the reviewed main blobs; no markup, tables, prescriptions, safety controls, or script edits. They are a targeted first pass, not a claim that all chapters have been audited or that the text is published. Apply only in an explicitly isolated website rendering/release path or after compatibility review. 17 edits, 609→445 words in the changed spans. Maintain eligibility, safety, references and full education; compare rendered default content and actual reader comprehension before release.

```json
[
  {
    "path": "guides/foundation/example-week.html",
    "sourceBlob": "131a19290bc74ee846d105bd052fdfd94c7d0340",
    "before": "Think of your workouts as a weekly budget of sets. You can spread those sets across your training days. Two sets of a squat on each of two days make four weekly knee-dominant sets.",
    "after": "Spread your sets across the week. Two squat sets on two days make four weekly knee-dominant sets."
  },
  {
    "path": "guides/foundation/example-week.html",
    "sourceBlob": "131a19290bc74ee846d105bd052fdfd94c7d0340",
    "before": "Your quadriceps and glutes contribute, but not equally in every exercise. Presses overlap with triceps work, and rows overlap with biceps work. Record direct work separately from supporting work.",
    "after": "Muscles contribute differently across exercises. Presses also work the triceps; rows also work the biceps. Track direct and supporting work separately."
  },
  {
    "path": "guides/foundation/example-week.html",
    "sourceBlob": "131a19290bc74ee846d105bd052fdfd94c7d0340",
    "before": "Repetitions in reserve (RIR) means how many more controlled repetitions you think you could have performed. Start conservatively: if your set ends at eight reps and you think another three were possible, that is about three RIR. Beginners' estimates can be imperfect.",
    "after": "Reps in reserve (RIR) means how many more controlled reps you think you could do. If you finish eight reps with about three left, that is 3 RIR. Start conservatively; beginners may misjudge it."
  },
  {
    "path": "guides/athleticism/example-week.html",
    "sourceBlob": "166ee45bb720de617cbd1089678fbe8b263c308f",
    "before": "Acceleration is the change in speed. An athlete starting from rest must increase speed before reaching an upright fast-running rhythm. In a short field drill, a 10 m time primarily reflects early acceleration.",
    "after": "Acceleration means a change in speed. A runner starting from rest builds speed before reaching an upright rhythm. A 10 m time mainly reflects early acceleration."
  },
  {
    "path": "guides/athleticism/example-week.html",
    "sourceBlob": "166ee45bb720de617cbd1089678fbe8b263c308f",
    "before": "A planned cut tests changing direction along a known route. Reactive agility involves identifying and responding to a cue. A faster cone drill does not establish better game decisions.",
    "after": "A planned cut follows a known route. Reactive agility means responding to a cue. Faster cone drills do not prove better game decisions."
  },
  {
    "path": "guides/athleticism/example-week.html",
    "sourceBlob": "166ee45bb720de617cbd1089678fbe8b263c308f",
    "before": "A recreational basketball player may choose one or two qualities to develop while maintaining other fitness and practicing the sport. Neither schedule needs to maximize everything. Games count as training too, so allow time to recover from them.",
    "after": "A recreational basketball player may develop one or two skills while maintaining other fitness and playing. Neither athlete needs to maximize everything. Count games as training and allow recovery."
  },
  {
    "path": "guides/run-strong/example-week.html",
    "sourceBlob": "f38aa47f51ddf32844773d66c78c44b270e6d711",
    "before": "Aerobic energy production uses oxygen and supports sustainable running. The body uses both aerobic and non-aerobic pathways throughout exercise. As intensity rises, breathing and carbohydrate use generally increase, and fatigue limits how long you can continue.",
    "after": "Aerobic energy production uses oxygen. Both aerobic and non-aerobic pathways work throughout exercise. At higher effort, breathing and carbohydrate use generally increase, and fatigue limits duration."
  },
  {
    "path": "guides/run-strong/example-week.html",
    "sourceBlob": "f38aa47f51ddf32844773d66c78c44b270e6d711",
    "before": "Running economy is energy cost at a given speed, not a single watch reading. Think of cruising on a highway, engine output and fuel efficiency: related but distinct qualities.",
    "after": "Running economy is the energy cost at a given speed, not a watch reading. Think of highway cruising, engine output and fuel efficiency: related but different."
  },
  {
    "path": "guides/conditioning/example-week.html",
    "sourceBlob": "c68e0ce0c35ba9acc7f5ad224b1e291bfc086300",
    "before": "Think of a stationary bike. The resistance and pace are what you do (external workload). Your effort, breathing and heart rate show how your body responds (internal response). The same bike setting can feel harder after poor sleep, a hot day or a hard workout.",
    "after": "On a stationary bike, resistance and pace are external workload. Effort, breathing and heart rate show your internal response. The same setting may feel harder after poor sleep, heat or hard training."
  },
  {
    "path": "guides/conditioning/example-week.html",
    "sourceBlob": "c68e0ce0c35ba9acc7f5ad224b1e291bfc086300",
    "before": "All energy systems contribute throughout exercise. Stored phosphocreatine supports rapid energy supply during brief efforts, fast breakdown of carbohydrate helps sustain harder work, and oxygen-supported metabolism contributes across durations.",
    "after": "All energy systems contribute during exercise. Phosphocreatine supplies energy rapidly for brief efforts. Fast carbohydrate breakdown supports harder work, and oxygen-supported metabolism contributes across durations."
  },
  {
    "path": "guides/mobility/example-week.html",
    "sourceBlob": "dc0d22096114194c2b88d695f1703f4d6697350d",
    "before": "An exercise can help in more than one way. How much resistance you use and how you move determine what you train most. If you can already move far with help, you may benefit more from strength and controlling that movement on your own.",
    "after": "An exercise can train several qualities. Resistance and movement determine the main one. If you have enough range with help, work on strength and controlling that range independently."
  },
  {
    "path": "guides/mobility/example-week.html",
    "sourceBlob": "dc0d22096114194c2b88d695f1703f4d6697350d",
    "before": "A change in chair height, amount of assistance or warm-up can change the measurement; record it. If you add meaningful resistance to the chair squat, count those challenging sets with your existing strength work rather than assuming they are still just mobility.",
    "after": "Record changes in chair height, assistance or warm-up. If you add meaningful resistance to chair squats, count challenging sets toward your strength work, not just mobility."
  },
  {
    "path": "guides/50-plus/example-week.html",
    "sourceBlob": "f4daea47a6b53d89f44a5551dcfca58fd83a4d39",
    "before": "Regular strength exercises can help you stay strong and carry out daily tasks as you age. A chair stand practices getting up from a seat. A supported hip hinge practices bending toward an object. A wall push-up practices pushing. A supported row practices pulling.",
    "after": "Strength exercises help support daily tasks as you age. Chair stands practice getting up. Supported hip hinges practice bending. Wall push-ups practice pushing; supported rows practice pulling."
  },
  {
    "path": "guides/50-plus/example-week.html",
    "sourceBlob": "f4daea47a6b53d89f44a5551dcfca58fd83a4d39",
    "before": "Choose a version you can manage and repeat it until it feels familiar. No floor exercise is required here.",
    "after": "Choose a manageable version. Repeat it until it feels familiar. No floor exercise is required."
  },
  {
    "path": "guides/gamer-fit/walkthrough.html",
    "sourceBlob": "849fb280af714a35b6b932ed3f7f5002558eff17",
    "before": "A familiar meal containing carbohydrate, protein and fat can make it easier to avoid relying on snacks or energy drinks. For example, rice, beans, chicken and vegetables; or a sandwich, fruit and yogurt. If you have limited time, pack something you already enjoy.",
    "after": "Eat a familiar meal with carbs, protein and fat instead of relying on snacks or energy drinks. Try rice, beans, chicken and vegetables, or a sandwich, fruit and yogurt. Short on time? Pack food you enjoy."
  },
  {
    "path": "guides/gamer-fit/walkthrough.html",
    "sourceBlob": "849fb280af714a35b6b932ed3f7f5002558eff17",
    "before": "On a longer stream, plan a real meal break, keep water available, and take an optional snack if hungry. Food helps fuel ordinary life; it does not guarantee better aim or reaction time.",
    "after": "For longer streams, plan a meal break. Keep water nearby and snack if hungry. Food fuels everyday life; it does not guarantee better aim or reaction time."
  },
  {
    "path": "guides/gamer-fit/walkthrough.html",
    "sourceBlob": "849fb280af714a35b6b932ed3f7f5002558eff17",
    "before": "Use transitions you already have: after a match, during a queue, between meetings or before starting a new stream. A long seated day can still include a walk, strength workout or sport later. Breaks complement, not replace, weekly physical activity.",
    "after": "Take breaks after matches, during queues or between meetings. You can also walk, lift or play sports later. Breaks complement weekly activity; they do not replace it."
  }
]
```


### December 11 — purchase-order parity correction
Current Hub and Services text incorrectly grouped video reviews with direct-pay programs. Corrected the two generated paragraphs and their canonical generator: programs pay then questionnaire; video reviews arrange schedule before payment; coaching questionnaire before payment. No service terms, price, links, paid preview, app or shared guide changes. Boundary check now guards these precise route descriptions, generated parity and unchanged protected paths. The additional public baseline probe in the existing website QA workflow performs only bounded HTTPS GETs of Hub, Start, Services and storefront, logging status/title/offer count and legacy pay-first copy presence; inaccessible destinations remain unverified, not a pass. This tests existing hosted state, not publication of the candidate. No checkout or customer data inspected.
Prior exact-head six green workflows apply to 82f77ef33b3509c406c54f3c7c0d670785666d1c only; require fresh exact-head CI after this correction. Shared guide revisions remain unapplied pending a reviewed website/app isolation decision. Do not duplicate guides or change app fingerprint merely to bypass the scope boundary. Owner publication-only rule remains binding.

### December 11 — editorial smoke repair
Site smoke run 48845568768 / job 150196878526 failed at scripts/editorial-smoke.mjs line 18: old assertions required the prior combined purchase wording. Site syntax, 34 pages/132 scripts/3065 links/2392 anchors, library/design snapshots, app-source guard, and purpose inventory checks passed before the failure. Later browser steps did not run. Replaced only the two stale commercial copy assertions with checks for both existing coaching links, all three explicitly correct service journeys on both Hub and Services, and rejection of old pay-first review wording. Included the precise test file in the website boundary allowlist. No app/shared sources or other regression criteria changed. Require fresh exact-head results; do not report a full pass until browser steps run. 

Shared guide router inspection confirms native chapter, option and disclosure navigation exists. App guide's exact source-fingerprint guard rejects changed protected guide inputs. Keep one authoritative guide source; do not bypass the app boundary or fork duplicated pages merely to ship wording edits. Nine website-only deep links remain the safe current improvement. Coordinate remaining guide edits with the next approved app-compatible release; 17 exact staged copy changes remain unapplied. 

### December 11 — final public policy parity
The separate Hub terms/privacy pages did not fully express the existing storefront service deadline, inclusive-tax wording and raw-video deletion target. Reconciled the three already-stated terms (no new commercial promise): prices include applicable tax; program service scheduled within 30 days from payment, independent training afterward; aim to delete raw review footage within 30 days of fulfillment, with refund/dispute/legal exceptions. Policy version 2026-12-11 v4; original markup, links, scope, historical-order protection, 90-day record review, safety and refund terms retained. Exact website boundary now checks both policy pages, markup and CSS/script preservation, and agreed text. No protected guide, app or payment changes. Actual retention execution and tax/registration status are separate outstanding gates, not proven by copy.
Prior corrected head aa95d3a72c1326f45cb792f7795a08ff7c649f63: video review preview browser step passed, as did static checks, editorial, Hub responsive/keyboard/accessibility and prior programming checks. Workflow state when checked: [["BFit website readability boundary","completed","success"],["BFit site smoke tests","in_progress",null],["BFit SEO release checks","completed","success"],["BFit coaching regression","completed","success"],["Paid program dry-run checks","completed","success"],["Understanding Macros release checks","completed","success"]]. Latest policy head 5b5fdd23fdd5b874118789d1850bbcfd0d843d0d requires fresh exact-head checks. Storefront HTML remains frozen; no new file generation or handoff. Independent reader/phone test, owner commercial confirmations and shared guide changes are not closed. No repeated copy-polish gate beyond actual findings.
