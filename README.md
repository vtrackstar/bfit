# BFit Training Hub

**Developers, contractors and AI agents:** [START HERE](START_HERE.md) — [technical onboarding and specialty change map](docs/developer/TECHNICAL-ONBOARDING-MAP.md), [developer handoff packet](docs/developer/README.md) and [living continuity document](docs/BFIT-CURRENT-STATE.md). Read before editing any part of BFit.

**Owner start here:** [BFit in plain English — the owner's guide](OWNER-README.md). A map of the Hub, business systems, backend, quality standards and current readiness.

I built these guides so you can choose a workout that fits your week, try it, and learn why you’re doing it. [Open the BFit homepage](https://vtrackstar.github.io/bfit/), [browse the free resource library](https://vtrackstar.github.io/bfit/guides/), or [meet Coach Bryan](https://vtrackstar.github.io/bfit/about/).

## Published catalog

| Collection | Page | What the reader can do |
| --- | --- | --- |
| Training guides | [Foundation Training](guides/foundation/example-week.html) | Learn how to choose exercises, organize your strength training and repeat a complete two-, three- or four-day example week. |
| Training guides | [Athleticism](guides/athleticism/example-week.html) | Learn to develop speed, jumping, field and court skills or multisport athleticism. Choose a pathway and a complete example week that suits your experience. |
| Training guides | [Gamer Fit](guides/gamer-fit/walkthrough.html) | Learn about food, sleep, movement breaks and training habits that fit a screen-heavy day. Read the three books at your own pace. |
| Training guides | [Run Strong](guides/run-strong/example-week.html) | Learn how running workouts, effort and strength training fit together. Try an example week suited to your running experience. |
| Training guides | [Conditioning Training](guides/conditioning/example-week.html) | Learn how stamina, pacing and recovery work. Choose an example week for endurance, repeated efforts or mixed conditioning. |
| Training guides | [Keep Moving 50+](guides/50-plus/example-week.html) | Learn how strength, balance, mobility and aerobic activity support everyday life. Try a week with comfortable starting options. |
| Training guides | [Mobility](guides/mobility/example-week.html) | Learn how flexibility, strength and control work together, then try a repeatable full-body mobility week. |
| Training guides | [Understanding Macros](guides/understanding-macros/) | Explore protein, carbs and fat through familiar foods, portions and everyday schedules. |
| Your First… | [Your First Mobility Routine](guides/build-your-mobility/) | Build a short general or targeted practice routine, save feedback, and adjust the next session. |
| Your First… | [Your First Conditioning Workout](guides/build-your-conditioning/) | Start a standalone adaptive land-based plan, record workouts and recovery, and retain existing conditioning history. |
| Your First… | [Your First Push-Up](milestones/first-push-up/) | Start at a wall or raised surface and work toward one floor push-up. |
| Your First… | [Your First Pull-Up](milestones/first-pull-up/) | Practice with assistance and work toward one pull-up from a dead hang. |
| Your First… | [Your First Pistol Squat](milestones/first-pistol-squat/) | Build toward a controlled independent pistol squat with adaptive practice and saved progress. |
| Your First… | [Your First 5K](milestones/first-5k/) | Build toward a run-walk or continuous 5K with adaptive workouts, recovery checks, and saved progress. |

The original self-directed [Weekend Warrior](guides/weekend-warrior/) and [Build Your Glutes](guides/build-your-glutes/) routes remain available for existing routines and saved progress, but are not promoted as separate free products. The [personalized services](services/) include 28 one-time plans starting at $39.99, video reviews starting at $30 and separate monthly coaching (checkout coming soon). Individual Coaching is Premium $199/month or Elite $499/month; inquiry is not enrollment. The [Exercise & Movement Library](exercise-library/) is hosted in this repository alongside the guides, with stable BFIT exercise links.

## Current decisions for future edits

- GitHub Pages publishes from `main` in `vtrackstar/bfit`. Start with the current repository files. Drive drafts and backups are separate copies. Preserve existing public paths, anchors, and saved workout data.
- Keep the Hub organized around four clear destinations: Home for discovery and a short Meet Coach Bryan introduction; the [resource library](https://vtrackstar.github.io/bfit/guides/) for Free Guides, Your First, Exercise Library and the explanation of why the guides are free; [About / Connect](https://vtrackstar.github.io/bfit/about/) for the longer Coach Bryan story and social links; and Services for the full paid-service details. Preserve the separate touch-friendly Free Guides and Your First collections, swipe cue, previous/next controls and Show all/restore behavior; Foundation stays first and featured.
- Write for someone doing their first workout. Give the first physical action and explain unfamiliar terms where the reader needs them. For example, a dead hang means hanging still from the bar with straight arms and feet off the ground. Push-Up and Pull-Up review progress after eight completed sessions; 5K adjusts according to completed running sessions and recovery.
- Instagram, TikTok and BFit Lounge on Discord are linked from About / Connect. Bryan paused Twitch **on the public Hub** and will say when to restore it. Individual guides can retain their existing Twitch links.
- Coaching inquiries are reopening via the [coaching page](coaching/) and [new inquiry questionnaire](https://forms.gle/LXbaWcNQ5RuFjdWQ7). Inquiry is not enrollment; review availability individually. Premium ($199/month) and Elite ($499/month) benefits unchanged. Free technique reviews remain paused. Owner test submission, email delivery, form branching, privacy and onboarding checks remain outstanding. The response spreadsheet is private and must never be linked publicly.
- Foundation saves setup choices and exports a workout with a blank record sheet. Gamer Fit saves Skill Tree choices. Run Strong offers a printable record. Athleticism, Keep Moving, the two training plans, and the four milestone guides have their own recording tools. Check the specific guide before describing what it saves or transfers.

## Verification and handoff

The [release workflow](.github/workflows/site-smoke-tests.yml) lists the checks used on changes. The site audit discovers HTML pages under the published content directories, including the dedicated resource library at `guides/index.html` and About / Connect at `about/index.html`. The Hub release test checks the focused homepage, resource collections, About / Connect and their destinations. The milestone audit reads each [manifest](milestones/README.md), and the Pull-Up engine has its own regression tests.

Keep physical iPhone Safari downloads and restores, full demo playback and cue review, and uncoached first-reader testing open until someone records the result. Browser tests at phone widths cover layout and workflow. Use the [reader walkthrough](READER_WALKTHROUGH.md) for the hands-on checks.

The [change log](CHANGELOG.md) records decisions by date. Dated launch and editorial reports describe the revision reviewed at the time. For current behavior, start here and check the relevant page on `main`.

See the [current beginner audit implementation ledger](BEGINNER_AUDIT_IMPLEMENTATION_2026-11-27.md) for recovery checkpoints, test results and remaining work. Follow the [BFit editorial and release standard](BFIT_EDITORIAL_STANDARD.md) for future guides. The [November 26 audit handoff](HUB_AUDIT_HANDOFF_2026-11-26.md) is historical context.

Current content review: [November 27 beginner-first re-audit](BEGINNER_REAUDIT_2026-11-27.md). See the implementation ledger for current verification status and manual gaps.


## Beginner-first audit checkpoint — 2026-11-28

Beginner-first audit (draft PR #27): practical effort and setup cues, cross-guide examples, paused Twitch policy (Gamer Fit excluded), and 15 catalog entry revisions with 231 stable IDs. Preflight revision `96fa8ebc` passed all six jobs: site/5K `46209741640`, mobility `46209741665`, conditioning `46209741696`. Pistol Squat remains planning; Understanding Macros not found at expected guide path. Historical branch pagination exhausted; individual outstanding differences still require selective review. Not yet published; physical-device and independent reader testing remain open.

## Visual consistency
Read [BFit design standard](BFIT_DESIGN_STANDARD.md) and the [design rollout ledger](BFIT_DESIGN_ROLLOUT.md) before changing styles or navigation. For external logo/brand work, start with the [graphic designer brief](docs/BFIT-GRAPHIC-DESIGNER-BRIEF.md). Regenerate shared snapshots using `node scripts/sync-bfit-design.mjs`.

## Required visual navigation standard

All new and revised BFit resources must follow [the visual navigation standard](docs/BFIT-VISUAL-NAVIGATION.md). Use Foundation and Gamer Fit as reference implementations; use shared rounded navigation cards/chips for destinations, not ordinary underlined navigation links. Run design sync and browser checks before release.

## Programming standards and monthly evidence review

Before changing workout prescriptions or adaptive programming logic, follow the [BFit Programming Standards and Evidence Register](docs/BFIT-PROGRAMMING-EVIDENCE.md). Verify original research, record guide-specific Keep / Consider-Test / Change decisions, and obtain approval before implementing programming revisions. Use the register for monthly reviews and cross-chat handoffs.

## Cross-guide information consistency

Follow the [cross-guide information consistency standard](docs/BFIT-CROSS-GUIDE-INFORMATION.md) when teaching shared concepts, reconciling repeated nutrition data or adding educational references. Keep resources independently usable. Optional cross-guide educational links open separately; chapter, hub and intentional companion navigation retain normal behavior. Individualized program combinations remain outside this consistency audit.

## Permanent ecosystem integration
Use BFIT-EIS v1.0 in [cross-guide information standard](docs/BFIT-CROSS-GUIDE-INFORMATION.md), with the existing journey manifest. The [launch runbook](docs/BFIT-FOUR-PRODUCT-LAUNCH-RUNBOOK.md) controls closed commercial readiness and manual Tiiny upload. Review the existing weekly audit and private handoffs; never confuse approved policy, a synthetic check, reported setup or merged source with verified live service.

## Free guide example-week transition (draft PR #66)
The hub and discovery now target the new educational pages in this candidate. Original public URLs remain unchanged and directly accessible; no redirects or storage migrations. Legacy lesson links remain intentional. See [the source archive](docs/audit/free-guide-source-archive-2026-12-04.json), [standard](docs/BFIT-FREE-EXAMPLE-WEEK-STANDARD.md), and [release checkpoint](docs/BFIT-FREE-GUIDE-SIMPLIFICATION-2026-12-04.md). The new routes are not verified public deployments until merge and Pages checks complete.

**Owner phaseout direction:** The old builders are no longer a supported parallel user journey. Remove their hub promotion and search sitemap entries; retain pinned programming source and necessary direct references temporarily. Do not delete browser data or remove the six Your First resources. Release checks still required.
