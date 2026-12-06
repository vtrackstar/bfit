# BFit — Owner's start-here guide

**Read this first.** This is the plain-English map of BFit: what each part does, how the parts work together, what is ready, and what still needs to happen. You do not need to read the code to understand how the business operates.

Last reviewed: December 5, 2026, for the owner-confirmed Tiiny upload and current commercial synchronization in PR #85. Hub publication is still subject to release checks. This is an orientation guide, not a legal approval or a new source of product terms. Check current records before taking action.

[Open the Hub](https://vtrackstar.github.io/bfit/) · [Open the storefront](https://bfittraining.tiiny.site/) · [Repository home](README.md)

## 1. BFit in two minutes

Think of BFit as a car dealership with a workshop and a back office.

| Part of BFit | Think of it as | Its job |
|---|---|---|
| Training Hub | Showroom and learning center | Help people learn, choose a starting point and build confidence for free. |
| Storefront | Product and price menu | Explain what paid services cost, route one-time purchases to Stripe and coaching inquiries to the questionnaire. |
| Questionnaires | Customer consultation | Learn what the person needs and review suitability: after one-time payment, before individual coaching acceptance. |
| Stripe | Cash register | Process and verify payments when a service is authorized. Sandbox is practice mode. |
| Business Gmail | Customer service desk | Automatically acknowledge recognized paid one-time orders and send their questionnaire; notify the owner of coaching inquiries. Fulfillment and coaching acceptance remain manual. |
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
          Free Training Hub
          /              \
  Learn independently     Storefront
                            /    \
              Programs / reviews  Individual coaching
                     |                    |
              Stripe payment        Questionnaire
                     |                    |
              Automatic email        Owner review
                     |                    |
              Questionnaire          Accepted? Pay
                     |                    |
              Owner reviews and fulfills service
                           |
                 Delivery and follow-up
```

The one-time payment and questionnaire emails are enabled and owner-only tests passed. The coaching questionnaire comes before acceptance and payment. Payment is not clearance to train: review suitability and follow safety holds before authoring or reviewing a movement. Central tracking and full real-payment journey verification are still outstanding.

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

### Paid service catalog: current commercial model

The current catalog has **36 offerings**: 28 personalized programs, six video review packs and two coaching tiers. The owner uploaded the storefront with 34 live one-time checkout destinations; independent hosted verification and launch/compliance checks remain outstanding.

| Program group | Duration | Price | Programs |
|---|---:|---:|---|
| General Fitness | 4 weeks | $39.99 | Mobility, Conditioning, Weekend Warrior, Glutes, Foundation, Return to Fitness, Active After 50 |
| Physical Development | 8 weeks | $69.99 | Strength, Physique, Endurance |
| Athletic Development | 8 weeks | $89.99 | Speed, Jump, Agility, Athleticism, Power, Hybrid Athlete |
| Specialized Sports Performance | 12 weeks | $119.99 | Horizontal Jumps, Vertical Jump, 100m/200m, 400m, Speed-Based 800m, High Jump, Distance Running, Football, Basketball, Soccer, Volleyball, Wrestling |

Video reviews: exercise packs of 1/3/5 at $30/$80/$125; athletic packs of 1/3/5 at $55/$145/$225. A credit is a review of one movement, not a program week. Individual coaching is Premium $199 or Elite $499 every 30 days, renewing automatically unless canceled. Longer prepaid coaching options are excluded from current client-facing material. Coaching requires manual review and acceptance before payment. One-time programs and reviews have direct checkout followed by a questionnaire. Refer to current service descriptions and applicable terms; do not assume that a paid order is suitable or that catalog activation proves legal compliance.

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

Snapshot as of December 5, 2026. Verify current provider records before action.

| Area | Status |
|---|---|
| Hub and guides | [PR #85](https://github.com/vtrackstar/bfit/pull/85) merged; all six pre-merge and four post-merge workflows passed. Independent hosted deployment verification remains outstanding. |
| Storefront | Owner confirmed upload of language-revised HTML; independent hosted verification outstanding. |
| Catalog and Stripe | 34 one-time live links and two 30-day coaching prices verified previously; no public longer prepaid coaching. |
| Forms | One coaching inquiry and nine post-payment questionnaires published and revised for natural language. |
| Gmail and Zapier | Paid-order acknowledgement routes to the appropriate questionnaire; coaching inquiry notifies the owner. Both enabled; fictional owner-only tests passed. |
| Private acquisition and Lab | Existing systems; live order and questionnaire consolidation not yet completed. Reuse them rather than create duplicates. |
| Fulfillment | Owner reviews questionnaires, writes and delivers programs, arranges private video submission and accepts coaching clients. |
| Python/SQL backend preparation | [PR #78](https://github.com/vtrackstar/bfit/pull/78) merged; tests passed. |
| Product/revenue management preparation | [PR #79](https://github.com/vtrackstar/bfit/pull/79) merged; tests passed. |
| Real backend and customer portal | Not deployed. |
| Launch verification | Actual paid-customer journey, checkout terms acceptance, tax, registration and insurance verification remain outstanding. Standalone terms/privacy candidate is in [draft PR #86](https://github.com/vtrackstar/bfit/pull/86). |

The next Work session should integrate existing systems for fulfillment, central tracking and scaling; do not recreate checkout links, questionnaires or active email workflows. [Historical implementation evidence](https://github.com/vtrackstar/bfit/pull/69) remains useful, but older billing and inquiry-first instructions are superseded by the current model. Keep live provider records and customer data private.

## 10. The owner's short checklist

When operating BFit: check open obligations first, handle safety and payment exceptions, complete approved work, record real minutes and outcomes, and review whether the system is saving time. When deciding to grow: ask whether demand is sustained, whether quality will remain high, how much work the offer creates, and whether a simpler option earns enough with fewer hours. Keep a reserve for rest and unexpected work. Before spending on new infrastructure, verify the actual bottleneck and the benefit of the upgrade.

Do not put customer identities, health answers, footage, payment credentials, private file links or actual financial records in this public repository. Keep private evidence in authorized systems.

**If you forget everything else:** the Hub teaches, the storefront explains the paid options, Stripe verifies money, the workbook tracks business, the Lab supports coaching, and the new backend is prepared to help analyze and automate responsibly later. The purpose is to build a business that serves people well without requiring the owner to work more and more hours.

---

Maintain this guide as a navigation map, not a duplicate source of terms. Update the review date and changed status rows when a material release or owner decision changes the ecosystem. Preserve private details outside GitHub.

## Manual work while BFit scales

The owner reviews suitability, accepts individual coaching clients, writes or approves personalized programs, manages video reviews, resolves exceptions and records delivery. Purchase acknowledgement and coaching inquiry alerts already run automatically. Consolidate the existing private business logbook with payments and questionnaires before expanding automation. Work should reuse the existing [scaling backlog](technical/scaling/AUTOMATION-BACKLOG.md), not restart the commercial setup. Do not expose private records or assume provider limits are guaranteed; maintain the free-plan constraint where feasible.

## First customer — practical checklist

Before accepting orders, verify applicable business requirements, current public terms, private response/file access, and your ability to fulfill the service within its applicable window. Checkout being technically active is not proof of those conditions.

For a one-time purchase:
1. Check Stripe for the actual paid order, product, amount, email and payment date. Verify it is not pending, refunded or disputed.
2. Check the purchase acknowledgement in the business inbox and locate the existing questionnaire response by order reference and email. If missing after three days, send one friendly reminder manually; no automated reminder or substitute guide is currently enabled.
3. Record the order, payment reference, questionnaire status, due date and fulfillment status in the existing private Acquisition Workbook. Do not duplicate an order or assume the response is matched by name alone.
4. Review suitability and all answers. Stop and resolve pain, restrictions, uncertainty, eligibility or mismatched records before preparing anything. Obtain any necessary guidance or missing information.
5. Use the Programming Lab and approved exercise/evidence standards to prepare and review the program, or arrange private footage submission for a video review. Deliver through authorized private channels and record delivery, included follow-up, actual time and any corrections. Resolve exceptions before the applicable deadline.

For coaching, review the inquiry and availability first, agree on the applicable service terms, and only then send private payment instructions. Verify the paid 30-day period before starting. No automatic acceptance or checkout links for coaching have been configured.

## Work session focus

Start with the existing workbook and its data quality: pivot tables for the business dashboard, SQL for reconciliation and unique records, and Python for repeatable analysis, validation and program preparation. Zapier remains the current event/email bridge. Add JavaScript or new Apps Script only for a specific necessary gap that cannot be met by the simpler existing tools. See [scaling backlog](technical/scaling/AUTOMATION-BACKLOG.md). Keep all customer data private; examples used for learning or public portfolios must be synthetic or appropriately de-identified.

## Check the books and work queue

Use one row per verified payment or invoice in **Orders & Fulfillment**. Keep the same buyer ID on repeat purchases. Record the provider reference, service, amount, payment date, direct order expenses and actual minutes as they become known. Enter a zero only when you know the amount is zero. Record open disputes for review and keep the paid-through date for coaching.

Open **Dashboard** for current-month verified collections and the gaps to $10,000 and $15,000. Refresh the receipt and workload pivot after editing the ledger. Run the [private workbook report](technical/README.md#private-workbook-reconciliation) when checking duplicate references, waiting questionnaires, approaching deadlines or refund and fee gaps. Compare Stripe and Forms evidence when available. The report links exceptions to Excel row numbers and keeps the business workbook as the record you edit.

Use the report's seven-day workload before taking on more work. Start with overdue items and upcoming delivery dates, then record missing deadlines. Check remaining credits on partially delivered video packs. If the report finds a questionnaire in an export, update the workbook before considering a reminder. Resolve payment or response mismatches before preparing the order in the Programming Lab.

When the report shows evidence missing from the workbook, use the listed Stripe payment or Forms response reference to find the original record. Confirm the order and resolve duplicates before adding a payment or linking an intake.

Keep both current Zapier notifications active. Until cross-event claiming is verified in the actual email workflow, check Sent against the order reference before retrying an ambiguous acknowledgement. For missing paid questionnaires, use the private report's optional 72-hour reminder list. Recheck Stripe, the response record and Sent before sending one manual reminder, and record its date in the workbook. You still decide safety, fit, coaching acceptance, final programming, delivery and refunds.
