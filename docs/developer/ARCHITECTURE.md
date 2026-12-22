# Architecture, source ownership and local setup

**Current-source override (Dec 21):** Consult the [latest current-state entry](../BFIT-CURRENT-STATE.md) for selected main and active candidates. Hub is Pages; the app is an assembled Cloudflare Worker package; storefront and private systems have separate authorities. Find actual package build, source paths and deploy guards on the selected ref, rather than assuming historical branch-only paths exist on main. The app guide's public URL is `https://bfit-app.trainwithbfit.workers.dev/bfit/app/app/index.html`; confirm actual host and fingerprint before release. No connected service admission by this guide.

[Packet index](README.md) | [Live continuity](https://github.com/vtrackstar/bfit/blob/main/docs/BFIT-CURRENT-STATE.md)

## System boundaries
Public Hub (GitHub Pages) teaches and routes people to resources, app and separate storefront. The app is a browser/PWA training companion hosted separately on Cloudflare; public release is not a native app-store package. Website and app may share source logic and assets but do not automatically publish together. The storefront is a separate Tiiny-hosted HTML artifact maintained from an approved owner-controlled source. Stripe is payment authority; Forms collect appropriate intake; approved email/automation acknowledges or routes orders; the private Acquisition Workbook records fulfillment and the Programming Lab supports coach decisions. Supabase/connected identity is a gated workstream, not a declaration of availability. Python/SQL technical demos are not the live sales ledger.

```text
Hub -> guides / milestones / exercise library
    -> app guide -> separately deployed app -> local workout/food/habit storage
                                            -> optional connected account/sync (gated)
    -> storefront -> Stripe / inquiry -> forms -> authorized operations -> fulfillment
Source & contracts -> generated output -> CI -> separately approved host deployment
Private records remain in owner-controlled systems.
```

## Map (verify at selected ref)
| Path / system | Responsibility and edit direction |
| --- | --- |
| index.html, start/index.html, guides/, milestones/ | Public static HTML/JS/CSS; education, example weeks, goal-based adaptive resources; preserve old URLs and data |
| milestones/README.md, milestones/BUILD_STANDARD.md, individual manifests | Resource contracts, test gates, engines and owner decisions |
| exercise-library/catalog.json, exercise-library/app.js | Stable exercise IDs and lookup; verify dependent references and generated snapshots |
| assets/bfit-design-manifest.json, shared/, BFIT_DESIGN_STANDARD.md | Shared style and navigation; generate design copies, don't patch every snapshot |
| shared/guide-navigation.js, config/bfit-journeys.json | Destination meaning, context, return paths; review link/anchor contracts |
| shared/safety-ledger.js, shared/manual-safety.js | Safety state and holds; reconcile with resource-specific engine before touching |
| services/index.html, coaching/index.html, config/bfit-program-catalog.json, config/bfit-video-review-catalog.json | Public metadata/closed fixtures as applicable; not automatic checkout authority; compare current actual catalog and approved private terms |
| config/bfit-app-guide.json -> scripts/sync-bfit-app-guide.mjs -> app-guide/index.html and Hub teaser | Public feature/release record and generated copy; never fabricate evidence |
| technical/app-integration/, technical/native-reliability/, technical/offline/ | Assembly, common writer, compatibility and offline workstreams on relevant development refs; find current candidate via continuity, not a guessed app/ path on main |
| technical/nutrition/ | Nutrition model, source evidence, diary and integration on nutrition/development refs; current live subset separately qualified |
| technical/README.md, technical/bfit/, technical/sql/, technical/tests/ | Synthetic analytics, SQL contracts and local read-only operations; private records stay private |
| scripts/, .github/workflows/, .github/qa-locks/site/ | Tests, builders and pinned QA tools; workflows supply actual commands |
| scripts/maintenance/README.md | Read-only repository inventory/drift tooling |
| docs/, CHANGELOG.md | Standards and historical evidence; current state is a single linked file |

## Get a clean checkout
Use Git, an editor, Node 22 for the observed site workflow, Python 3.11+ for the technical suite (maintenance 3.10+). Check current workflow/runtime versions first. Commands are shell examples; substitute python3 or py on your system.
```sh
git clone https://github.com/vtrackstar/bfit.git
cd bfit
git fetch origin --prune
git status
git log -1 --oneline origin/main
git branch -r
git switch -c docs-or-feature/short-task origin/main
git ls-tree -r --name-only HEAD
git grep -n -i 'the feature or field you are changing'
git log -- path/to/file
```
If you are joining an active workstream, use its agreed ref instead of main. Coordinate before editing same files. For a local static preview from repository root:
```sh
python -m http.server 8765 --bind 127.0.0.1
```
Open http://127.0.0.1:8765/ in a separate test browser profile; stop with Ctrl+C. Root preview is not exact /bfit/ path or HTTPS, service-worker or device proof. Never serve private workbooks or credentials. External links can be live; do not transact in tests. For generated app packages use exact selected workflow build instructions in a disposable checkout, not an ad hoc copying of HTML.

## Source identification procedure
1. Read current state and actual PR head. Identify published version, owner decisions and actual affected audience.
2. Locate path via git ls-tree, git grep, file history, imports, manifests and generator. Inspect references and generated outputs. Search stable IDs as well as display labels.
3. Locate associated tests via workflow and grep. Identify the source of truth for each field: content/config, provider, private workbook, training authority or generated view.
4. Write down changed paths, direct/transitive consumers, migration requirements and current rollback artifact. Stop if a source is missing or conflicting; recover verified original, never substitute an old backup silently.
5. Modify only the authoritative source, regenerate using reviewed commands, inspect diff and test. Never update a fingerprint solely to make stale evidence pass.

## Useful existing diagnostics
```sh
node scripts/audit-site.mjs
node scripts/audit-exercise-library.mjs
node scripts/sync-bfit-design.mjs --check
node scripts/sync-bfit-app-guide.mjs --check
node scripts/check-purpose-journey-inventory.mjs
node scripts/audit-milestones.mjs
python -m unittest discover -s technical/tests -v
python -m technical.bfit.demo
python -m unittest discover -s scripts/maintenance -p 'test_*.py' -v
```
These commands are named in existing repository instructions/workflows; not executed during packet authoring. Do not send private inputs to synthetic tests. Use maintenance inventory on an authorized local repo; static scanning misses dynamic dependencies. See [technical README](../../technical/README.md) and [maintenance README](../../scripts/maintenance/README.md).
