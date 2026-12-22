# Quality, release, rollback and troubleshooting

**Current development source (candidate #247):** `technical/post-release/verify_current_guest.py` checks exact reviewed live package inventory and offline cohort; the readback workflow uses the existing production HTTPS verifier for guest boundaries and security headers. It emits a distinctly named nondeploying source archive. Do not substitute the old importer/sealed rebuild/pre-release preflight artifacts for the current app. Consumer-level builder migration and fresh candidate qualification remain open.

**Combined production release:** use the exact qualified current normal/recovery workflow, `.github/workflows/unified-progress-production.yml`, after fresh source and live baseline reconciliation and explicit owner approval. [PR #247](https://github.com/vtrackstar/bfit/pull/247) proposes replacing the obsolete importer production workflow with a fail-closed notice; until adopted, do not dispatch the older workflow or repin its automatic legacy rollback. It already rejects the active deployed version. This does not authorize any release.

**After verified combined guest deployment:** conduct the [post-deployment archival audit](../archive/README.md#phase-2--comprehensive-post-deployment-audit-owner-requested-pending). Preserve the last compatible verified release/recovery assets and existing records before any destructive cleanup; this is post-release maintenance, not a new release admission gate.

**December 21 clarification:** Read [current state](../BFIT-CURRENT-STATE.md) for active candidate and provider readback. A green Cloudflare branch integration, merged PR, no-deploy host staging run, or successful package is not evidence of live activation or exact asset parity. Record actual traffic deployment ID/version, candidate/source fingerprint and observed assets separately; never rewrite previous verification as current. Keep applicable exact-head checks, physical-device acceptance, owner authorization and exact `DEPLOY-BFIT-GUEST-BETA` confirmation intact. Documentation-only reconciliation is not publication approval.

[Packet index](README.md) | [Current state](https://github.com/vtrackstar/bfit/blob/main/docs/BFIT-CURRENT-STATE.md) | [ECAS](../BFIT-ECOSYSTEM-CHANGE-ASSURANCE-STANDARD.md)

## Before opening a PR
1. Confirm owner scope, current main and owning branch, live baseline, exact source and dependent generated outputs; inspect other PRs for conflict. Agree acceptance criteria and tests, including unchanged behavior.
2. Classify ECAS applicable domains (language, evidence, programming, safety, journey, UX, data/privacy, commercial and release); record why each excluded domain is not applicable. Do not require unrelated research for a typo, but do not omit relevant domains.
3. Work in an isolated branch, review `git diff`, `git status` and staged files. Add only intended paths. No private artifacts, generated diagnostics or secrets. Commit clear purpose; use draft PR when not ready.
4. Record before/after, exact candidate SHA, test environment, commands/results, manual gaps, expected deployment scope and rollback. Link to actual tests and candidate, not a historical green check.
5. Review PR Checks and Files changed. Fix genuine source defects and re-run affected checks; do not disable guards, alter tests to mask bugs or blindly merge a diverged branch. Reconcile base changes and retest exact accepted revision.

## Reproduce site CI
Observed site-smoke-tests.yml uses Node 22, separate pinned Playwright lockfiles, and does not expect a root package.json or package-lock.json. In a disposable clean checkout only (shell examples):
```sh
test ! -e package.json && test ! -e package-lock.json
cp .github/qa-locks/site/package.json .github/qa-locks/site/package-lock.json .
npm ci --ignore-scripts --no-audit --no-fund --registry=https://registry.npmjs.org
npm audit --audit-level=high --registry=https://registry.npmjs.org
npx --no-install playwright install --with-deps chromium
node scripts/audit-site.mjs
node scripts/audit-exercise-library.mjs
node scripts/sync-bfit-design.mjs --check
node scripts/sync-bfit-app-guide.mjs --check
node scripts/prepare-bfit-app-release.mjs --check
node scripts/check-purpose-journey-inventory.mjs
node scripts/audit-journey-contracts.mjs
node scripts/editorial-smoke.mjs
node scripts/audit-milestones.mjs
node milestones/first-pull-up/test-engine.cjs
node scripts/audit-free-programming-scenarios.mjs
node scripts/audit-program-data.mjs
node scripts/browser-smoke.mjs
node scripts/hub-release.mjs
node scripts/app-guide-browser.mjs
```
Read [.github/workflows/site-smoke-tests.yml](../../.github/workflows/site-smoke-tests.yml) for all other relevant suites, tool pins, shell/OS and browser requirements. The above is a subset, not a substitute for CI. On Windows use matching PowerShell commands or CI. Do not overwrite existing package files or commit copied QA files. Some suites inspect actual public URLs/forms read-only; distinguish from offline/synthetic runs. Review screenshots manually when relevant.

## Acceptance matrix
| Change | Minimum applicable verification (plus ECAS) |
| --- | --- |
| Copy/navigation | Static/link/design/editorial; direct and guided routes; phone/desktop/accessibility; actual unchanged semantics and app boundary |
| Training rule | Engine/fixture and browser flows; baseline vs new rules, eligibility/pain/recovery, actual vs plan, old data, missed sessions, coach approval |
| App runtime | Exact assembly and source provenance, package inventory/seal, browsers, stale tabs, local writer, downgrade/rollback, existing records, negative journeys |
| Offline | Active worker, offline download/open, cache version/coexistence, update/reconnect, interrupted storage/write, physical installation if claimed |
| Identity/database | Versioned migration, least privilege/RLS, guest preservation, cross-user deny, expiry/logout/replay/conflict/deletion, staged and actual hosted evidence |
| Nutrition | Source rights, units/portions, log/edit/history/recipes, old and new data, archive, shared authority/offline boundaries, separately tested sync if included |
| Commerce | Exact original/offer mapping, terms/safety/privacy, links, no real transaction, idempotent synthetic workflow, separately authorized provider tests and hosted journey |
| Analytics | Synthetic SQL/Python tests, source/units, missing values, duplicates, reconciliation, actual private data only with authorization |
| Documentation | Correct relative links and scope, branch labels, no secrets, no runtime changes, actual commands match selected workflow |

## Release decision and deployment are separate
- GitHub Pages Hub: inspect current configured source/workflow (README identifies main). Owner-approved exact PR, checks, actual Pages deploy evidence, signed-out route/readback and changed journey. Don't assume a merge proves publication.
- Cloudflare app: select current reviewed assembly, verify manifest/byte inventory, source fingerprint, owner scope and release admission, protected environment and actual provider version. Use exact workflow associated with accepted candidate; do not deploy a private diagnostic. Verify actual HTTPS routes/assets, browser/offline/storage scope and disabled feature boundaries. Record public vs staged and exact provider readback. Update app-guide config/generated copy only for verified features; note physical device gates independently.
- Tiiny storefront: exact original and approved publication artifact, manual replacement and actual host verification per website guide.
- Supabase/accounts: review authorized migrations and rollback and permissions; staging is not admission. No real user or provider writes unless separately authorized, no manual flipping flags to bypass qualification.
- Stripe/Forms/email: no provider activation from a code PR. Preserve actual contracts and obligations. Verify authorized real-world checks separately from fixture results.

Release checklist: exact approval and version, applicable ECAS pass, required reviewer, verified artifact/rollback, current expected host/environment, no unresolved material blocker, explicit deployment scope, public smoke/negative checks, release notes and current state update. For partial releases list unavailable features. If a host requires owner-only authorization, pause at that exact boundary, record evidence and request the minimum action; don't pretend it passed.

## Incident and rollback
1. Stop expansion; preserve evidence (time, affected routes, exact release/provider versions, recent changes, sanitized symptoms, observed scope). Do not include customer info in public tickets.
2. Determine whether data is at risk, payment/identity affected or only presentation; notify owner promptly, use authorized containment (read-only/maintenance or disable affected feature if approved). Do not guess or repeat live writes.
3. Identify last compatible known-good source/artifact. Code-only safe revert via reviewed PR rather than force-push; provider rollback uses the previously verified compatible artifact and authorized account. Database/data migrations require version-aware recovery plan; never revert schema blindly or reactivate stale writers. Preserve original records and reconcile subsequent writes. No clearing local storage as routine troubleshooting.
4. Verify rollback or fix against actual host and old/new fixtures; confirm customer obligations and data unaffected or appropriately addressed. Capture evidence and root cause, update continuity and changelog, add focused regression.
5. If actual rollback is unavailable, document blocker and contain scope; do not claim restored.

## Troubleshooting quick index
- 404/blank: confirm correct repo/branch, generated path, base prefix, actual host and deployment. Look at network/console, worker scope and exact artifact. Don't assume path guessed from hosted URL exists in Git.
- Fingerprint/guard failure: compare changed source/transitive inputs and current evidence. Never copy old seal or fabricate release evidence.
- CI failure: first meaningful assertion, lock/tool version, fixture and exact ref; inspect logs and reproduce; distinguish infrastructure and product failure.
- Lost-looking history: stop writes, keep existing browser/origin/profile and backups, inspect authority/read-only export; do not clear, uninstall or import blindly.
- Provider permission/owner gate: verify account, mode and least privilege; request narrow owner action, preserve disabled gates; do not route around restrictions.
- Source unavailable: use security/recovery procedure; exact verified bytes only, not filename similarity.
