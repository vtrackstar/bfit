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

## Pass 1 continuation — source and visual hierarchy
- Previous candidate ddbf84f8d69f04aded01f6df83c0aa9894f2621b: all five reported checks successful (site audit, 5K, coaching, Conditioning Chromium and WebKit); new changes require fresh exact-head checks.
- Narrow literal anchor scan completed in four batches, all 24 pages: no additional candidates matching previous specific movement detour / obsolete form patterns. Generated controls and broader semantic issues remain pending.
- Offline reference: 115 unique exercise article IDs all occur in Gamer Fit source; 129 distinct linked central catalog IDs all present. This does not establish instruction equivalence or offline behavior.
- J08 source-confirmed hierarchy mismatch: educational Conditioning hero privileged companion workout CTA over reading. Candidate gives Start learning primary styling and preserves secondary Browse lessons and Find my first workout. No change to programming or safety.
- Contextual rendered role checks and remaining dynamic states are still required. Real novice click behavior has not been measured.

- Recovered Conditioning correction onto branch after previous GitHub update error. Six initial visual action groups registered (Conditioning, companion, Mobility, Gamer Fit, Macros and Coaching), with explicit roles/selectors and geometry/style comparisons across four widths plus screenshots and measurement JSON. New tests pending exact-head CI. Remaining groups and generated states still require review.

## Further Pass 1 work — full-page visual inventory
- Previous candidate 8e58a2c9bd8e1962372586a6d1b0ba540e7653c0: all five exact-head checks passed, including the initial visual suite and independent Gamer Fit Learn flow (site smoke run 46860942711).
- J09: Foundation reset confirmation had the destructive button styled as the primary action and listed before the safe cancel. Reordered and swapped existing button classes so Keep my choices is primary. Confirmation text, explicit Reset everything action, data logic and focus behavior retained. New hard-gated check exercises opening and cancelling without saving or deleting.
- Added source-specific action groups for the other 18 HTML pages, plus Foundation confirmation. Total 25 groups across 24 pages, four widths: 7 hard-gated groups, 18 diagnostic groups. Diagnostic observations must be triaged; selectors, geometry or affordance candidates do not constitute a verified pass or automatic defect. Utility pages intentionally allow ordinary links and smaller inline controls. Full generated/returning/recovery states and independent human review remain outstanding.
- No claim that Pass 1 is complete; expanded tests need exact-head CI, diagnostic report review and remaining resource-specific input/state contracts. No change to workout programming, storage schemas, coaching prices or published main.

## Resource-specific acceptance checkpoint
- 87 task-specific draft acceptance contracts now identify input necessity, intended state boundary, concrete outcome and forbidden behavior. 44 have a named inspected existing or newly authored assertion; other entries retain explicit coverage gaps. These are not completed user-journey tests; field-level input and exact key allowlists still need validation.
- Confirmed Macros starter XLSX link matches a repository file. Native workbook calculation/usability remains pending.
- Extended independent tests to exercise a populated Gamer Fit reader note through the full Learn route and return to Skill Tree; exact Sit-to-Stand deep link with intentionally conflicting saved Library search; invalid exercise destination recovery. New checks require exact-head CI.
- Added structured diagnostic findings to workflow logs, in addition to screenshot/measurement artifacts, to make future triage possible without downloading ZIPs. Previous candidate site job had not reached browser tests when checked; no diagnostic results yet available. Do not claim Pass 1 complete or publish.

## Verification and concrete defect corrections
- Candidate a7c21a90dbf17130a74548a523cbd1689dacd1a0: all five jobs passed. Log 143392402808 contains 28 PASS visual-purpose cases, 72 REVIEW diagnostic cases, the three initial Gamer Fit CTA-to-exit checks, and a signed-out form inspection that saw both plans and an open form. Diagnostic cases still require interpretation, not counted as passed. No submission or email delivery tested.
- Candidate 903182cc451e92c83d3af537fdc6a972d6bacb24: audit job 143394852962 failed in the hub card test, waiting for full load at Your First Push-Up. No proof of a production navigation defect: source href is correct, preceding candidate passed, and third-party content can delay load. Isolate external requests for this local test, keep actual card click, exact path, HTTP 200 and content assertions, capture actual URL and failure screenshot. Do not suppress failures.
- J10: source-confirmed Library recovery defect: invalid exercise message was written to feed-status, which refresh overwrites regardless of missing destination. Introduce separate route-status, clear after new search/reset or successful reference, preserve during refresh. Test explicit invalid link, catalog retry and new search.
- Run independent purpose browser job in parallel with site audit; visual measurements still run if journey test fails (provided browser installed), without treating failure as success. This avoids losing diagnostics when another gate fails. Trigger existing Macros/Mobility workflow on purpose-contract edits; no content or data schema change. Fresh checks pending.
- Remaining: triage 72 diagnostic cases with structured logs, run full generated/returning journeys, finish contract details and coverage gaps, manual reader/assistive technology review, exact-head regression and deployment verification. Do not publish yet.

## Rendered diagnostic triage and targeted repairs
- Exact head 9772c56e3f98236e111515221af89c21d5776968: independent purpose job 143397354446 completed success; all 28 mandatory visual cases and saved-state/reference journey tests passed. All 72 structured diagnostic records collected and examined for flagged geometry/affordance issues. Four flags, all the same Athleticism readiness card underline at 320/390/768/1366. Other records contained no geometry/underline candidates. Reviewed entry-group role/size/fill data; this is not a human screenshot or first-click evaluation.
- J11: remove underline from Athleticism home path-choice cards only. Preserve link, readiness wording, geometry, border and colors. Promote this group to hard priority/geometry check.
- J12: Build Your Mobility fresh screen falsely offered saved-workout resume; conditionally show resume only when settings or plan exist. Returning users see Change my routine and saved workout; a saved no-extra-exercises result says Review my routine choices. Existing task navigation remains accessible and training/state schema unchanged. Add fresh/saved/reload/empty-result tests.
- Mapped 14 additional journeys to inspected existing or extended tests; 58/87 now have named assertion evidence, not full journey certification. Prior Macros, Mobility engine/browser, coaching, 5K and both Conditioning browser jobs succeeded. Main site audit still running when checked. New candidate requires fresh checks.
- The 72 initial diagnostic records are now triaged for their measured entry-state checks. Remaining: exact-head regression, resource-specific unmapped/dynamic flow tests, actual human first-click and screenshot review, offline technique equivalence, native workbook usability, publication. Do not claim full Pass 1/2 completion solely from these results.
