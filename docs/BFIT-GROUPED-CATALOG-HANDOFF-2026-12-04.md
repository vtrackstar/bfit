# Grouped catalog integration and operational handoff — 2026-12-04
Owner-approved layout: education and milestones visible, one collapsed paid disclosure with four scrolling groups; Tiiny home, grouped Programs, coaching and help views. 28 **preview candidates**, not 28 approved commercial services. The existing four launch candidates remain closed and share the previously approved S13–S16 IDs. HO-026: all four cost $39.99 for four weeks; glutes are primary, complementary thigh development is intentional. No change to coaching tiers. Scope approval is required for the other 24; no invented Stripe IDs, form IDs, new service IDs or exact exercise prescriptions.

## One source of catalog truth
Edit config/bfit-program-catalog.json; run `node scripts/sync-program-catalog.mjs --write` and `node scripts/build-paid-catalog.mjs --sync-closed`. Check the generator, build and browser tests. Do not hand-edit build/index.html. Preserve legacy routes and actual user data. Publish the generated single-file storefront before promoting hub links; verify all category and product fragments and existing coaching demos on the hosted copy. Separate PR #67 owns four closed form revisions; do not recreate their forms. Coordinate with the free education workstream, PR #66, before merging intersecting hub edits.

## Program-to-intake crosswalk (draft questions, no new live forms)
Reuse the existing safety, US adult eligibility, goal, recent training, calendar, facility, preferences, recovery, contact/notice and consent fields. Ask only selected-product follow-ups. Unknown is not zero; safety/uncertainty holds override fit. Specialized products need scope and experience/facility/coach confirmation. Do not force tests or promise outcomes. Retain stable existing question IDs and version any additions; questionnaire implementation workspace maps the following prompts to reviewed fields.

| Product key | Name | Weeks | Target price | Existing service ID | State | Goal-specific intake prompt |
|---|---|---:|---:|---|---|---|
| mobility | Build Your Mobility | 4 | $39.99 | S13 | launch-candidate | Which movement or daily activity would you like to improve? What is comfortable now? |
| conditioning | Build Your Conditioning | 4 | $39.99 | S14 | launch-candidate | What activity and effort or duration are you used to? Steady stamina or recovery between efforts? |
| weekend_warrior | Weekend Warrior | 4 | $39.99 | S15 | launch-candidate | Which days vary, and what is the minimum realistic time on a busy week? |
| glutes | Build Your Glutes | 4 | $39.99 | S16 | launch-candidate | What lower-body training do you currently do? Which exercises are familiar? Which glute development or strength goals matter most? What equipment is available? |
| foundation | Build Your Foundation | 4 | $39.99 | Unassigned | scope-review | Which strength movements are familiar and which equipment is available? |
| return-to-fitness | Get Back Into Fitness | 4 | $39.99 | Unassigned | scope-review | How long have you been away from exercise? What familiar activities can you currently do comfortably? If return relates to injury or health restrictions, use suitability review, not a rehab branch. |
| active-after-50 | Active After 50 | 4 | $39.99 | Unassigned | scope-review | Which everyday activities matter? What movement and balance tasks are comfortable? What supports or equipment are available? |
| strength | Build Your Strength | 8 | $69.99 | Unassigned | scope-review | Which lifts or movements matter? What recent sets, repetitions, loads and effort are familiar? |
| physique | Build Your Physique | 8 | $69.99 | Unassigned | scope-review | Which muscle groups are priorities? What is current weekly strength training? |
| endurance | Build Your Endurance | 8 | $69.99 | Unassigned | scope-review | Which aerobic activity and duration/distance are familiar? How often and at what effort? |
| speed | Build Your Speed | 8 | $89.99 | Unassigned | scope-review | Starts, upright speed or both? What sprint exposures are familiar, and what distance including run-out is available? |
| jump | Build Your Jump | 8 | $89.99 | Unassigned | scope-review | Standing or running jumps? One or two foot? What jumping and landing practice is familiar? |
| agility | Build Your Agility | 8 | $89.99 | Unassigned | scope-review | Which directional and reactive tasks matter? Available space, surface and partner/cue? |
| athleticism | Build Your Athleticism | 8 | $89.99 | Unassigned | scope-review | Which qualities are highest priority? Which sport or recreational workloads already occur? |
| power | Build Your Power | 8 | $89.99 | Unassigned | scope-review | Which explosive tasks matter? What strength and explosive movements are familiar? |
| hybrid-athlete | Hybrid Athlete | 8 | $89.99 | Unassigned | scope-review | Which strength and endurance priorities matter most? Current frequency, effort and schedule for each? |
| horizontal-jumps | Horizontal Jumps | 12 | $119.99 | Unassigned | scope-review | Long jump, triple jump or both? Current approach/phase practice, runway and landing facility, existing coach and meet schedule? |
| vertical-jump-performance | Vertical Jump Performance | 12 | $119.99 | Unassigned | scope-review | What jump-height task and approach are relevant? Recent jump exposures, surface and current sport? |
| short-sprints | 100m / 200m Sprints | 12 | $119.99 | Unassigned | scope-review | 100m, 200m or both? Current sprint, strength and meet workload; track access? |
| 400m | 400m Performance | 12 | $119.99 | Unassigned | scope-review | Current sprint and endurance experience, race calendar, track access and training load? |
| 800m | Speed-Based 800m | 12 | $119.99 | Unassigned | scope-review | Current sprint and aerobic work, race goal and calendar, weekly running exposure and recovery? |
| high-jump | High Jump | 12 | $119.99 | Unassigned | scope-review | Current approach and takeoff experience, suitable facility and qualified event coach, existing training and meet schedule? |
| distance-running | Distance Running | 12 | $119.99 | Unassigned | scope-review | Event/distance, race date, recent weekly running and longest familiar effort, existing training and recovery? |
| football | Football Performance | 12 | $119.99 | Unassigned | scope-review | Position, practice/game calendar, contact and running exposures, gym and field access? |
| basketball | Basketball Performance | 12 | $119.99 | Unassigned | scope-review | Practice/game calendar, current court and jumping work, goals, facilities? |
| soccer | Soccer Performance | 12 | $119.99 | Unassigned | scope-review | Position, practice/game calendar, current running and strength work, field access? |
| volleyball | Volleyball Performance | 12 | $119.99 | Unassigned | scope-review | Position, practice/match calendar, current jump exposure, equipment and surface? |
| wrestling | Wrestling Performance | 12 | $119.99 | Unassigned | scope-review | Mat practice/competition calendar, strength and conditioning workload, available facilities; no weight-cutting advice? |

