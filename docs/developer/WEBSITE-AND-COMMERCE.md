# Website, content and commercial change recipes

**December 21 handoff note:** The current Hub navigation source is on main following PRs #233 and #237; use [current state](../BFIT-CURRENT-STATE.md) and actual public readback before editing. Keep app-guide destination and storefront link boundaries, free/paid offer and checkout authority intact. Tiiny, Stripe, Forms, email/automation and private workbook are not auto-published by a Hub merge. Verify live offer terms and fulfillment with authorized private records; no commercial or provider changes authorized by this note.

[Packet index](README.md) | [ECAS](../BFIT-ECOSYSTEM-CHANGE-ASSURANCE-STANDARD.md)

## Website-only copy or visual change
1. Open current main and intended live Hub route. Find actual HTML or generating source by searching the text; identify whether source is copied into the app package.
2. Apply the editorial/human-language standard: plain language, first useful action, concise mobile content, no invented claims. Preserve safety, meaning, headings/IDs, anchors, direct links and keyboard/focus semantics. If scope is website-only, explicitly test no app runtime/authority changes.
3. For shared styles inspect BFIT_DESIGN_STANDARD.md, assets/bfit-design-manifest.json, shared/ and the design sync script; modify the common source if intended, run `node scripts/sync-bfit-design.mjs` and inspect every output. Do not propagate a website-only design change into app without review.
4. Run static audit, design sync --check, editorial smoke and relevant browser tests from site-smoke-tests.yml. Check 320/390/768/1366 widths, readable layout, touch, contrast, focus, back links, legacy direct paths, no unintended overflow. Verify hosted page separately after authorized merge.
5. If source fingerprint changes, reconcile public app evidence using the approved publication workflow; do not weaken the publication guard or relabel an old app artifact as updated. If app does not change, document actual boundary evidence. PR141 is a historical website-only workstream reference, not a required cherry-pick.

## Edit or add education and exercise references
- Guides live in guides/; start with an existing example-week resource of the same kind. Preserve educational intent; optional use is not enrollment. For new resource choose stable slug, purpose/journey classification, title and accessibility; map entry, exit, TOC, context return, exercise references and metadata.
- Look up canonical exercise ID in exercise-library/catalog.json before adding an exercise. Keep ID stable if meaning unchanged; material variant gets a reviewed ID, instruction/cues, equipment, safety, media rights, and cross-resource impact. Do not rename old IDs or conflate variants. Verify catalog search and deep links.
- Milestone adaptive logic belongs to milestones/ and the selected manifest, controller, tests and owner decisions. Read programming evidence, safety and resource rules. Distinguish planned workouts, actual sets/reps/time, user feedback and the next recommendation. Change progression, loads, eligibility, safety hold or reentry only with explicit coach/owner approval. Test missed sessions, interrupted sessions, fatigue, pain/uncertainty, recovery, return, existing progress, unit conversion and beginner comprehension.
- New/changed route: update the relevant discovery cards and journey manifest, applicable sitemap/metadata and generated copies, but preserve historical paths and browser records. Do not resurrect retired planners or delete legacy data. Check direct path as well as navigated path; avoid a forced funnel. Use ECAS and applicable editorial and design standards.

## Commercial changes: establish actual authority before editing
The commercial source of truth is not one public JSON file. Public catalogs can be historical/closed fixtures; approved private terms/offer mapping, Stripe live records, actual storefront original, current Forms and private order/fulfillment records must be reconciled. Never infer purchase availability from a published price. Do not create a replacement ledger because existing Drive access is blocked.

| Task | Source / verification |
| --- | --- |
| Change a description or add an offer | Owner-approved catalog and actual current storefront source; affected Hub services/coaching copy, terms, forms, fulfillment mapping |
| Change price/billing | Owner authorization, approved effective date, Stripe price/link and tax settings, new-vs-existing agreements, private workbook and receipt/email matching |
| Change intake | Actual owner Forms and branching, question version/ID, privacy/safety/eligibility, approved acknowledgment, private record mapping |
| Change fulfillment/support | Owner Programming Lab, private delivery process, order and entitlement evidence, capacity, correction/refund/cancellation policy |
| Change payment automation | Existing provider workflows, exact live/test mode, idempotent event/order reference, amount/currency/status/refund/dispute, duplicate/failed send handling |
| Change coaching | Inquiry before manual acceptance and payment; approved recurring terms and grandfathered agreements; no automatic acceptance |
| Change video reviews | Approved credit count, expiry, scheduling/eligibility and manual fulfillment; distinguish credit from program duration |

### Storefront editing and publication
1. Obtain authorized access to the exact latest original in the established private source/recovery system. Record size and SHA-256 and retrieve independently; compare approved actual version. Preserve previous original. Never reconstruct private live checkout links from a closed public fixture or older exported HTML.
2. Edit only intended source. Reconcile every offer, link, policy, intake, provider and order mapping. If a generator is authoritative, follow its exact build command; for private single-file HTML work on the verified original. See the latest recovery standard in PR142 and [historical launch runbook](../BFIT-FOUR-PRODUCT-LAUNCH-RUNBOOK.md); older launch instructions are not current offer authorization.
3. Test locally with external requests blocked: all affected direct/hash routes, CTAs, return paths, eligibility, mobile widths, invalid states, stable IDs, links, no secret leakage, no real checkout/submission/send. Review commercial and privacy gates; owner approves exact publication artifact only after applicable pre-upload gates pass. Preserve rollback artifact privately.
4. Authorized account holder replaces the current Tiiny project without deleting it or changing its stable URL. Verify signed-out actual HTTPS, all changed routes and expected customer journey; distinguish source match from visual readback. Do not claim hosted parity if host bytes are inaccessible. Retain actual provider/version evidence and approved rollback. A GitHub merge does not publish Tiiny.
5. Record release and continuity change. Never auto-submit a real form, charge/refund a customer, send an email, change tax or provider activation merely to test a website.

## SEO and analytics
Use current sitemap, canonical metadata, robots/indexing decisions and existing search-console accounts. Check current published scope before submitting URLs. Preserve route continuity; don't index closed previews, personal data, admin or diagnostic paths. Confirm response, canonical, sitemap and mobile rendering; indexing is not guaranteed. Use existing infrastructure audit; no paid services or extra tracking without approval.
