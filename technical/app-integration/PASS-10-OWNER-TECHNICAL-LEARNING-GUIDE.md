# BFit owner technical learning guide — from reviewing changes to maintaining them
2026-12-08 | L04 companion to [Owner operations handbook](PASS-10-OWNER-OPERATIONS-HANDBOOK.md) and [Owner start here](../../OWNER-README.md). Learn at your own pace. No requirement to take on developer work. Use a disposable local checkout and fictional data; don't operate production while learning.

## 1. A map of the code
| Location | What it does | What to learn first |
|---|---|---|
| README.md, OWNER-README.md, CHANGELOG.md | Orientation, published source map, decisions | Read before touching files; check date and exact branch |
| index.html, guides/, milestones/ | Hub and training experiences | HTML structure, links, JS behavior; don't change progression casually |
| exercise-library/ | Stable movement identities and instructions | Search an exercise ID and find its references; never reuse an ID |
| shared/ | Navigation, safety and reusable behavior | Shared change can affect many pages; check all consumers |
| config/ | Public catalog metadata | Catalog entry is not permission to sell; reconcile private authority |
| docs/ | Programming, safety, language, evidence and change standards | Understand why a rule exists and what would invalidate it |
| technical/bfit/, technical/sql/, technical/tests/ | Python/SQL reports, simulations and tests | Run read-only/synthetic tools; interpret inputs and limits |
| technical/app-integration/, technical/native-reliability/ | App design, runtime diagnostics, integration checks and release records | Distinguish rehearsal from public release; keep gates intact |
| .github/workflows/ | Automated builds/tests | Read triggers, exact source pins, logs and artifacts |
| Existing private Drive/Stripe/Forms/Gmail/Zapier | Actual business records and operations | Never copy them into Git or assume fixtures are connected |

Main is the source branch for existing Hub publishing; actual host readback remains a separate verification. Pass 9 is separate; plan/pass10-launch-readiness-2026-12-08 contains launch preparation, not a deployment. Current verified automated baseline f5705735de390687b93829cd11ffc97baf6f50a5, run48090900522, both jobs passed. This is not the final optimized build. Hosting candidate Cloudflare, actual configuration not selected. Check current branch/commit before every task. Final source paths, build commands and provider steps require revalidation after optimization.

## 2. Learn in levels
### Level A — understand and review (no local setup needed)
Open GitHub repository vtrackstar/bfit; choose the branch explicitly. Read a file, search by name or stable exercise ID, examine History and a pull request's Files changed, Checks, and commit. For any consequential change ask: what user problem does it solve, which source owns the fact, what else depends on it, what is the evidence, what could go wrong, and how do we recover? Verify exact commit for a green check, not merely a nearby green run. A green test does not prove actual customer or host behavior.
Exercise: trace a guide link to the exercise library, locate the corresponding stable ID and decision standard, explain what should stay unchanged. No edit.

### Level B — make a small change safely
First verify Git and Python 3.11+ available if using local tools; Node version for app CI is 22 in the verified baseline. Install tools only from official sources; no new cloud account required for learning. Never clone private customer files into the repo. Use an isolated working folder and branch, not the production checkout. Example commands (run one at a time; stop if output unexpected):
~~~sh
git clone https://github.com/vtrackstar/bfit.git
cd bfit
git status
git branch --show-current
git log -1 --oneline
git fetch origin
git switch -c learn/owner-example origin/main
~~~
If branch already exists choose a distinct name rather than overwrite. Edit a single nonconsequential wording/example on the learning branch, not program dose, safety, prices, storage or deployment. Review exact diff:
~~~sh
git diff --stat
git diff
git status
~~~
To learn local commit mechanics, explicitly stage only the chosen file (replace placeholder with verified path), review staged diff, commit to the learning branch:
~~~sh
git add -- path/to/reviewed-file
git diff --cached
git commit -m "Practice: clarify approved wording"
~~~
No push, merge, publish, hard reset, force-push or bulk staging required for practice. If later authorized to propose a change, push only the intended feature branch and open a draft PR; verify base, diff, affected checks and no private material. Never use production branch as practice. Don't paste secret tokens into shell commands or remote URLs.

