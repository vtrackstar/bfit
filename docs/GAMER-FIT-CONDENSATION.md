# Gamer Fit condensation — release checkpoint

Baseline: d84883a8f255cbd818533b1174c4b141b54cbffc. Related issue #50 and PR #51.

Default page: 674,768 UTF-16 source characters vs 1,131,503 at baseline (40.4% reduction). This measures HTML source length, not compressed transfer size or actual reading time. The separate optional offline reference has 301,104 characters. Download size for both files combined is different from the default page size.

Implemented: 22 primary reading steps (7/6/9); 43 underlying section keys retained for compatibility; merged reading groups and saved-route migration; simplified meal and hydration explanations; central BFit Exercise Library as the authoritative online technique resource; lightweight local 115-movement directory with links and legacy anchor compatibility; separate downloadable exercise reference. Existing six workout programs, planner and storage keys intentionally retained. Offline reference is an extracted historical snapshot, not yet a generated canonical feed. Nine duplicate offline legacy aliases flagged by initial CI were removed; source-level offline ID uniqueness and directory coverage checked.

Release gates: verify all applicable exact-head workflows and job results, including static links, exercise IDs, browser navigation, saved progress, mobile/desktop layout, source-size budget and offline reference. Confirm current main base and exact approved head before merge. Verify public GitHub Pages after merge separately. Human first-reader review, physical-device testing and any further optional 400–500K optimization are not established by CI. The current condensation meets the original 40% source reduction floor; the more aggressive target is aspirational, not a mandatory gate unless separately agreed.
