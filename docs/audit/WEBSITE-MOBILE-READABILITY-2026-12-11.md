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
