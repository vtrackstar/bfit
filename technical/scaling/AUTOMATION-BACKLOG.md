# BFit automation and scaling backlog

Updated December 5, 2026. This is a Work handoff, not permission to deploy untested workflows or alter accepted customer terms.

## Reuse the working systems

PR #85 merged at fa1000219fcacfe6b7685cd28ce3d214ec73a9fe after six passing PR workflows. Owner confirmed the language-revised Tiiny upload; independent hosted verification remains outstanding. Verified 34 active one-time links (28 programs, six video reviews), 36 active prices, nine post-payment forms and one coaching inquiry. Premium $199 and Elite $499 every 30 days; no longer prepaid options. Only coaching requires questionnaire and owner acceptance before payment. Both existing email workflows are active and passed owner-only fictional tests. Preserve their one-action design; verify actual free-plan limits. No duplicate catalog, forms, workbook, scripts or paid-plan dependency.

Reuse the existing private Acquisition Workbook, Programming Lab, Forms, Apps Script and [PR #69 evidence](https://github.com/vtrackstar/bfit/pull/69). Earlier inquiry-first and longer billing assumptions are superseded.

## Work priorities

1. Reconcile Stripe payments, form responses and existing workbook with stable order/session IDs; never put private data, secrets or provider mappings in GitHub.
2. Implement unique event/order keys, atomic claim before sending, safe retries, ambiguous email delivery reconciliation, delayed payment success/failure, refunds/disputes, missing or invalid email, and mismatched responses. A durable step alone does not prove cross-event duplicate prevention.
3. Prepare draft plans using the existing Programming Lab and evidence standards; professional review and approval before delivery. Keep footage private, coaching acceptance manual and paid-period obligations accurate. Track actual time, capacity, deadlines, revenue and quality.
4. Implement the optional 72-hour benefit below only after approved assets, terms and delivery tests. Prefer existing native Google automation; verify installed script, account, authorization and limits. Preserve current live acknowledgement until tested.
5. Build owner exception queue, recovery, backups, versioned product mappings, contribution/capacity reporting and product lifecycle. Reuse existing technical modules; no unnecessary backend migration.

## Proposed three-day no-response benefit (not live)

Owner proposed an in-depth guide if no questionnaire response within three days. Recommended design: apply to 28 one-time programs only. Clock starts at verified payment. Send friendly reminder at 48 hours and supplemental guide at 72 hours if no matched completed response. Exact elapsed hours, separate from service delivery deadlines. Build versioned, offering-specific guides (or explicitly validated matched groups) covering training structure, adaptable examples, exercise selection, progression/regression, effort, recovery, equipment alternatives and safety. Not a generic free Hub link; clearly distinguish education from a personalized prescription. Never assume suitability; include pain, restrictions and urgent symptom guidance.

Supplement, not automatic substitution, forfeiture or refund denial. Keep personalized service available within agreed service window; review late responses and resolve exceptions before applicable deadlines. No new terms for prior orders. Disclose before future purchases and in initial email only once assets and delivery are ready. Video review: reminder and private footage instructions, not a guide replacing the review. Coaching: inquiry follow-up, no automatic acceptance/charge.

Draft reminder: Hey! I haven't received your training questionnaire yet. Whenever you're ready, fill it out here: [questionnaire]. Your answers help me put together a program around your goals, schedule and equipment. If you need help or more time, reply to this email. Thanks, Bryan — BFit Training.

Draft fallback: Hey! I noticed I haven't received your training questionnaire yet. In the meantime, I've put together a guide for your training goal that covers how to structure your workouts, choose exercises, manage your effort and make progress over time. You can use it to learn more about your training while I wait for your answers. Whenever you're ready, complete your questionnaire here: [questionnaire]. Once I've received all the information I need, I can put together your personalized program. If you need more time or have questions, just reply so we can work out the next steps. Thanks, Bryan — BFit Training.

Attach or provide authorized access to the approved guide; include order reference and actual service terms. No medical details in email.

Acceptance tests: isolated fictional data, fake clock, owner-only sends. Test 48/72-hour boundaries, response before/after threshold, incomplete/mismatched response, duplicate events, simultaneous response/send, delayed/unpaid/refunded/disputed payment, bad email, missing asset, provider failure, ambiguous delivery, safety hold, deadline, video/coaching exclusion and replay after restart. Recheck current payment and response immediately before sending; hold ambiguous cases for owner. Unique message key per order/type, auditable delivery, no silent closure. Do not send promises before verifying assets and policy.

## Launch verification separate from scaling

Hosted Hub/Tiiny browser verification remains inaccessible here. Stripe public terms/privacy settings require owner configuration; 0 of 34 links currently require terms checkbox. Verify approved public terms and effective disclosure before enabling. Registration, taxes and insurance remain independently unverified. Actual paid customer journey and secure fulfillment must be verified separately; synthetic tests are not real-order proof. No live charges, external test sends or synthetic rows in real ledger.
