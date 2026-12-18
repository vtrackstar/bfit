# BFIT Hub + App Visual Design Research and Audit Brief

**Prepared:** December 18, 2026  
**Repository:** `vtrackstar/bfit`  
**Purpose:** Preserve the current design strategy, competitor research, and next-step audit plan so work can continue in a later conversation without repeating the research.

## 1. The strategic question

The working principle is that presentation strongly influences whether a potential customer notices, understands, trusts, and values a product. It does not make a weak product good, and it cannot compensate indefinitely for poor coaching or functionality. BFIT's design should make the quality of the actual coaching, programming, education, and training experience easy to recognize.

The storefront is considered acceptable for now. The priority is the **BFIT Hub and BFIT app**. The Hub is the public-facing discovery and decision experience; the app is the practical training tool. They should feel like one BFIT product, while serving different jobs.

## 2. Current product context to preserve

- Public Hub: https://vtrackstar.github.io/bfit
- Repository: https://github.com/vtrackstar/bfit
- Public storefront: https://bfittraining.tiiny.site (the old `bfithub.tiiny.site` address is obsolete).
- Public guest app: https://bfit-app.trainwithbfit.workers.dev/bfit/app/
- The Hub's December 16, 2026 release includes a horizontally scrolling Free Guides collection with eight cards, touch scrolling/snap and controls, a Show all/restore interaction, Foundation featured first, and a separate Your First collection.
- The guest app is the current public release direction: Today, Train, Progress, and More; nine training families; nutrition tracking; local progress/records; and offline support.
- Accounts/cloud sync/restore, paid entitlements, and Coach/Team activation remain disabled. Do not present these as live capabilities.
- The private importer work (PRs #190/#191) is incomplete and is not a released feature.
- The latest known current-state reference was `docs/BFIT-CURRENT-STATE.md`. Re-read it before implementation because deployment state can change.
- Preserve working release guards and existing user data/functionality. Do not make casual production changes or bypass publication checks.

## 3. Research trio

Use three complementary lenses rather than relying on design taste alone.

### A. UX and conversion research

The Hub should reduce uncertainty: make it immediately clear who BFIT helps, where a visitor should begin, what a resource or program contains, and what the next step will involve. Make important information visible and evaluable before asking someone to commit.

Principles:
- Clear first-screen value proposition and one obvious primary next step.
- Useful information hierarchy; avoid presenting every offer with equal visual weight.
- Show what a program includes, who it suits, how it works, and what the user does next.
- Reduce unnecessary steps between discovery and starting a workout.
- Preserve direct access for returning users; guidance should not become a gate.
- Make the next action obvious on mobile, where the experience must work comfortably at narrow widths.

### B. Competitor research

Study competitors for specific strengths and patterns, not to clone their entire product or feature set.

| Product | Useful benchmark | BFIT lesson |
|---|---|---|
| ABC Trainerize | Coaching-business presentation, onboarding, client engagement, training/nutrition/habit services, payments and branded experience | Present coaching as a connected ongoing service, not merely a downloadable workout. Avoid copying every feature or creating a crowded interface. |
| Everfit | Clean client-facing presentation, workout/nutrition/habit tracking, progress analytics, program delivery and branding | Strong information hierarchy and calm, legible screens matter. Keep complex information organized and progressive. |
| TrueCoach | Focused workout delivery, logging, exercise demonstrations, coaching notes and progress | Workout execution should be direct and low-friction. The athlete should not have to navigate a business dashboard to complete a session. |
| My PT Hub | Packaging a coaching business with programming, nutrition/habits, bookings/payments and branded delivery | Make the service and its components understandable; avoid letting the breadth of the offer overwhelm the user. |
| TrainHeroic | Athletic/team programming, coach-to-athlete delivery, leaderboards, performance monitoring and readiness-related workflows | Strong reference for BFIT's future Coach/Team and sports-performance direction, not a reason to add team complexity to the current guest app. |
| BridgeAthletic / TeamBuildr | Strength-and-conditioning operations, team programming and athlete monitoring | Useful future references for team workflows and S&C-specific coaching needs. |
| Nike Training Club | Consumer training identity, editorial storytelling and aspirational presentation | Make training feel inviting and purposeful; use a recognizable brand voice and strong visual storytelling. |

**Competitor synthesis:** Learn from Trainerize's coaching-business presentation, Everfit's visual clarity, TrueCoach's workout simplicity, TrainHeroic's athletic/team workflows, and Nike Training Club's consumer-facing identity. Do not make BFIT look like five products stitched together. Create one distinct BFIT design language.

### C. Community/forum skepticism

Community discussions and reviews provide useful friction signals, but they are anecdotes, not controlled product evaluations or universal truths.

Themes surfaced in discussions:
- Some Trainerize users describe the interface as overwhelming or cluttered.
- Some Everfit users report limitations around seeing a full program or handling more complex progression/workout structures; other users praise its logging, resources, videos, and metrics.
- TrueCoach is often discussed as a more focused workout-delivery tool rather than a complete coaching-business ecosystem.
- Some TrainHeroic users report constraints with certain complex workout formats, while others value its training-focused workflow.
- Platform migrations and feature requests show that a long feature list does not automatically create a better daily experience.

**Implication for BFIT:** resist feature accumulation. Make the core path clear and reliable. Keep the Hub visually expressive and the workout interface restrained.

## 4. BFIT experience architecture

### Hub = training headquarters

The Hub should help a first-time visitor understand BFIT and choose a sensible next step. It should connect existing resources rather than create duplicate guide, program, storefront, or app systems.

Recommended visitor journey:
1. **Understand:** What is BFIT, who is Coach Bryan, and what kind of training does BFIT provide?
2. **Choose a starting point:** A clear Start Here path, goal-based discovery, and/or a beginner-friendly recommendation walkthrough.
3. **Learn:** Free guides and the Your First milestone collection remain easy to find.
4. **Train:** Move naturally into an appropriate program or the app.
5. **Get support:** Explain when personalized coaching is the right next step.
6. **Return:** Make it easy to resume learning or training.

Potential content hierarchy:
- Strong first-screen statement and primary action.
- A short Start Here / recommendation path that is helpful but never mandatory.
- Clear Learn, Train, Track, and Improve routes.
- Free guides and Your First milestones remain visible and distinct.
- Programs and coaching are explained in terms of fit, outcomes, inclusions, and next steps.
- App entry point is easy to find without competing with the main Hub journey.

### App = training instrument

The app should prioritize completing a workout and understanding progress, not marketing or browsing.

Keep the current guest-app navigation concept:
- **Today:** the next useful action, next workout, and relevant status.
- **Train:** program discovery and workout access.
- **Progress:** meaningful training history, milestones, and progress feedback.
- **More:** nutrition, downloads/offline options, records, and settings.

Within workout execution:
- Make the current exercise, prescribed work, instructions, and next action immediately clear.
- Use readable type, spacing, and strong contrast.
- Keep logging and moving through a session fast.
- Keep exercise information and coaching cues accessible without crowding the main task.
- Do not introduce unnecessary gamification, dashboard clutter, or marketing panels into the workout flow.

### Future coaching layer

Coach/Team capabilities may eventually become a more powerful coaching experience, with team programming and athlete workflows informed by TrainHeroic, BridgeAthletic, and TeamBuildr. This is a future direction only; do not imply those capabilities are currently active or let them distort the guest-app design.

## 5. Visual direction

The design should feel like a professional training brand with athletic energy, not a generic fitness template or a black/orange gamer interface.

Working direction:
- One consistent BFIT visual system across Hub, app, programs, coaching and nutrition.
- Dark/navy foundations can remain part of the identity, balanced with lighter surfaces and clear content separation.
- Retain established BFIT blue/green action cues where they already form part of the site's visual language; verify actual current tokens before changing them.
- Use resource-specific card colors where they help visitors distinguish content; do not flatten every guide into an identical card.
- Strong athletic display typography for short headlines; highly readable body typography for instructions and longer descriptions.
- Use authentic training/athlete imagery when available. Do not make the design depend on stock photos the business does not yet have.
- Buttons should communicate a clear action. Avoid decorative cards that look clickable when they are not.
- Motion should communicate interaction, not distract.
- Design mobile-first, then scale deliberately to tablet and desktop.
- Use consistent spacing, radii, borders, iconography, and component states.

The visual system must support beginner comprehension. Explain training terms only when needed, in plain language; the existing Coach Bryan voice and simple practical explanations are an asset.

## 6. What to audit before implementation

Do not redesign from memory or from competitor screenshots alone. Inspect the actual live Hub and app, then inspect the current repository implementation.

### Hub audit
- First viewport on mobile and desktop: message, hierarchy, visual impact, and next action.
- Header/navigation and the relationship between Hub, app, programs, and coaching.
- Start Here / recommendation path and whether it shortens decision-making.
- Free Guides carousel: discoverability, card legibility, scroll affordance, and Show all behavior.
- Your First collection: clear purpose and distinction from general guides.
- Program presentation: who each program is for, what is included, and how to proceed.
- Coaching presentation: value, fit, and contact/purchase path.
- App entry point and transitions between Hub and app.
- Footer, accessibility, and responsive behavior.

### App audit
- Today: does it make the next action obvious?
- Train: can a user find and start the right program quickly?
- Workout execution: is it readable, fast, and focused during training?
- Progress: does it communicate meaningful change without overwhelming charts?
- More: are nutrition, offline downloads, records, and settings organized logically?
- Empty, loading, error, completed, and offline states.
- Existing local records and guest functionality remain intact.

### Test viewport targets
At minimum: 320px, 390px, 768px, and 1280px widths. Check touch targets, contrast, keyboard access, focus states, reduced motion, and readable text.

## 7. Recommended work sequence

1. Re-read `docs/BFIT-CURRENT-STATE.md` and verify the current live URLs and release state.
2. Capture and inspect actual mobile and desktop Hub screens and the app's key flows.
3. Produce a concise screen-by-screen audit: what works, what is confusing, what looks inconsistent, and what should change.
4. Define 2–3 visual identity directions using the existing BFIT brand assets and colors as evidence; select one before broad implementation.
5. Define shared design tokens and reusable components for Hub and app, while allowing the Hub to be more expressive and the workout interface to remain restrained.
6. Prioritize the Hub first-screen/navigation and one complete first-time visitor journey.
7. Walk through one complete beginner-strength journey using existing content: discover → choose → learn → start a workout → complete → understand progress → know the next step.
8. Test the journey with 3–5 beginners if practical. Observe where they hesitate rather than explaining the interface to them.
9. Implement in small, reviewable changes. Preserve current guides, content, program data, app functionality, offline behavior, and release guards.
10. Validate at the target widths and run the relevant project checks before any production deployment.

Keep Hub visual work separate from the incomplete importer and future Coach/Team activation work.

## 8. Measures of success

Measure whether the design improves understanding and use, not just whether it looks more polished.

Useful events/indicators:
- Start Here / recommendation walkthrough starts and completions.
- Guide opens and progression from a guide to a relevant workout/program.
- Program detail views and app starts.
- First workout started and completed.
- Return to the app within 7 days.
- Progress screen visits after completed workouts.
- Coaching enquiries or paid-offer exploration where relevant.

The core outcomes are fewer moments of uncertainty, a shorter path to a useful workout, more completed first workouts, and stronger return behavior.

## 9. Decision summary

- Storefront: leave it alone for now; the current design priority is Hub + app.
- Hub: make it more visually compelling, guided, and clear about BFIT's value.
- App: make it calmer, clearer, and faster to use during real training.
- Brand: one coherent BFIT identity, not a copy of Trainerize/Everfit/TrueCoach/TrainHeroic.
- Research: combine UX/conversion evidence, competitor pattern analysis, and community skepticism.
- Scope: improve the experience using existing content and capabilities before adding features.
- Safety: do not imply disabled or incomplete capabilities are live; do not bypass release guards.

**North-star principle:** The Hub should make someone want to start training with BFIT. The app should make it easy and satisfying to keep training with BFIT.
