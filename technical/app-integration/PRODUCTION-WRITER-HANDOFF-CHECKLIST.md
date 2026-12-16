# Production writer handoff
Staged only. No production write activation.
The four existing website training routes must lead to the same canonical authority, with no independent localStorage writers in the admitted release. Verify exact artifact and route behavior, not a source scan alone.
Old cached pages and already-open tabs are not controlled by replacing HTML on GitHub Pages. An unchanged scan or service worker update is not proof that old pages cannot write. Do not claim complete exclusion until tested and supported by an actual enforcement boundary. Where impossible, hold integrated write release and preserve existing website training; a narrower navigation-only release would require owner scope approval.
Migration: retain originals, capture exact baseline, validate native history and safety holds, quarantine conflicting or unknown records. Never initialize over an existing authority. Observe legacy changes before and after transactions; observation is detection, not exclusion. Do not remove user data to force cutover.
Rollback: same authority compatible reader/writer or read-only maintenance. Never reactivate legacy writers after migration.
Evidence: bind all four route tests, stale-tab, offline cache, migration and rollback to the same artifact and baseline. writer-handoff-review.mjs cannot authorize writes even if all evidence passes.
