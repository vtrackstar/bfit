# Free catalog release review — December 22, 2026

Scope: read-only source inventory on main and merged commercial checks. This is not a browser audit, physical device check, or clinical/programming review. No free content changes made.

## Verified source destinations
All 14 Learn-page free resource links resolved to existing nonempty HTML files on main. Each has a page title, and no noindex or obvious checkout/subscribe-to-unlock markers were detected in the inspected entry HTML.

| Collection | Destination |
|---|---|
| Guide | guides/foundation/example-week.html |
| Guide | guides/athleticism/example-week.html |
| Guide | guides/gamer-fit/walkthrough.html |
| Guide | guides/run-strong/example-week.html |
| Guide | guides/conditioning/example-week.html |
| Guide | guides/50-plus/example-week.html |
| Guide | guides/mobility/example-week.html |
| Guide | guides/understanding-macros/ |
| Milestone | milestones/first-push-up/ |
| Milestone | milestones/first-pull-up/ |
| Milestone | milestones/first-pistol-squat/ |
| Milestone | milestones/first-5k/ |
| Milestone | guides/build-your-mobility/ |
| Milestone | guides/build-your-conditioning/ |

Exercise library and app-guide entry HTML also exist; app-guide PR #249 is merged. Legacy self-directed Weekend Warrior and Build Your Glutes entry pages exist and are not promoted as separate products. Preserve these routes and their local saved histories.

## Release evidence
Commercial PR #253 merged as 47a5fbaded83bd957539577ea255d86b0ef469e4. Both main push workflows reported success: coaching regression (51133209461) and site smoke (51133209435). Do not equate source or CI with hosted verification. Hosted Hub, services, coaching, app-guide and Tiiny requests were inaccessible in current web environment; direct container DNS also failed. No hosting outage inferred. Individual hosted guide URLs, interactions, video links, exports/imports, local storage/restore and actual mobile/offline behavior remain unverified in this pass. Current draft guide rewrites and upgraded library contents must be qualified in their own workstreams; entry-page existence does not establish that proposed revisions are live.

## Follow-up
- Confirm hosted signed-out journeys and pricing with low-volume checks; do not stress live Workers unnecessarily.
- App-guide is linked from homepage and Learn, but absent from inspected main sitemap; review intended indexing policy and sitemap generator in the SEO workstream before editing.
- Preserve free guide and app independence: no paid Plus requirement to follow free guides, complete purchased plans or export personal records. Keep historical local records and route stability.
- Correct outdated README public price summary; changes prepared in this documentation PR. No programming revisions or app deployment in this review.
- Future full acceptance includes source/version identity, responsive rendering, accessibility, safe progression, link destinations, data continuity, and actual device checks. Use existing editorial/programming and release standards; do not conflate a source-level scan with those tests.

## Follow-up evidence — December 22, 18:19 UTC
Main push site-smoke audit job 157909136960, run 51133209435: actual public-link logs returned HTTP 200 for all 14 promoted free destinations, both legacy routines, Hub, library, services and coaching. Five representative library anchors BFIT-00001/00014/00176/00193/00228 passed the browser probe (visible matching heading, correct hash, no sign-in text); video and human card inspection remain separate. Coaching form opened read-only, no sign-in obstacle; actual submission/notifications/price parity not proven. Existing hosted parity probe uses historical closed catalog and is observational, so its REVIEW outputs do not establish commercial mismatch; reconcile probe to current approved catalog. Add app-guide canonical indexable URL to sitemap (candidate change in this PR). Direct hosted retrieval in chat still unavailable; CI evidence is timestamped, not ongoing uptime or deployed-version proof.
