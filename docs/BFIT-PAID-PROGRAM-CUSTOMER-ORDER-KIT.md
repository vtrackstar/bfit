# BFit manual customer order kit — v0.1 (2026-12-04)
Internal template, no actual customers or send actions. Owner approved service commitments (HO-016 v0.2, see terms draft); US adults 18+ and service policy approved (HO-021/022/023); actual legal operator, jurisdictional applicability, privacy practices, program signoff and Stripe verification are still open. Keep the existing private Acquisition Workbook Order fulfillment as the financial source of truth. This is a copy-per-order checklist/record, not a second ledger; no duplication of revenue. Store the filled record in restricted business storage, never GitHub/Tiiny or the public exercise feed.

## A. Restricted per-order record (blank)
- Inquiry ID / order ID / buyer ID:
- Service ID (S13 Mobility, S14 Conditioning, S15 Weekend Warrior, S16 Glutes):
- Customer contact (restricted); response ID and questionnaire version; private intake pointer:
- Date received; notice version/acknowledgement; separate suitability disposition and reviewer/date:
- Case ID, linked accepted intake version; primary goal and service fit (use pseudonymous Lab record for programming details):
- Offer: price, applicable tax, exact total, currency, terms version, delivery deadline, acknowledgement date/reference:
- Payment: private processor reference, verified status/date, amount/currency match, duplicate/refund/dispute status (no card details):
- Coach-approved program ID/version, linked intake version, QA date/reviewer:
- Isolated delivery copy, recipient access check, download test, actual sent date and delivery reference:
- Actual elapsed minutes: review / authoring / QA / delivery / corrections (record actuals; no guesses):
- Clarification deadline, correction/refund outcome, closure date:
- Optional feedback preference; separate secondary-use permission status/version/date/withdrawal (default none; do not infer consent):
- Retention review date and decision, remaining legal recordkeeping need:
Only the necessary pointers and operational statuses go into this record. Keep full responses in Forms, actual plans in isolated copies, financial amounts/fees/minutes in existing ledger and pseudonymous programming information in the permitted private Lab. Do not put raw symptom details in the order or email.

## B. Manual messages — copy and personalize, do not automate
### Receipt / clarification
Subject: BFit — your program request
Thanks for submitting your request. I'll review your goals, current training and available time before sending an offer. [Specific necessary clarification, if any.] I'll contact you at this email about the next step.
### Suitable request / offer before payment
Subject: Your BFit program offer — [order ID]
I can put together [product] around [agreed goal and schedule]. You'll receive one personalized [selected duration]-week downloadable program for [exact total and currency, including applicable tax]. Delivery is within three business days after we have complete accepted information and confirmed payment. You'll have seven calendar days after delivery to email questions or request corrections. Ongoing coaching is separate.
Please review [exact approved terms/version] and [privacy notice/version]. Reply confirming the program, final price and terms before I send payment instructions.
### Payment invitation (after acknowledgement and all launch gates)
Subject: BFit — payment for [order ID]
Thanks for confirming. Your one-time total is [exact amount and currency]. Please use this payment invitation for this order: [verified order-specific Stripe link or invoice]. After I confirm payment, I’ll send the detailed questionnaire. I’ll begin writing your program once I’ve reviewed your complete answers and confirmed that we can proceed.
### Hold or unsuitable request
Subject: BFit — your program request
[If appropriate: Based on your answers, please stop the affected exercise or workout and obtain guidance from a qualified healthcare professional before returning to affected exercise. For emergency symptoms, seek emergency help immediately.] I won't request payment while suitability is unresolved. [When appropriate: a free resource may be enough for your current goal.] If your circumstances change, you may contact me for a new review.
Do not diagnose, send urgent medical responses as a substitute for immediate guidance, request unnecessary medical information, or imply future clearance. Early hold branches normally have no contact collected; only send if customer supplied a suitable contact separately.
### Payment verified
Subject: BFit — payment received for [order ID]
I've confirmed payment of [amount/currency] for [product]. [If detailed intake is not yet accepted: Please complete the private questionnaire at [verified form link] using [order reference]. I’ll review your answers before I start. The delivery window begins once I have the complete information I need and can accept it.] [If intake is already accepted: Your program is due by [specific date]. I’ll email your private copy when it’s ready.]
### Delivery
Subject: Your [product] program — [order ID]
Your plan is ready: [recipient-restricted delivery link or approved isolated attachment]. Download and save your copy. Start with the introduction and the first week's schedule; use the effort and adjustment guidance as you train. If you have questions about the instructions or need a correction to the original request, email me by [seven-calendar-day date]. If access fails, let me know.
### Cancellation / correction
Subject: BFit — [order ID] update
I've received your request. [Confirm whether authoring began and the applicable remedy under the agreed terms.] [State actual refund status and amount only after confirming with processor.] I'll confirm any correction or remaining delivery step by email. Nothing limits applicable rights.
No mass sending, no mailing list enrolment, no sensitive questionnaire details in the subject/body, no payment or delivery claim until verified.

