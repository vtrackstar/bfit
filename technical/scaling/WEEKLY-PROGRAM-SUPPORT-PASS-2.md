# Weekly program support: pass 2 review — 2026-12-06

Status: expanded source copy and preliminary rendered checks; NOT approved for sending.

## Scope and changes
- Retained the 28 existing topic profiles and two proposed premade profiles; each now contains 12 distinct program-specific tips, 360 in total. Profiles are not proof of current product eligibility or exact product mapping.
- Removed the alternating two-tip rotation. Each non-final week has its own indexed tip; the final week uses a program-specific reflection. Generic weekly actions are suppressed where an overlap was identified.
- Keep messages focused on using the purchased plan: no sales pitch, implied personal review, guaranteed results, unnecessary automation disclaimer, new training dose or prescribed calorie target. Avoid equating a scheduled week with completed workouts. Individual coaching and credit-based video review are excluded.
- The copy has no external resource links or new commercial claims at this stage. Do not insert links until the actual public destination is checked. Preserve the coach signature and legal identity distinction.

## Checks performed
A synthetic in-memory plain-text assembly used each of 30 profiles, durations 4/8/12, all scheduled weeks, and three name fixtures (normal, absent, embedded newline). 2,160 render cases; zero failures of the selected assertions (missing content, unresolved placeholders, signature, subject week, repeated exact tip within body, selected misleading-language patterns, carriage returns); maximum 62 whitespace-separated words. All 30 tip arrays contain 12 distinct exact strings. Sample rendered hypertrophy/recomposition first, third and final weeks checked. This is not an installed renderer test or a manual read-through of all 720 profile/duration/week combinations.

## Remaining release gates
- Confirm exact Stripe product IDs, current approved descriptions, applicable duration and actual delivery/start trigger against fulfillment records; preserve personalized delivery promises. Proposed premade profiles must remain unlisted until the products themselves are approved.
- Conduct a separate full rendered human-language and safety review, including subtle repetition, conditional plan-specific instructions, accessibility/mobile reading and exact product compatibility. Fix any remaining awkward language rather than forcing generic coaching phrases.
- Implement scheduler in the existing private operational system; use a dry-run mode before owner-only delivery. No names or customer records in GitHub. Honor opt-outs, payment exceptions and pauses; use order + sequence + week as a stable key. Uncertain sends require reconciliation before retry, not blind resend.
- Verify sender identity, real delivery, applicable email compliance and all public surfaces; no storefront claim or live sends until gates pass. Regenerate Tiiny last; owner upload remains separate.

## Owner addition: purpose and consistency (v3)
Add a brief reminder of the customer's own reason for starting at ceil(duration/2), encouragement about returning to a manageable routine in the penultimate week, and a consistency-over-perfection closing in the final week. Replace the generic action at non-final milestones rather than lengthening the message; retain the program-specific tip. Resolve overlaps final > midpoint > late. Do not imply personal monitoring, completed training, guilt, or pushing through pain. In-memory recheck: 2,160 cases across all 30 profiles, 4/8/12-week durations and three greeting fixtures; zero selected assertion failures; maximum 75 words. Milestones verified as 2/3/4, 4/7/8, and 6/11/12 respectively. These are draft rendering checks, not live delivery or a completed human-language audit. Production scheduler must implement and test the same rule.
