# BFit — Owner's start-here guide

**Read this first.** This is the plain-English map of BFit: what each part does, how the parts work together, what is ready, and what still needs to happen. You do not need to read the code to understand how the business operates.

Last reviewed: December 5, 2026, against the published Hub release `76c66d9`. This is an orientation guide, not a live launch approval or a new source of product terms. Check current records before taking action.

[Open the Hub](https://vtrackstar.github.io/bfit/) · [Open the storefront](https://bfittraining.tiiny.site/) · [Repository home](README.md)

## 1. BFit in two minutes

Think of BFit as a car dealership with a workshop and a back office.

| Part of BFit | Think of it as | Its job |
|---|---|---|
| Training Hub | Showroom and learning center | Help people learn, choose a starting point and build confidence for free. |
| Storefront | Product and price menu | Explain what personalized services cost and how to express interest. |
| Questionnaires | Customer consultation | Learn what the person needs, whether the service fits and what must be considered before coaching. |
| Stripe | Cash register | Process and verify payments when a service is authorized. Sandbox is practice mode. |
| Business Gmail | Customer service desk | Receive inquiries and send reviewed order, questionnaire and delivery communications. |
| Acquisition Workbook | Business logbook | Track inquiries, orders, marketing, revenue, commitments and fulfillment. |
| Programming Lab | Coach's workshop | Organize training plans, exercise decisions, intake, evidence and feedback. |
| Exercise Library | Instruction manual | Keep a consistent exercise reference across resources. |
| Python, SQL and API | Future back-office machinery | Analyze business data, plan capacity, validate records and support repeatable decisions. |
| Standards and tests | Quality-control checklist | Make sure changes work, make sense and do not break existing services. |

The goal is to make the business easier to operate as it grows, not to make it more complicated or replace the coach. The free resources and commercial preparation can operate without deploying the new backend.

## 2. The map: how someone moves through BFit

```text
Social content / search / referral
                |
                v
         Free Training Hub
         /               \\
 Learn, practice,        Want individual help?
 track progress          |
         |               v
 Exercise Library      Storefront / coaching inquiry
                         |
                         v
                   Service fit review
                         |
        Only for an approved, open service
                         |
                         v
                   Verified payment*
                         |
                         v
                 Detailed private intake*
                         |
                         v
               Coaching / program / review
                         |
                         v
                  Delivery and follow-up

Private workbook: business records across the journey
Programming Lab: training decisions and program records
Future backend: analysis and validation of approved data
```

*For a one-time individualized program, the prepared route is short suitability screening, coach review of fit and accepted terms, verified payment, then detailed intake and fresh review before authoring. Coaching and video reviews have their own payment, intake and entitlement requirements. A safety hold takes priority; do not treat a paid order as clearance to train. The diagram describes the intended process, not an active checkout.

## 3. What customers can find

### Free education: learn first

| Collection | What it contains |
|---|---|
| Strength and movement | Foundation Training; Mobility |
| Sport and endurance | Athleticism; Run Strong; Conditioning Training |
| Everyday fitness | Gamer Fit; Keep Moving 50+ |
| Nutrition education | Understanding Macros |

The example-week pages teach how training works and offer a complete example to try. Gamer Fit's three-book walkthrough is a reading experience, not a required assessment. The Hub is not a mandatory funnel: people should be able to learn independently.

### Free milestones: practice toward a goal

Your First Push-Up, Pull-Up, Pistol Squat, 5K, Mobility Routine and Conditioning Workout help users practice, record progress and adjust within the resource's own rules. A missed workout or pain report should not automatically produce a harder workout. Saving behavior and backup/export options differ by guide; use its instructions.

The older self-directed Weekend Warrior and Build Your Glutes routes are retained for previous routines and saved progress, rather than promoted as new free offers.

### Exercise and Movement Library

The [library](exercise-library/) gives exercises consistent identities, instructions and references. This is where a guide can send someone who needs to learn a movement. It is not a diagnosis tool or a guarantee against injury.

### Paid service catalog: prepared, not all open

The current catalog has **36 intended offerings**: 28 personalized programs, six video review packs and two coaching tiers. Prices are published planning/preview prices, not a statement that sales are open.

| Program group | Duration | Price | Programs |
|---|---:|---:|---|
| General Fitness | 4 weeks | $39.99 | Mobility, Conditioning, Weekend Warrior, Glutes, Foundation, Return to Fitness, Active After 50 |
| Physical Development | 8 weeks | $69.99 | Strength, Physique, Endurance |
| Athletic Development | 8 weeks | $89.99 | Speed, Jump, Agility, Athleticism, Power, Hybrid Athlete |
| Specialized Sports Performance | 12 weeks | $119.99 | Horizontal Jumps, Vertical Jump, 100m/200m, 400m, Speed-Based 800m, High Jump, Distance Running, Football, Basketball, Soccer, Volleyball, Wrestling |

Video reviews: exercise packs of 1/3/5 credits at $30/$80/$125; athletic packs of 1/3/5 at $55/$145/$225. A credit is a review of one movement, not a program week. Individual coaching has two tiers and six payment options: Premium $199 monthly, $567.15 every 3 months or $1,074.60 every 6 months; Elite $499 monthly, $1,422.15 every 3 months or $2,694.60 every 6 months. Three-month billing saves 5%; six-month billing saves 10%. All are paid upfront for the billing period and renew automatically unless canceled. These are staged prices, not an open purchase. The 36 service identities have 40 payment options. Refer to the current service description for benefits and actual approved terms. The initial program candidates are Mobility, Conditioning, Weekend Warrior and Glutes. Approval of a catalog description does not approve a service for real sale.

[Program catalog](config/bfit-program-catalog.json) · [Video review catalog](config/bfit-video-review-catalog.json) · [Services](services/) · [Coaching](coaching/)

## 4. How to run the business

Keep each kind of information in the place that is responsible for it.

| If you need to… | Go to… |
|---|---|
| See what visitors see | Hub and storefront |
| Change a public program description or planned catalog price | Repository catalog, then review and generate the public pages; do not hand-edit a generated copy |
| Check whether someone paid | Stripe's correct account and mode; match the specific payment |
| Find an inquiry, order or fulfillment record | Existing private Master Acquisition Workbook |
| Understand a customer's submitted answers | Existing private Forms and authorized response records |
| Write and review an individualized training plan | Existing private Programming Lab and the correct program template |
| Understand why an exercise or programming rule was chosen | Exercise Library, programming evidence and coach decision records |
| Check what has changed or is blocked | GitHub main, relevant pull request and current handoff |
| Decide whether to accept more clients | Actual commitments, available hours, quality and measured workload |
| Evaluate price changes or new income sources | Technical planning modules, with verified business inputs when available |

The private workbook and Lab are not duplicated in GitHub. Find the existing named files in the owner's Drive, not public customer links. The commercial Work implementation uses these existing sources. Do not create a second tracker, payment bridge or script project just because something is difficult to find.

## 5. The technology behind BFit, without the jargon

| Term | Plain-English meaning | BFit example |
|---|---|---|
| Frontend | What a visitor sees and touches | Hub, guides, storefront, interactive tools. |
| HTML / CSS / JavaScript | The page structure, appearance and behavior | Cards, navigation, guide calculators and browser-saved practice. |
| Google Apps Script | Small programs that can connect Google services | Prepared restricted payment/intake and operational workflows; verify actual installation and authorization before use. |
| Python | The language that runs calculations and decision checks | Capacity, pricing, revenue scenarios, programming structure and validation. |
| SQL | The language used to organize and query structured data | Join orders and payments without counting money twice. |
| SQLite / PostgreSQL | Databases that store structured records | SQLite for local practice; PostgreSQL tested for larger fictional datasets. |
| FastAPI / API | A controlled way for software to request information from other software | A local read-only test interface, not a deployed customer portal. |
| GitHub | The history of BFit's source files and changes | The repository, pull requests, review, and tests. |
| GitHub Pages / Tiiny | Website hosts | Hub uses Pages; storefront is a separate generated HTML upload. |
| CI / regression test | An automated check that a change did not break something | Site, coaching, Python/SQL and backend checks. |

**A key distinction:** merged code is stored in the main repository. Deployed code is running somewhere customers can use it. A successful synthetic test is neither a real payment test nor proof that a public site is current.

## 6. How BFit is prepared to scale

The [technical folder](technical/README.md) is the deeper technical index. The following is what the merged preparatory machinery is intended to help with:

| Capability | Why it matters to the owner |
|---|---|
| Workload and shared capacity | Count existing coaching, prepaid credits, programs, support and admin before adding clients. |
| Demand and pricing | Distinguish a viral spike from persistent demand; compare evidence, costs, conversion and quality before recommending a price. |
| Grandfathering | Preserve existing accepted prices and terms rather than silently switching everyone to a new rate. |
| Financial and acquisition analysis | Separate cash receipts, costs, recurring revenue, customer acquisition and cash reserves. |
| Forecasting | Compare plausible future demand against capacity and show uncertainty, rather than promising a revenue forecast. |
| Programming support | Organize versioned coach rules, weekly workload, actual feedback and safety holds; no automatic client prescription. |
| Product lifecycle | Propose, revise, pause and retire fictional products without deleting obligations or history. |
| Revenue-stream comparison | Compare future courses, downloads, memberships, affiliate income, licensing or group coaching with existing models. |
| Failure protection | Reject duplicates, missing inputs, stale approvals and conflicting records; tested local backup and restore. |
| Free-time optimization | Compare higher contribution with the least workload that meets a chosen contribution target. Include setup, maintenance, support, corrections and time off. |

Revenue is money collected before costs. Net receipts subtract payment fees and refunds. Contribution subtracts modeled direct cash and acquisition costs; it is not the same as full business profit, taxable income or money available for personal spending. A low-maintenance product still needs setup, updates, support and failure handling.

**Current limit:** these tools use fictional data. The product console is a disposable local rehearsal, not a live control panel. Six prospective revenue models have contracts/requirements, not implemented live adapters. Actual prices, owner-hour limits, demand and fulfillment time must be supplied from verified records. Real data integration, authentication, tenant separation, production backups and recovery, provider connections and actual customer portal remain future work.

[Scalability closeout](technical/SCALABILITY_AUDIT_CLOSEOUT.md) · [Product management closeout](technical/PRODUCT_MANAGEMENT_CLOSEOUT.md) · [Revenue models and time](technical/REVENUE_STREAMS.md)

## 7. How a new product or change gets introduced

1. Decide the purpose, customer, scope, price, delivery and time required.
2. Check existing services and customer commitments; choose a stable product identity and version.
3. Review the catalog, intake, payment, communications, fulfillment, safety, financial reporting and affected pages.
4. Test normal use, mistakes, unavailable services, payment conflicts, missing information and recovery. Preview and confirm the exact change.
5. Approve and release only after applicable gates pass; verify the actual deployed result.
6. Measure demand, total working time, quality and support burden. Adjust deliberately; retain old customer agreements.

Retiring a product means stop accepting new business while honoring or properly resolving existing obligations. Do not erase history or force an automatic refund/cancellation. An available price on a page is not permission to sell.

## 8. The quality rules and recurring reviews

The rules exist so BFit stays consistent when new guides, tools and services are added.

| Standard | The question it answers |
|---|---|
| [Purpose and journey](docs/BFIT-PURPOSE-AND-USER-JOURNEY.md) | Does this page do what it promises, without unnecessary questions? |
| [Human language](docs/BFIT-HUMAN-LANGUAGE-STANDARD.md) and [editorial](BFIT_EDITORIAL_STANDARD.md) | Would a beginner understand the next action? |
| [Design](BFIT_DESIGN_STANDARD.md) and [navigation](docs/BFIT-VISUAL-NAVIGATION.md) | Is the page easy to use, with consistent visual meaning? |
| [Programming evidence](docs/BFIT-PROGRAMMING-EVIDENCE.md) | Why is this training decision appropriate for this population and goal? |
| [Safety and exercise reference](docs/BFIT-UNIVERSAL-SAFETY-AND-EXERCISE-REFERENCE.md) | What should happen when training is uncomfortable, painful, uncertain or outside scope? |
| [Cross-guide consistency](docs/BFIT-CROSS-GUIDE-INFORMATION.md) | Do different resources teach compatible concepts? |
| [Change assurance (ECAS)](docs/BFIT-ECOSYSTEM-CHANGE-ASSURANCE-STANDARD.md) | What else could this change affect, and what evidence is required? |
| [Technical and scaling](docs/BFIT-TECHNICAL-AND-SCALABILITY-STANDARD.md) and [pricing](docs/BFIT-PRICING-AND-DEMAND-STANDARD.md) | Is the business change sustainable, secure and supported by evidence? |

The existing daily ecosystem audit monitors meaningful changes and unresolved defects. The monthly programming audit and research brief help revisit training evidence. These are review mechanisms, not automatic permission to publish, charge, prescribe or reprice. The coach remains responsible for consequential decisions. Automated checks cannot replace actual provider evidence, independent human review or physical-device checks.

## 9. What is ready right now?

Snapshot as of December 5, 2026. For current truth, check the linked records.

| Area | Status |
|---|---|
| Hub source and free resources | On main; specific device/reader and hosted checks are separate. |
| Storefront | Coming Soon preview preparation; current hosted parity should be verified when needed. |
| 36-offer catalog | Public/planning catalog, not 36 sales approvals. |
| Private acquisition and Lab | Existing systems; latest Work handoff records reconciled workbook and program mapping. |
| Stripe | 36 service products and 40 price options; 40 active Sandbox prices and 40 inactive live prices verified. Real checkout remains closed. |
| Business Gmail | Business account access verified; existing Mobility practice questionnaire email confirmed sent and received. One owner-only Mobility plan delivery was verified in Sent and Inbox and recorded in the existing ledger. |
| Forms and customer emails | Restricted draft routes and customer-message wording prepared, including coaching payment schedule preference and courtesy renewal reminder. The extended 3/6-month Sandbox checkout and paid-period/reminder rules are source-tested; installed Forms, Apps Script ownership, actual provider invoices and actual sending still need review. No automatic customer emails enabled. |
| Commercial implementation | Separate [PR #69 / latest handoff](https://github.com/vtrackstar/bfit/pull/69); draft, not a live launch. |
| Python/SQL backend preparation | [PR #78](https://github.com/vtrackstar/bfit/pull/78) merged; tests passed. |
| Product/revenue management preparation | [PR #79](https://github.com/vtrackstar/bfit/pull/79) merged; four post-merge workflows passed. |
| Real backend and customer portal | Not deployed. |
| Actual sales activation | Separate service-specific approval and applicable business, terms, privacy, tax, coverage, provider and delivery checks. |

For current commercial tasks, use the latest [Work handoff](https://github.com/vtrackstar/bfit/blob/bfit/sandbox-payment-intake-2026-12-04/handoff/launch-2026-12-05/FINAL-WORK-PASS.md). Do not rely on an old status paragraph to repeat an already completed test or decide a live action.

## 10. The owner's short checklist

When operating BFit: check open obligations first, handle safety and payment exceptions, complete approved work, record real minutes and outcomes, and review whether the system is saving time. When deciding to grow: ask whether demand is sustained, whether quality will remain high, how much work the offer creates, and whether a simpler option earns enough with fewer hours. Keep a reserve for rest and unexpected work. Before spending on new infrastructure, verify the actual bottleneck and the benefit of the upgrade.

Do not put customer identities, health answers, footage, payment credentials, private file links or actual financial records in this public repository. Keep private evidence in authorized systems.

**If you forget everything else:** the Hub teaches, the storefront explains the paid options, Stripe verifies money, the workbook tracks business, the Lab supports coaching, and the new backend is prepared to help analyze and automate responsibly later. The purpose is to build a business that serves people well without requiring the owner to work more and more hours.

---

Maintain this guide as a navigation map, not a duplicate source of terms. Update the review date and changed status rows when a material release or owner decision changes the ecosystem. Preserve private details outside GitHub.

## Verified December 5 release status

The Hub coaching page is published with two tiers and three billing schedules per tier. The exact Tiiny update is ready for the existing storefront. Until it is uploaded, the hosted storefront shows the previous coaching layout.

The fictional Mobility test is complete. The original private workbook contains the approved plan, one owner-only test email was delivered, and the delivery was recorded. Review the existing evidence before repeating any Sandbox action.

The coaching inquiry accepts an optional billing preference. The existing Apps Script core passed diagnostics, and the reviewed expansion code is installed. Private test mappings, provider-backed video and extended coaching verification, automatic emails and live release still have open steps. The billing update to the Acquisition Workbook has a verified candidate awaiting a desktop Excel check before the original is replaced.

[Current implementation evidence](https://github.com/vtrackstar/bfit/blob/bfit/sandbox-payment-intake-2026-12-04/handoff/launch-2026-12-05/FINAL-WORK-PASS.md) · [Published Hub coaching update](https://github.com/vtrackstar/bfit/pull/81)

## Manual operation while BFit scales
Owner decision December 5: run approved paid services manually first, then add automation as needed. You verify payments in Stripe, send the existing private questionnaires, prepare and deliver the service, record the transaction in the existing workbook and track due follow-ups yourself. The approved service-specific purchase sequence stays the same. No service is open merely because it has a price; applicable requirements and verified manual payment/fulfillment remain necessary. Deferred automation is now in [the scaling backlog](technical/scaling/AUTOMATION-BACKLOG.md); use the latest commercial handoff for actual launch evidence.
