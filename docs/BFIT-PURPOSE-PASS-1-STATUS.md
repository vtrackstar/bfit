# Purpose audit — Pass 1 work in progress
Baseline main: 497c6b59b5bc76f870ae85d76164221e51c60c6b; framework parent: 3893ed1268115bb5811079f50e70a05cb6b8895f.

## Candidate changes
- J03: two chair-stand links now open the canonical Sit-to-Stand entry BFIT-00150; keep existing NHS and in-guide instructions. Confirmed entry in catalog.
- J04: shared explicit current approved coaching CTA for both read-only probes; static test compares it with actual source.
- J05: hard fail only for provider-specific definitive Google Forms closure, including closedform redirect. Ambiguous external status remains REVIEW and requires owner release signoff. No submissions or notifications tested.
- J06: draft input and state policies per journey, static inventory/contract gates, first independent browser test using visible Learn CTA through all 12 steps, storage before/after, finish and Skill Tree entry. Existing guide-specific tests retained.
- J01/J02: preserve merged Gamer Fit navigation; new regression does not alter it.
- J07: offline reference equivalence and other purpose risks remain open.

## Remaining before Pass 1 close
Complete resource-specific required/optional fields, exact selectors, expected outputs, storage key allowlists, and acceptance rules. Run broader equivalent-pattern scan in batches (initial 24-page connector batch exceeded tool call limit), resolve verified issues, review offline reference, add tests for the remaining journeys or link exact existing coverage. Verify new tests on exact candidate CI; test failures must be diagnosed, not suppressed. Confirm ambiguous external form status manually before release. Pass 2 and Pass 3 have not begun. No main merge or publication authorized in this commit. Inventory counts are not tested-journey counts.

## Added scope — visual hierarchy (J08)
Owner requested shape and size be included because styling can steer clicks. All 87 journeys now have a draft visual contract and must be checked for role, priority, geometry, position, responsive states, and misleading affordances, using BFIT_DESIGN_STANDARD.md and docs/BFIT-VISUAL-NAVIGATION.md. Existing design tests remain; extend with independent contextual role expectations and rendered screenshots. No style defects claimed or CSS changed in this scope update; actual audit and first-click review remain pending. Include in all three passes, not a fourth pass.