## C. Minimal data and account controls
1. Before launch: verify account identity, two-factor authentication, access/sharing and recovery settings privately. No public response summaries, no shared raw-response sheet, no default respondent collection of account email, no unnecessary external analytics or scripts in catalog. Configure Forms owner notifications through Responses settings only after verifying that notification content contains no sensitive answers; otherwise check Forms manually. No duplicate or forwarding triggers. Keep requests closed until final privacy notice reflects actual providers, permitted audience, actual operator and data practices.
2. Each request: use approved notice/version, explicit request-review acknowledgement and minimal suitability answers; decline or missing acknowledgement does not qualify. Do not interpret a submitted form as suitability, agreement to an offer or consent to secondary use. Verify form routing and terminal submission behavior with fictional cases before real collection. Contact only in suitable progression path. Raw response access owner-only unless properly authorized; no real client data in AI prompts or public repo.
3. Each accepted order: record exact offer acknowledgement and verify unique processor reference directly. Restrict delivered copy to intended recipient, avoid master and unrelated records. Preserve case/version identity; log time and financial activity in existing workbook. Review actual delivery privacy on a controlled test recipient first.
4. Retention proposal: unaccepted requests/held fictional submissions reviewed promptly for deletion when no operational/legal need; accepted intake/program review 90 days after block completion; payment and dispute/tax records retained as legally necessary. Owner must approve periods and verify deletion across Forms, Drive, email, linked sheets and any copies/backups. Never promise automatic complete deletion. Use a minimal dated deletion/retention review log with record class and pseudonymous ID, decision and rationale; do not copy sensitive content into log.
5. Privacy requests/incidents: verify identity proportionately, restrict access, preserve necessary evidence without unnecessary copies, check relevant obligations and deadlines with qualified guidance, respond and document action. If unauthorized access is suspected, pause new collection, secure the affected account, determine data and recipients, check applicable notification requirements; do not assume a rule applies or is inapplicable. FTC: https://www.ftc.gov/business-guidance/resources/collecting-using-or-sharing-consumer-health-information-look-hipaa-ftc-act-health-breach and https://www.ftc.gov/business-guidance/resources/data-breach-response-guide-business . These are issue-spotting resources, not a legal certification.
6. Secondary use: not part of ordinary fulfillment. No learning export unless separate specific opt-in, purpose, retention and withdrawal handling are agreed and verified. No permission inferred from optional feedback, preview preference or purchase; do not use identifiable customer data in repository or research.

## D. Form preparation
Existing owner-created forms remain unpublished/closed. stage-customer-copy.gs includes prepareBFitCustomerForms; fill approved notice/operator/versions only after actual privacy decision. It requires four existing saved v0.2 draft IDs/maps, unpublished empty forms and all preflight checks; updates copy, adds versioned request-review acknowledgement at start, preserves old contact item ID with validation and explicit optional feedback/preference, leaves secondary-use permission ungranted, and never publishes, sends email or creates payment links. No real run verified yet. It deliberately leaves “Requests closed” messaging; remove only during coordinated release with owner authorization. Real Forms branching and permission checks remain mandatory. The existing closed-preview function is optional and need not be run first. Do not run buildBFitDraftForms again or make a second project. Google methods checked against https://developers.google.com/apps-script/reference/forms/form and https://developers.google.com/apps-script/reference/forms/paragraph-text-validation-builder . Before publishing check agreement with approved notice; verify actual acknowledgement, hold/urgent/underage, stale branch, contact validation, optional preference, safe completion and private response handling. No customer requests until all gates pass.


## Current implementation reconciliation — 2026-12-04
Use [the pre-Work decision reconciliation](BFIT-PREWORK-DECISION-RECONCILIATION-2026-12-04.md) for the current restricted implementation sequence and policy status. Prior complete-intake-before-payment language is the conservative earlier contract, not an instruction to duplicate the new short-screen/detailed-intake workflow. The new route may be exercised with fictional Sandbox cases; the effective customer terms, final suitability/refund handling and release gate must be reconciled before real orders. No actual payment or collection is enabled by this document.