### Level C — run existing tests and reports
Run from repository root on the chosen reviewed checkout:
~~~sh
python -m unittest discover -s technical/tests -v
python -m technical.bfit.demo
python -m technical.bfit.simulator
~~~
These are existing Python commands documented in technical/README.md, intended for fictional inputs. The demo uses in-memory SQLite; not a real database or provider integration. The simulation is not a forecast. For app qualification, use existing exact pinned CI workflow, not an improvised local build or publish script. Read test name, scope, expected/observed and failure line; classify code defect vs environment vs unknown. Don't disable assertions to make green checks.
Learn the SQL logic: unique order identity before summing, left join retains missing evidence, duplicate rows held, money in cents with currency, unknown not zero. Start with fictional inputs. Existing private operations report can later be run locally with an authorized local copy, outside repo; verify actual data scope and permission first:
~~~sh
python -m technical.bfit.operations "/private/path/BFit Master Acquisition Workbook.xlsx"
~~~
Placeholder path must be replaced with actual private local file, never paste actual path/identifiers into Git. Optional comparison exports documented in technical/README.md: --payments and --questionnaires, only bounded matching identity/amount/status metadata, no health answers or contact fields. Report reads the existing workbook, uses in-memory SQL and prints private output; do not upload it to public CI or Git, and don't redirect to repository files. It does not edit workbook, send messages, create payments or fetch Stripe/Forms. Missing comparison is not confirmed discrepancy without matching coverage. Review source and version again before using with actual data. Refresh existing pivots only after verified records corrected in authoritative workbook. No duplicate tracker.

### Level D — review meaningful logic changes
Use [ECAS](../../docs/BFIT-ECOSYSTEM-CHANGE-ASSURANCE-STANDARD.md), [programming evidence](../../docs/BFIT-PROGRAMMING-EVIDENCE.md), [safety reference](../../docs/BFIT-UNIVERSAL-SAFETY-AND-EXERCISE-REFERENCE.md) and existing Coaching Decision and Evidence Standard. Separate coach decision from implementation: e.g. approving a progression rule is not the same as testing the code that applies it. Capture purpose/population, rationale and evidence, alternatives, limitations, decision owner/date/version, cases and expected outcomes, consequences for old records, review trigger. A bookkeeping completion threshold is not a biological adaptation threshold. Verify normal, boundary, unknown, interruption, conflict and recovery cases. Preserve original target/actual/receipt and safety hold. Require human approval of individual prescription and return decisions. Do not infer new clinical guidance from app data.

### Level E — own release decisions and troubleshooting
Use [deployment control sheet](PASS-10-DEPLOYMENT-CONTROL-SHEET.md), [runbook](PASS-10-DEPLOYMENT-SECURITY-ROLLBACK-RUNBOOK.md) and [owner acceptance](PASS-8-OWNER-ACCEPTANCE.md). Review exact artifact, source pins, actual origin and host configuration, regression evidence, manual beginner/device results, unresolved risks and rollback. Never approve unqualified production write/restore or change old records to get a test to pass. Provider-specific commands and screenshots intentionally pending final host, permissions and exact optimized artifact. No purchase or release authorized by this guide.

## 3. Practical owner exercises (proposed, no deadlines)
A: trace a movement ID and explain the user journey; B: read a diff and spot a broken link, write a small practice commit; C: run synthetic report and explain duplicates, unknown vs zero and gross vs net; D: review a proposed programming rule and its boundary/safety tests; E: inspect a CI run tied to exact commit and explain why it is not production proof; F: walk through an isolated fictional missed save, protected backup and compatible rollback using approved rehearsal once available. Record whether you can explain each task without assistance and note questions; no fabricated learning result or forced schedule. Work from the areas that matter to you. You can delegate implementation while retaining review and approval.

## 4. Change request template
Purpose and affected audience; current exact behavior/source; proposed behavior; what must remain unchanged (IDs, history, safety, accepted terms, navigation); approved decision/evidence; alternatives; affected resources/providers; normal and adverse test cases; privacy and workload implications; acceptance criteria; rollback; approval and actual deployment/readback status. Use existing decision records and issues/PRs rather than create parallel approval system. Ask for an explanation in plain language plus relevant code/file pointers. Record owner feedback, update guide when actual source changes.

Status: draft learning companion. Commands and paths cross-checked against repository documentation, not executed on owner's device. Final host UI, app screenshots, source pins and instructions are pending Pass 9 and actual provider qualification. No credentials, customer data or production operations used.
