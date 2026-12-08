# Batch A baseline checkpoint — 2026-12-06
Status: IN PROGRESS; source and CI evidence recorded, visual inspection and external provider baseline incomplete. No public pages, production workflows or customer data changed by this checkpoint.

## Pinned baseline
- Main: [4e687811239ddb5ce11d63b08d60fc8730b17439](https://github.com/vtrackstar/bfit/commit/4e687811239ddb5ce11d63b08d60fc8730b17439), verified by fetching main.
- PR #94 confirmed merged (merge SHA 0df0838ca78ff776dc45d12fbf7ca8e78dd9ea66). PR #96 remains draft; its base matched the pinned main at inspection, staging head 140fcce1dd4739fcb074412b48f8dba0f7b56935 before this checkpoint.
- Exact-main [site smoke tests](https://github.com/vtrackstar/bfit/actions/runs/47675943601) and [coaching regression](https://github.com/vtrackstar/bfit/actions/runs/47675943577) both completed successfully. Site jobs audit, purpose-journeys and first-5k-browser succeeded. Steps include actual headless-browser page loads, shared design, responsive hub, navigation/keyboard/accessibility, video previews, education-first and workout saving/download journeys, guide layouts, public links and coaching form without submission. This is evidence of the existing suite passing, not that all new acceptance cases were performed.
- Exact-main screenshot artifacts confirmed available: bfit-qa-screenshots (15998508507, 10,749,518 bytes), bfit-purpose-qa (15998564304, 8,540,838 bytes), bfit-first-5k-qa (15998217845, 5,856,049 bytes). Preserve as the before-image evidence. Artifact existence and passing screenshot steps are verified; actual pixels have NOT been independently inspected in this session. Link to workflow above for artifacts. No assertion of visual parity or actual live deployment based only on source CI.

## Source route inventory (18 sitemap entries; paths relative to /bfit/)
| Route | Intended journey to verify |
| --- | --- |
| / | Discover guides, milestones and paid services; expanded/collapsed states, Coach Bryan section |
| /start/ | Find a suitable starting resource; no mandatory assessment |
| /guides/foundation/example-week.html | Learn and optional example training; preserve chapter/book layout |
| /guides/athleticism/example-week.html | Learn and example training |
| /guides/gamer-fit/walkthrough.html | Learn; no required starting assessment |
| /guides/run-strong/example-week.html | Learn and example training |
| /guides/conditioning/example-week.html | Learn and example training |
| /guides/50-plus/example-week.html | Learn and appropriate activity building |
| /guides/mobility/example-week.html | Learn and example training |
| /guides/understanding-macros/ | Learn nutrition |
| /guides/build-your-conditioning/ | Build/Train according to actual resource |
| /guides/build-your-mobility/ | Build/Train according to actual resource |
| /milestones/first-push-up/ | Assess/Train/Track milestone |
| /milestones/first-pull-up/ | Assess/Train/Track milestone |
| /milestones/first-pistol-squat/ | Assess/Train/Track milestone |
| /milestones/first-5k/ | Assess/Train/Track milestone |
| /exercise-library/ | Reference |
| /services/ | Explore personalized services and coaching inquiry destinations |

Table purpose labels are candidate expected journeys to verify against actual resource contracts, not a completed per-page audit. Hub source blob 24ca92960cd234418e3e82cad086e18ea022e817 confirms links to listed guide/milestone routes, services, start, library and Tiiny. Services source blob d68c09994c863b0a51ccded5ebb1b112886cb5d7 confirms Tiiny anchors #programs/#video-reviews/#coaching/#how and relative coaching link. Also include non-sitemap /coaching/, chapter/detail routes and downloadable assets discovered from source, storefront checkout links, existing post-payment forms and actual delivered program templates; inventory not yet complete. Preserve existing free-guide designs; no global style change assumed.

## Operational capability checkpoint
Read-only Zapier inventory confirms Gmail, Stripe, Google Sheets and Google Forms each have one connected account. This does not verify which account, current live workflow status, free-plan task usage or remaining allowance. No direct Google Apps Script project/trigger tool found in current connectors or Zapier app discovery. Do not claim we can install or authorize a script from this chat. Prepare and test code without sending live messages; actual installation/authorization may require owner account action or an appropriately authorized Work browser session. First verify actual workbook/ledger and existing Apps Script before selecting an adapter; no second ledger, no new paid service, no new Zap or changes to working purchase notifications. Owner need not learn programming; supply plain-language one-time setup, permission explanation, test and kill-switch instructions if necessary.

## Remaining evidence and blockers
- A01 IN PROGRESS: main and sitemap pinned, partial source route inventory and historical CI; exact checkout/form inventory, deployed version, chapter routes and paid artifact format still need confirmation.
- A02 IN PROGRESS: exact-main screenshot artifacts exist; independent inspection and state/viewports manifest pending; direct live-site access from current browser execution environment failed DNS resolution. Existing CI can capture local staging routes; do not substitute source links for live visual proof.
- A03 IN PROGRESS: relevant existing browser tests passed; new matrix coverage and manual inspection not fully verified.
- A04 BLOCKER RECORDED: current local browser cannot reach live hub. Do not mark visual gate passed or start irreversible customer-facing changes on this basis.
- Before advancing: inspect screenshot artifacts or rerun existing browser harness in a permitted environment; capture actual live hub/Tiiny and external journey baselines, compare with source, confirm all affected states and actual delivered program formats. No new customer emails, Stripe writes, Forms submissions, trigger installs or deployment. The two new program products and Stripe setup remain separate workstream.