## Shared manual commercial sequence
1. Private questionnaire with appropriate notice and suitability gate. Ineligible/unclear: hold or decline before payment. Review actual fit and scope.
2. Accepted customer quote with order ID, service ID, catalog version, exact USD total including applicable tax, terms/privacy versions and customer acknowledgement. Use the existing restricted Acquisition Workbook/order record. Do not add a separate sales ledger.
3. Owner creates/verifies one order-specific Stripe invitation after acceptance; no public buy button or checkout URLs in source. Reconcile exact payment reference, base price, currency, total and unique status directly in processor. Old price/duration must not silently carry forward.
4. Send reusable manual confirmation (below), author and approve the plan, create isolated copy, check recipient/mobile/download, then manually deliver. No recurring coaching implied. Record actual time and corrections.
5. Optional feedback independent of research consent. Existing weekly ecosystem audit monitors changes; no separate automation.

### Confirmed payment email (template only)
Subject: BFit — payment confirmed for [order ID]

Thanks for your payment. I’ve confirmed your order for [program name], a [weeks]-week personalized training program. Your confirmed total is [currency and amount].

I’ll write your program around the goals, availability and equipment we agreed on. Your delivery deadline is [actual deadline, three business days after complete accepted intake and verified payment under the accepted terms]. I'll email your private copy when it is ready. You have seven calendar days after delivery to ask questions or request corrections under your accepted terms. Ongoing coaching is separate.

If anything changes before I start, please reply to this email.

No email automation until sender identity and actual test cases verified. Never include raw symptom data.

## Fulfillment
Use blank 4-, 8-, 12-week masters, with owner-authored workouts only. The Programming Lab authoring workspace and workload calculator are the coach-only tools; use approved case, program, version and unique session IDs. Customer copy contains no Lab, research records, other clients or hidden internal notes. Coach verifies workload, complete instructions, feasibility, safety, actual duration and references. Historical and AI-authored fixtures are test cases, not prescriptions. The 4-week Glutes master must replace the older 8-week template before sale, with no change to saved historical data. Shared authoring/delivery automation needs separate acceptance testing before any automated send.

## Release gates / blockers
All actual account work remains unverified: hosted Tiiny, closed-to-active Google Forms, Stripe products/prices/accepted-order invitations, actual sender/receipt, privacy notice/contact, customer isolation/mobile and observed fulfillment economics. Existing four-product release checks still require explicit verified gates. The other 24 are scope-review only and cannot accept orders even when the four are released. No live publication or account changes authorized by this draft.