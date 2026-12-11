# Launch-day owner handoff — December 11, 2026

Use this as the current entrypoint rather than repeating the older connection
setup checklists. Existing password, scoped token, Python/psycopg and official
CA setup may already be complete; do not reset or reinstall simply because an
older document lists it. Confirm missing evidence only. No secrets in chat,
screenshots, GitHub, logs, command-line arguments or shared/cloud folders.

## 1. Exact preparation package (not activation)
GitHub Actions run 48815668112: both operator jobs passed.
https://github.com/vtrackstar/bfit/actions/runs/48815668112
Artifact bfit-attended-qa-preparation, ID 16539545493, expires
2026-12-18 15:37:50 UTC. Outer artifact digest:
35067f37bd706a567c29c08f2740b880cccb8a98adc367549c69b2132f03b38e.
After extracting GitHub's outer artifact into a trusted private temporary
directory, verify the INNER bfit-attended-qa.zip SHA-256 before extracting it:
1b6d5f7244922b0a2c2b3cb72def35f407bfe1f4f04b47ff20552d728f5a1855
26 entries, deterministic archive, activation=false. Inner hash verified by CI
job 150090562806; no claim of verification on owner's computer.

PowerShell, from the private folder containing the inner ZIP:
```powershell
$expected = '1b6d5f7244922b0a2c2b3cb72def35f407bfe1f4f04b47ff20552d728f5a1855'
$actual = (Get-FileHash -LiteralPath '.\bfit-attended-qa.zip' -Algorithm SHA256).Hash.ToLowerInvariant()
if ($actual -ne $expected) { throw 'HOLD: archive hash mismatch' }
if (Test-Path -LiteralPath '.\bfit-attended-qa') { throw 'HOLD: choose a new private destination' }
Expand-Archive -LiteralPath '.\bfit-attended-qa.zip' -DestinationPath '.\bfit-attended-qa'
Set-Location -LiteralPath '.\bfit-attended-qa'
py -3.13 -I -B local-qa-package.py --rehearse
if ($LASTEXITCODE -ne 0) { throw 'HOLD: rehearsal failed' }
```
Use the previously verified Python version/launcher if different; do not install
new software blindly. Only after verifying the already downloaded official
project CA, copy it into this folder under the exact name prod-ca-2021.crt.
If actual nonsecret custody evidence is already documented, skip duplicate
preflight; otherwise run the existing attended check once:
```powershell
py -3.13 -I -B local-qa-package.py --preflight
```
Enter requested secrets only at hidden local prompts. Report only
NONSECRET_LOG_CONTROL, NONSECRET_LOG_RESULT and FINAL_LOCAL_PREFLIGHT_PASS
or HOLD. Those two canary outputs are deliberately public, born-expired and
rolled back; never send an actual signing key, JWT, PAT or database password.
A HOLD is not permission to retry a mutation. Optional --session-check consumes
an existing disposable access session by logging it out: not a mandatory step,
and do not run immediately before the actual trial with the same token.

## 2. Independent operator work before actual trial
- Reconcile the owner's existing PASS evidence with exact current source and
  actual log custody. Positive control must be visible; bounded absence of the
  expired result is not proof of all internal provider logging.
- Confirm exact deployed runtime version and source graph, review the intended
  two-file delta against activation bundle
  a56d656dc28efd52aa108727f5a9de3570a4c1a82afb2caf916df5fcada325d9.
- Pin independently reviewed bounded approval only after evidence supports it.
  Build and qualify a separate activation archive. The preparation archive
  above CANNOT activate live synchronization. Do not manually edit pins or
  use unreviewed source to bypass this hold.
- Run the single attended fictional hosted journey; confirm both writes,
  receipt-only reconciliation, export and restore-copy review, closed write
  gate, revoked keys, removal of signing secrets and logout. Preserve journal
  if any result is ambiguous. No real customer data.

## 3. Remote release work
The current public guest beta stays operational. The exact combined candidate
is a diagnostic artifact, not a customer package. Review archive run
48815080127, artifact 16538111748, passed:
https://github.com/vtrackstar/bfit/actions/runs/48815080127
Combined diagnostic ZIP: 126 paths, 3,039,658 bytes, SHA-256
4ce3ed26cec672c5065a1454c345b8f1b1cdd1f4a1758855bc5b9f3c1da19454.
Guest rollback source ZIP: 96 paths, 2,135,444 bytes, SHA-256
b94dfb7f1b96b29c9a1de08a1f2b3aa791ce42e32b3e8ce530e1ffc577c7b81c.
Do not deploy the review ZIP. The rollback source preserves known assets, not
a qualified rollback of future connected writes or schemas. Current guest
host-contract seal:
1fa04af9b52c17576ac01f82ffdbf6cfec07dd98db8d2452c5183321172aaad2.

Open remote tasks: actual customer authentication and session lifecycle adapter,
independently qualified consent/write authority, final customer shell and
offline cohort, release package/host contract, source reconciliation, accurate
guide/update notice and final mandatory release guard. Private lifecycle browser
work passed 48817581371 initial scope; further cancellation/expiry edge cases
not yet fully tested. No claim of full production authentication, all-family
hosted writes, physical-device or complete customer release. No optional
nutrition, habits, social or paid-feature development as launch prerequisites.

## 4. Physical device and final publication
Only after exact pilot admission, use the D01-D10 device checklist in
technical/ux-launch-audit/UX-INTEGRATION-HANDOFF.md. Test with fictional records
in a separate context; do not clear current data or uninstall. Physical iPhone
and Android claims require evidence for each platform. Record only sanitized
case/build/device/OS/browser/pass-or-hold results. Final customer deployment
and live readback require all applicable gates and exact source. Keep the
guest beta available if connected qualification holds. Do not bypass the
guide source-fingerprint hold or claim a date of launch before qualification.

No new spending, passwords, cloud services or production data changes.

## December 11 consolidated checkpoint — after browser/session integration

Exact qualification source de8ccd9a6fee41b272f1dea091e5c6ce9140b15f.
Portable workflow 48823542544 both jobs PASS: HTTP contract 32 assertions,
opaque session boundary 32 assertions, 12 Chromium/Firefox/WebKit browser-width
cases. Browser-to-server loopback uses actual mounted client/handler but
fictional identity/session. New session boundary uses a random opaque
Secure/HttpOnly/SameSite=Strict cookie, digest-only lookup and atomic
consume contract, fresh provider context and scope recheck, and local review
revocation even when remote sign-out is uncertain. Test store is in-memory;
no qualified durable session store, credential vault, provider callback,
customer login or real customer sync route yet. Do not represent these tests
as hosted authentication or deploy the candidate as a public account service.

Operator workflow 48822980433 both jobs PASS, 33 hosted-entry candidate
assertions, pin remains absent. Corrected exact helper Git blob validation
and pre-bootstrap approval rejection. The preparation-only archive inner
hash and existing owner instructions above are unchanged. Independent
runtime-version/source approval and custody evidence remain mandatory;
no activation package or actual hosted trial has been admitted.
PG17 compatibility 48822980602 applicable rollback-only job PASS.

Main unchanged at 6fc4bc97613775114372e2332ca9838e2619fc96.
Compared 34 main-side changes since common ancestor to 25 integration paths
since prior reconciliation ddb695dc257e9020daaad0c963a2795985520e65:
zero overlap. Prior exact-byte reconciliation still applies. Branch remains
diverged (1193 ahead, 4 behind), not an approved whole-branch merge.
Site smoke run 48823542501 audit still deliberately holds on stale app-guide
source fingerprint; no suppression or misleading connected-account claims.

Critical remaining remote work: real independently verified provider flow
and durable server session/token handling, customer-owned consent/writer
authorization, actual customer application assembly and exact release
qualification. Do not extend the fixed disposable QA routes to customers.
Owner-dependent work remains the same: verify only missing local custody
evidence, attended disposable hosted trial, physical-device review. No
new owner setup, production changes, or additional costs from this batch.

## Latest exact hosted-source and dormant database review

Reviewed integration revision ffb8c744e75f044935b75cdd9c9cb6f86c477209.
Portable workflow 48829829105 passed both jobs. Job 150140900501 recorded:
HTTP 32 assertions; session 37; durable binding 27; QA provider 23;
encrypted vault and assembled service 43; 12 browser-width cases.
The assembled service uses real local SQLite and WebCrypto with fictional
provider responses. Sign-in remains deliberately unavailable in its HTTP
handler. It cannot be published as customer authentication or saving.

Actual Supabase management readback: bfit-mixed-workout-qa is ACTIVE,
version 1, verify_jwt=true, provider archive digest
feeabe02c93f3775586be87bb7a595eb8bc8b739ab4b77fa5f9ccb3f2e3f1797.
Compared contents of all 28 deployed source files against the exact revision
above. 26 match exactly; the only differences are:
- hosted-mixed-activation-candidate.mjs: current candidate adds nonextractable
  HMAC key commitments, authenticated exact QA runtime status and window
  rechecks. No key bytes are returned in the status response.
- hosted-mixed-http-candidate.mjs: current candidate dispatches the exact
  qa-runtime-status operation after existing request validation.

Job 150140899766 rebuilt the candidate, 28 files / 213239 bytes, seal
a56d656dc28efd52aa108727f5a9de3570a4c1a82afb2caf916df5fcada325d9;
activation configuration and bounded body tests passed. No deployment.
These are the expected two changes, not an unexplained source drift.
**Version 1 does not contain the required runtime readiness proof.** The
candidate must be deployed and its exact source/version independently
re-read before approval can be pinned; current deployment evidence is
insufficient to authorize the attended trial. Do not substitute the old
version or relax proof checks. Do not expose signing material or reuse an
expired approval. Confirm custody and exclusive local readiness first.

Actual read-only SQL verification returned the exact three pinned function
digests (gate 68086121e67cf4363fee943da860e78f4ad085d29766f377b12531a7424fac1f,
restore fed6ad84c39c58c5a6c074fccc2d2ec1abd377a6382c52fc392f30a43fd46268,
verifier 5e65ae4a06f50bae4119e1da8e1c3032a7b952726b22355687006dbe5b970c34).
The precise preflight count tuple is (0,0,0,0,0,0): no mixed admission,
keys, mixed-erasure-review rows, enabled consents, mixed-history events or
active admitted QA sessions. All 13 tables inspected in account, training,
mixed gate and key schemas have forced RLS and no anon/authenticated direct
INSERT/UPDATE/DELETE privilege. A separate legacy training restore_review
table has one consumed row, not an active review or the mixed-erasure
review table tested by this preflight. Retain it; do not delete historical
evidence. These observations do not establish private secret namespace or
local result-log custody. Recheck at execution time, not merely on this date.

Verified actual preparation workflow writes bfit-attended-qa.zip, matching
the PowerShell handoff above. No repeat owner setup is required from these
checks. Main remains 6fc4bc97613775114372e2332ca9838e2619fc96.
Site workflow 48829829057 purpose journeys PASS, app guide fingerprint
guard HOLD, First 5K browser skipped as a consequence. Do not bypass it.
Actual customer sign-in, consent/writer generalization and final customer
assembly are still not implemented end-to-end. The existing QA codec only
supports its constrained fictional native history and mixed fixture scope.
No public activation, live database mutation, secret change or additional
expense occurred in this review.


## Latest owner arrival checkpoint — 2026-12-11

This supersedes older descriptions of remote implementation status above,
not their exact local setup or activation safeguards.

- Preparation tooling: operator run 48831143871 passed (92 archive gate,
  119 rehearsal, 33 entrypoint assertions). Refreshed artifact 16545283981
  expires Dec 18 16:59:33 UTC, same verified inner ZIP SHA-256
  1b6d5f7244922b0a2c2b3cb72def35f407bfe1f4f04b47ff20552d728f5a1855.
  Do not repeat existing setup or download if the verified inner ZIP is
  already available. Independent activation approval is still absent.
- Private QA authentication composition: run 48834354136 both jobs PASS.
  Durable SQLite/WebCrypto state, exchange, encrypted review session,
  gated initiation and callback were tested with fictional delivery.
  No actual email recipient, provider delivery, public login or customer
  refresh handling has been qualified.
- Account-mapped existing native writer fence: run 48835111525 all jobs
  PASS, 49 local database tests. Customer-session and enrollment/consent
  candidates: run 48836235792 all jobs PASS, 50 local database tests.
- First customer-native history transaction: exact 52b2649e02f45733cbc9e78089b4aa8027ad6966,
  run 48836712753 database job 150165345588 PASS, 50 tests including
  BFIT_CUSTOMER_NATIVE_FIRST_LINK_PASS; contracts PASS; browser job still
  running at this checkpoint. SQL is a private candidate, tested with
  rollback-only simulated auth/role/table contracts, NOT deployed.
- Remaining agent work: actual customer gateway and renewal, qualified
  server-native review for first link, recurring hosted native/advanced
  writes and reconciliation, customer shell/offline release assembly and
  exact publication guard. Do not treat a local PASS as hosted readiness.
- Owner arrival: reconcile prior nonsecret custody evidence; only if it is
  missing, run the existing local preparation preflight from section 1.
  Agent must independently qualify updated QA runtime and activation
  archive before attended trial. Physical device checks follow qualified
  pilot admission. Do not reset credentials or rerun completed setup.
  No new expenses, actual customer data or public release changes.

## Owner local preflight completed — December 11

- Owner reported successful external archive/file integrity verification and offline rehearsal of preparation package from run 48831143871. Owner then ran the attended local preflight using the existing official CA and existing credentials; reported `FINAL_LOCAL_PREFLIGHT_PASS; activation=false; keys=0; namespace=empty`.
- Independent read-only Supabase unified-log aggregate for the owner-provided nonsecret control and result: one positive-control match in postgres_logs, zero result matches across all 11 returned log sources (including postgres, pooler, edge and function logs). No raw log contents or test markers retained in this record. Bounded accessible-log evidence passes; not proof of provider-internal custody or future live-key handling.
- No repeat owner preflight, download, password reset, or credential changes needed for this completed checkpoint. Fresh dormant-state and exclusive-access checks remain required immediately before the separately authorized fictional trial.
- Independent site regression 48838323879: site audit, purpose journeys, and 5K browser jobs passed; mandatory source-fingerprint release gate remains held. Isolated customer native replay diagnostic 48838816314 passed on PostgreSQL 17; not yet integrated into the active candidate or deployed.
- Remaining: exact updated QA runtime deployment/readback, independent bounded activation approval and archive, attended fictional hosted test, customer gateway/assembly, device and final release qualification. No activation or public deployment performed by this checkpoint.

## Actual isolated QA runtime v2 deployment — December 11

- Owner local preflight and bounded logging review completed previously. Immediately before deployment repeated read-only actual database verification: three gate/restore/verifier hashes unchanged and all six dormant counts zero.
- Reconstructed exact 28-file deployment from previously verified v1 archive plus only the two reviewed pinned source files (activation blob e93d3b82e7b34ec94cd6b59a5984a5a61b8ca103, HTTP blob dad12718abda12aa1a09ffc4277cef2d1bc2ad43). Independently calculated sorted UTF-8 file manifest SHA-256 a56d656dc28efd52aa108727f5a9de3570a4c1a82afb2caf916df5fcada325d9, 213239 bytes, exact previously qualified CI seal. No additional source changes.
- Replaced isolated bfit-mixed-workout-qa version 1 with version 2, verify_jwt=true, provider archive SHA-256 f92c77e419f72ab4ada1f6d6b1af86e749fd96b2f37f81b4fb938d02a9b34b35. Fresh provider source readback independently reconstructed identical 28-file manifest, exact byte count and bundle seal. No signing keys or runtime configuration set, no customer deployment or data writes authorized.
- Existing default-disabled hosted smoke re-triggered via comment-only workflow commit 7fb991f0e85a96b2f2bdc1c18658e3dfb7f1888a; run 48844348031, state at checkpoint completed/success. Must confirm actual 401/503, logout, and fresh dormant counts before independent bounded activation review. Do not pin approval from incomplete evidence or re-run owner preparation.
- Customer app assembly and publication safeguard remain held; no claim of actual synchronization or public accounts. No additional paid service added.

### Version 2 live default-denial acceptance

Run 48844348031 / job 150192528589 PASS: actual anonymous 401, authenticated hard-disabled 503 (`releaseAdmission=false`), non-signing transport canary without configuration held, disposable local logout succeeded, `HOSTED_DISABLED_EDGE_SMOKE_PASS; no_workout_write=true; activation=false`. Fresh independent post-smoke read-only SQL: all six guarded counts zero, including active QA sessions. The deployed source/version gate and default denial gate now pass. Bounded custody review is still limited to accessible logs; no active signing/real synchronization claim. Separate reviewed activation evidence/pin/package and attended single fictional test remain next. Keep the public guest release and all customer gates unchanged.

## Attended trial preparation and independent replay integration

- Recovered earlier owner-reported successful revoked-only metadata delivery and non-signing runtime import, cleanup and logout from December 11 prior chat. Do not repeat them. No raw credentials or test markers retained.
- Exact local operator 6f22d86b5fa85d393ad5fa892ac1648c2495f048 run 48845037459 both jobs PASS: 80 entrypoint assertions, 93 archive gate assertions, 119 assembled rehearsal assertions. Local password login now fixed to the existing disposable QA identity with hidden input and in-memory token; no copied JWT, no retries. Fresh zero-state/namespace recheck before login. Ambiguous login or trial outcome remains HOLD, preserve evidence and inspect session state. Preparation ZIP stays unchanged, not activation-capable.
- Rechecked hosted database (all six counts zero, exactly one eligible fictional native baseline at revision 2). Separate bounded approval/evidence branch `test/attended-hosted-trial-v2-2026-12-11` pins exact custody and deployment evidence with expiry 2026-12-11 19:15:03.070 UTC. Evidence cross-check by assistant, no independent human review claimed. Owner's explicit local confirmation remains necessary. Archive workflow 48845441772 pending at checkpoint; never execute until exact successful build/hash and unexpired approval. No secret delivery or customer write authorized by CI. Do not merge expiring approval branch. Active branch retains absent approval pin.
- Ported exact PG17-tested read-only customer native replay module and fixture from 0270c1af3b1af240b05f420eca772f27582a23fc to active integration at bf0ae37accd7ee7fb6b52cda645d39b895690fa3; test blob f31a63a95fd40e50d1839f256fa7baf9dabecf52. Requalification 48845125399 pending. No new export endpoint or semantic restore authority.
- No customer activation, new paid services, or public release. Current owner preflight remains complete; only the new separately qualified activation archive is needed for the hosted trial.

## First actual hosted disposable synchronization trial — PASS, December 11, 2026

- Activation archive run 48845441772 / job 150196420510 PASS; artifact 16556400846; inner archive SHA-256 55a8f9156d506e04b32b2dd132af0d7254173c3155b94e6a1782a700d90757d7. Owner verified hash, extracted privately under LocalAppData, and displayed journal directory ACL restricted to owner, SYSTEM and Administrators. Owner completed explicit local attended confirmation, scoped credentials entered locally, and screenshot confirmed `HOSTED_DISPOSABLE_TRIAL_PASS; retirement=verified; customerActivation=false` following read-only preflight PASS.
- Independent hosted read-only database readback after owner success: fictional account paused, head revision advanced 2 to 5, generation 0 unchanged, consent disabled. Three mixed events retained, one admission row and two revoked key metadata rows retained, zero unrevoked keys, enabled consents, active QA sessions or erasure review rows. Expected retained-history retirement, not empty pre-trial baseline. Local operator reported retirement verified; secret-manager absence is not separately re-read by the connector. Preserve retained history/metadata and private recovery journal. No replay or deletion.
- Screenshot also shows accidental second invocation stopped at initial journal-directory prompt; owner instructed Ctrl+C immediately without entering additional inputs. No second execution authorized. Do not reuse the activation archive, even within expiry. No actual customer activation or new paid service. Existing public app unchanged.
- Customer integration run 48845125399 all three jobs PASS. Remaining: actual customer gateway/renewal, hosted customer-safe write/reconciliation integration, app assembly/release fingerprint qualification, physical-device pilot and publication. This successful fictional trial is not general customer sync readiness.

## Private customer control gateway boundary — December 11

Added NOLOGIN/NOINHERIT/NOBYPASSRLS control-only executor role candidate (3939e0a7717244edafc1162ae3b8e60ff7096269), limited to enrollment and consent control, no underlying relations, writer, receipt or release-gate grants, no API role membership. Extended real isolated PostgreSQL fixture (9bc1868abd54df539e95751189d914b3090f806c) to exercise role calls, foreign-account denial, disabled gate and fresh same-session versus stale/foreign-session simulated claims. Exact connected run 48848024481 at checkpoint: contracts completed/success; database in_progress/pending; account-browser in_progress/pending. This is a private candidate only; actual trusted gateway/provider session renewal and native semantic review remain needed. Do not grant this role to API clients or deploy; no hosted migration or additional trial. Preserve retired fictional QA records. Existing guest app and publication guard unchanged.

### Private customer HTTP control boundary continuation

Previous role qualification run 48848024481 all three jobs PASS, database job 150205638017 reports 50 tests and BFIT_CUSTOMER_CONTROL_GATEWAY_ROLE_PASS (actual isolated PG, simulated claims). Added disabled-by-default server-to-server HTTP candidate 35a633247b041b12ef8b91a60497a303cc91820e, fixed enroll/inspect/explicit consent controls, bounded body, provider authentication, allowlisted claims projection, generic HOLD responses and no automatic retry or upload authority. Fictional provider/executor contract test b13e5218fad95146b304be85ca645624479ba9ba and dedicated workflow 6dc17c61f6eb6a74c9ceeb18c597ed04e91d2f78; run 48848674220 state [{"n":"offline-contract","s":"completed","c":"success"}]. No live provider calls or deployment from this suite. Remaining: trusted actual transaction executor connecting the verified claim projection to a restricted database role; credential custody and provider renewal; semantic native review and customer writer/recovery integration; connected app assembly and final release/device gates. Do not treat the injected executor as real integration. No changes to hosted retired QA state or public release.

### Restricted customer control transaction executor and combined boundary

Previous isolated HTTP contract run 48848674220 PASS. Added fixed Python transaction executor candidate 0475f08a74dfd6b6e012987a0519c61a645578ce: validates allowlisted claim/command shape, fixed parameterized enrollment/consent SQL, requires pristine fresh transaction for outer entrypoint, sets only private control role and transaction-local JWT claims, validates response before commit, clears role/claims, no retries. Actual disposable PostgreSQL nested rollback tests at c4fe80c663b7c3b0c1cafc25c06f22750bfc50e2; connected run 48849205147 all three jobs PASS, database job 150209767301 50 tests including BFIT_CUSTOMER_CONTROL_EXECUTOR_PASS. Fresh-transaction wrapper rejects borrowed transactions; successful execution through actual dedicated nonprivileged connection not yet qualified. Production caller must be a separately qualified least-privilege login; no public route or real provider credentials supplied.

Added direct fictional Node HTTP -> exact authenticated claim projection -> Python executor -> actual PostgreSQL -> HTTP response harness at 1584f561cb14d34209b7136c5c9b86a5ced7f6c0. Intermediate IPC line terminator corrected; use latest exact head, not e44121f. Connected run 48849485479 state [{"n":"contracts","s":"completed","c":"success"},{"n":"account-browser","s":"in_progress","c":null},{"n":"database","s":"in_progress","c":null}]. Child has fictional provider response, no DSN or provider network use; no claim of real customer sign-in or deployed gateway. Retired hosted fictional trial remains untouched. Remaining integration includes actual restricted connection/hosting and provider renewal, native semantic review and customer sync/recovery, final assembly, exact source fingerprint and device/release gates. No new expenses or live changes.

### Actual combined control bridge and dedicated login qualification

Exact connected run 48849485479 at 1584f561cb14d34209b7136c5c9b86a5ced7f6c0 all three jobs PASS. Database job 150210765294: 50 tests and BFIT_CUSTOMER_CONTROL_HTTP_SQL_BRIDGE_PASS, fictional provider, actual PostgreSQL, rollback-only. Browser and contracts PASS. This verifies the actual private gateway-to-executor integration in the isolated harness, not real provider authentication or deployed hosting.

Hardened outer executor 355ba4423e4484bc95e4b1ba359332fe6fc9a477 to deny superuser/elevated/inheriting or extra-membership login and require only the customer control role before dispatch. Added fresh ephemeral PostgreSQL 17 dedicated-login qualification (a233995a982d9649f35c68b4a97b94d7a5534a77): actual separate least-privilege connections, synthetic committed account/consent visibility, cross-owner and session rejection, direct table-read denial, stale control, contaminated connection rejection, role-membership drift, revocation and default-disabled gate. Workflow 998431b86177e58d8e73d1ab3051723f91013060, run 48849879294 state [{"n":"disposable-postgres","s":"completed","c":"failure"}]. No hosted migration, actual customer credentials or role grants.

Reviewed current provider session docs and changelog; wrote CUSTOMER-SESSION-RENEWAL-DESIGN.md at 21a315cb5ce7be674841d5b9f2e88cc63137df52. Foreground server-only renewal with atomic generation reservation, no offline polling, no token exposure, same-subject/session validation, no ambiguous retry, logout wins, separate workout consent and receipt resolution. Design only: actual refresh and durable vault rotation still to implement. Remaining real provider/gateway hosting, customer workout semantic review and writer/recovery, connected assembly, device and publication qualification. Preserve successful retired fictional trial; no new expense or public changes.

Dedicated login first run 48849879294 failed during synthetic setup, duplicate session UUID collided with imported fixture S; no control dispatch was reached. Fixed fixture IDs with distinct uuid4 values and uniqueness assertion at 12f07835cab2a46de456f47cf62e44fd34134520; corrected workflow runs at checkpoint [{"id":48850142136,"n":"Provider history PostgreSQL 17 compatibility","s":"in_progress","c":null},{"id":48850142084,"n":"Connected beta baseline and family boundary","s":"in_progress","c":null},{"id":48850142033,"n":"BFit site smoke tests","s":"in_progress","c":null},{"id":48850142281,"n":"BFit dedicated customer control login qualification","s":"in_progress","c":null}]. Qualification remains pending, do not claim PASS before exact successful job. No hosted effect.

### Dedicated login PASS and customer session renewal candidate

Corrected dedicated login run 48850142281 / job 150213057232 completed successfully; exact companion connected run 48850142084 all three jobs PASS. Actual isolated PostgreSQL 17 separate restricted login and cross-connection fictional customer control are qualified; no hosted role or login created. Supersedes failed duplicate-ID fixture run.

Implemented private foreground-only customer-session-renewal-candidate.mjs at db19a02bcbaef6e10d5159ff7c5ffa9a016578d9 with default-disabled gate, fixed refresh endpoint, bounded response, one generation reservation/exchange, provider revalidation, exact subject/session and freshness check, injected live eligibility check, commit CAS and exact reserved generation retirement on ambiguity. No token returned to caller, offline network calls, retry or implicit workout authority. Mock provider/vault qualification b13035bd5b9185b9c587d89e6328acadb70cfe8c and workflow 20cc6ae30f8004830d73dcf68147a2525475522d; run 48850505691 at checkpoint [{"n":"offline-contract","s":"completed","c":"success"}]. Do not claim hosted renewal or durable reservation: those adapters remain unimplemented/unqualified. Next build encrypted durable customer vault and SQL eligibility read adapter, qualify renewal against actual provider in separately approved scope, then customer native semantic review/writer/recovery, connected assembly, physical devices and release fingerprint. Existing guest app and retired fictional trial unchanged. No new expense or customer activation.

### Encrypted customer credential vault and integrated renewal

Owner reports storefront finished; leave storefront and guest release unchanged. Prior renewal candidate run 48850505691 PASS (mock provider/vault). Added private AES-256-GCM nonextractable-key SQLite vault candidate 32eb6be9c90404525865a0f93a5c933294826d26 with encrypted pair, binding/generation AAD, exact atomic reserve/commit/retire, no ready resurrection of pending generations, explicit revoke wins, no plaintext SQL parameters, bounded capacity. Tombstones deliberately retained and capacity holds; production retention/expiry retirement, database snapshot rollback resistance, key custody, shared hosting and binding configuration still require qualification. Added actual persistent SQLite/WebCrypto and integrated simulated-provider renewal tests d4e07b7ea8cb0c88a6005b74063ab41eb68f706f; workflow fa2733b1787141a6d0cc786d4f06be130d46d623, run 48850941367 state [{"n":"offline-contract","s":"in_progress","c":null}]. No hosted refresh or real customer session created. Next verify exact test log, qualify live customer eligibility adapter and actual provider renewal in separate fictional scope, then customer sync/recovery and final assembly/device/release gates. No new expense or live change.

Vault qualification follow-up: exact run 48850941367 / job 150215864746 PASS; 44 simulated renewal cases and 34 actual persistent SQLite/WebCrypto integrated renewal assertions. Hosted provider, shared production vault and key custody not yet qualified. No launch admission.

### Customer renewal SQL eligibility integration

Added owner/session-bound renewal eligibility adapter 29a6c41e93844a5069b25c8b158b040de2d05865 using the already qualified restricted account inspect executor, no new SQL grants, no enrollment/consent/workout write. Extended real dedicated PostgreSQL connection checks 2dcdb4a2e35a7601692884d596d3da251691d4cd; run 48851279816 pending at checkpoint. Added private Node encrypted SQLite renewal -> Python/PostgreSQL eligibility bridge 637029418c9f6faab9df893de221994ee353762b, fixture composition a37e902103104e9d967c66294200d5c5cd98757a, Node22 workflow 24443ef4c73f2f715f68d2bfe6c00c5d5a18f211; exact run 48851406286 state [{"n":"disposable-postgres","s":"queued","c":null}]. Simulated provider, actual SQLite and PostgreSQL. No hosted renewal, account activation or release. Verify exact run before credit; intermediate runs may not have Node22 configured. Remaining actual customer auth/hosting and key custody, native review/writer/recovery integration, assembly and device/publication gates. Storefront finished per owner and untouched.

### Customer renewal composition PASS and read-only workout receipt recovery

Exact run 48851406286 / job 150217533578 PASS: BFIT_CUSTOMER_RENEWAL_SQL_BRIDGE_PASS (simulated provider, actual SQLite + PostgreSQL), BFIT_CUSTOMER_RENEWAL_ELIGIBILITY_PASS, BFIT_CUSTOMER_CONTROL_DEDICATED_LOGIN_PASS. No hosted customer authentication or key-custody qualification implied.

Added private receipt-only reader and gateway candidate 6b6fd3aa63147bb6f1124c2cd6f2582c94201085, transfers recurring receipt function to SELECT-only owner, exact owner-scoped initial-link receipt lookup across subsequent revisions, no raw rows returned, no account/consent/workout write grants. Initial receipt matches request/digest and stored anchor metadata, not separately retained sourceDigest or semantic validity; missing/mismatched receipt remains HOLD, not retry authority. Added rollback-only tests d24da6fcbce2b57d0d7890ca4be52a11dc185110 and fixed private receipt executor e2d7267ab828173cdc2aabd3132d34c5d3a7ee6e, exact claims and parameterized initial/increment-only statements, role/GUC cleanup and restricted-login preflight; tests 0628f7dd92ae270e5995ecd9e1431a8446f5235e. Latest connected regression trigger 72e62321cb17122c404415126f0c2319e8c8ea9a includes receipt SQL and gateway role changes. Runs at checkpoint [{"id":48851902445,"n":"BFit site smoke tests","s":"queued","c":null},{"id":48851902422,"n":"Connected beta baseline and family boundary","s":"queued","c":null}]. Prior receipt runs 48851709451 and 48851844327 not yet credited. Dedicated actual receipt-login connection and native semantic writer/recovery integration remain unqualified; no hosted deployment, customer data, release or storefront changes. Preserve retired fictional QA evidence. Next verify exact regressions and qualify private receipt connection, trusted native transition review/writer path, actual hosted customer auth and sync, final app assembly/device/fingerprint gates.

### Receipt recovery qualification PASS and independent history reader

Exact connected database job 150219276041/run 48851902422 PASS, 50 tests including BFIT_CUSTOMER_NATIVE_RECEIPT_READER_PASS and BFIT_CUSTOMER_RECEIPT_EXECUTOR_PASS. PostgreSQL 17 rollback-only schema/roles run 48851844327/job 150219071850 PASS (other jobs skipped; no credit). Earlier connected run 48851709451 all three jobs PASS. No real dedicated receipt login or hosted deployment yet.

Added private independent history reader/gateway candidate 91912294f7db0d2740248caff65e83da2acdb464, two owner/session-bound locked functions for trusted head and exact snapshot at expected revision/digest, read-only role with no history/consent writes, no direct table reads by gateway. Bounds 1025 revisions and 8 MiB aggregate body bytes; larger/incomplete histories HOLD without truncation. Integrated actual SQL snapshot with existing independent Python digest-chain replay in c8ea14306fdc7b5175869c02f24cb8475a1ee1b2; tests include foreign account, stale head, missing event, oversized body, paused/deletion lifecycle and privilege denial. Exact connected run 48852225659 queued at observation. Body bound is not a complete serialized transport limit; dedicated gateway executor, native semantic validation, production capacity/long-history recovery, actual hosted auth/sync, assembly/device/publication remain open. No live changes or extra expenses. Storefront and retired QA untouched.

### History integrity executor and release-blocker recheck

Receipt recovery exact connected run 48851902422 now all three jobs PASS. History-reader initial run 48852225659 database FAIL: malformed SQL literal/duplicated tail introduced by JavaScript replacement string expansion, exact SQL syntax error near AND. Corrected at cfb887e389e215f49c7a6f5d8321b795270bd340; reread source verified single snapshot function and complete digest predicate. Added private restricted history executor 21ccefb95234cae0f8d5aaa60930623f8b071b03; separate authenticated head, bounded snapshot, independent digest replay, final authenticated head recheck, exact role/claim cleanup, no restore/semantic authorization. Test f1414f047ef563690f32e727969cb6763e7c9247 covers actual SQL replay, foreign/revoked/stale claims, tampered event and borrowed transaction refusal; workflow trigger 3b4771fe7d374ecfa0546d6adb08cb4db0d5c95e. Exact corrected run 48852529406 at checkpoint [{"n":"account-browser","s":"in_progress","c":null},{"n":"database","s":"in_progress","c":null},{"n":"contracts","s":"queued","c":null}]. Dedicated nonprivileged history connection still unqualified; bound is 10 MiB serialized snapshot and 1025 revisions; no browser exposure. Site smoke 48852225661 audit job 150220435521 confirmed publication guard remains blocked: App source changed; review feature availability, installation and saving instructions, and refresh evidence before publishing. Do not re-pin until exact connected artifact and user-facing behavior qualified. Critical remaining: trusted native semantics and writer gateway, actual hosted customer auth/credential custody/sync, app assembly, physical devices and exact release evidence. No public/storefront changes or live deployment.

### History reconstruction PASS and restricted workout writer dispatch

Corrected exact run 48852529406 all three jobs PASS; database job 150221521430 50 tests including BFIT_CUSTOMER_NATIVE_HISTORY_READER_PASS and BFIT_CUSTOMER_HISTORY_EXECUTOR_PASS, actual rollback PostgreSQL with independent replay. Supersedes earlier malformed generated SQL. Added private native write gateway role candidate 3b0fc37969827b239122849498ff3c6856184f55 with execute-only first-link and append permissions, no table reads/writes or enrollment/consent/receipt/history grants. Added default-disabled exact-byte writer executor candidate 4890ea01e52cc39455fd6400e960d4a2900d1aa1: validates canonical bytes and digest, explicit consent and claim shape, one changed existing family, invokes separately configured trusted reviewer before fixed SQL dispatch, validates returned receipt and clears transaction role/claims. Test commit 5eb299cbb80ff8a1fdf8d5c9a026e18e3afa331f covers rollback-only real SQL replay/append, exact-byte review dependency, denied false/string/caller flag/foreign account/mismatched proof, borrowed transaction refusal and privilege isolation. Workflow trigger 0ec7187a1c9cdc43c6476864356f340f95973027; exact connected run 48853146545 state [{"n":"account-browser","s":"queued","c":null},{"n":"contracts","s":"queued","c":null},{"n":"database","s":"queued","c":null}]. Tests use structural fixture review, NOT native semantic review. SourceDigest is supplied to the trusted callback and must be independently bound to complete source evidence; writer callback alone is not a production review engine. Existing native source/transition review is fixture-bound (all-nine portable review and narrow running/strength replay); do not silently relabel real users as fictional, drop safety records, require all nine programs of beginners, or claim general sync. Next integrate exact source observation and actual native semantic/continuity replay into trusted runtime, qualify dedicated writer connection and customer recovery/restore, assemble hosted auth and training transport with durable credential custody, then exact app/device/fingerprint publication gates. No hosted changes, no expenses or storefront modifications.

### Restricted writer qualification PASS; beginner single-program source review

Exact writer connected run 48853146545 all three jobs PASS; actual PostgreSQL job 150223725897 structural fixture review only, not complete native semantic writer authorization. Added independent review-only subset source adapter deeb05a9f26cca9e8ac14138923e5770b8d2e790: customer UUID shape, 1–9 observed native rows, full source metadata digest, exact projected bytes/digest, existing native reports, required fresh-start baseline, retained local receipts, no invented absent programs, reject safety/active/unknown/quarantined sources. Not an authentication, provenance, permission or production writer adapter; duplicate inner JSON keys and exact consent/transition binding must be qualified at the write boundary. Added isolated actual fresh single-program Chromium journey e1b7beb6d79562b0aa9de268cfc809c58afbff2b using generated request-local-clock native validators from hash-verified guest source and seven negative cases. Dedicated workflow b31f7150f907ccff582544784059fc22e13a0c67 runs [{"id":48853778514,"n":"BFit site smoke tests","s":"in_progress","c":null},{"id":48853778710,"n":"BFit customer single-program source qualification","s":"in_progress","c":null}]. No test credit before exact successful job. Existing all-nine suite unchanged by default. No live deployment or storefront change. Remaining critical: qualify subset source, trusted source/transition-to-writer composition for supported scopes including new-program enrollment, durable customer hosting/auth/credential custody, hosted customer synchronization, device/assembly/fingerprint gate. No real user or expense.

### Actual beginner source observation and initial-link evidence binding

First subset qualification 48853778710 failed on test assumption recordCount=1 (actual=2), after semantic review accepted full source. Corrected fixture 737e89ddd74e00ae20f93d6add40f07c975656da preserves all actual source rows; separate explicitly constructed one-row semantic fixture accepted. Exact 48854083016 log observed actual initialized push-up and pull-up native rows; pull-up is unstarted default, not another completed program. Do not delete it from actual upload. Second fixture failure was comparison against browser inventory order rather than canonical sorted order. Fixed 8f8ba502e286de036bc7b250833e354e34ab8e34. No native validator weakening.

Added strict Python initial-link evidence binder 42418ac303eac4c04b717484a92aa36f6d03dbe1; independently checks full source, inner JSON duplicate keys, canonical native bytes, baseline/local receipt metadata, exact subject/session/explicit consent/request/revisions/source and projection digests; requires configured trusted native reviewer, immutable exact writer evidence callback expiring within 60 sec and token freshness. No actual provider authentication or native provenance asserted. Added fixture checks 48fddf7e879f6e70c2ff27096bd13d28362cc197, invoked from actual browser proof at aad56264a7c3382557e5364ac25ab6ed9faac4bc. Workflow now triggers on binder and replay changes at 65bbbf3f821c53b6a3fe5156ad268f17ccf3f80f; latest runs [{"id":48854395136,"n":"BFit site smoke tests","s":"in_progress","c":null},{"id":48854395186,"n":"BFit customer single-program source qualification","s":"in_progress","c":null}]; preceding corrected run 48854365476 in progress. This is proof-to-command composition in CI, not yet actual SQL write through native reviewer or production consent/clock configuration. Next check corrected exact run, compose browser-origin proof into restricted PostgreSQL writer (prefer reuse existing rollback test and same-source CI capture), then increments/new-program scope, actual hosted auth/sync and assembly. No customer activation or storefront/public changes. Publication fingerprint remains blocked.

### Beginner source and consent binder PASS; actual browser-to-SQL roundtrip

Exact run 48854395186/job 150228106537 PASS: BFIT_CUSTOMER_SINGLE_PROGRAM_SOURCE_PASS (actual Chromium source includes push-up plus default unstarted pull-up; separate one-row fixture), seven source denials and two BFIT_CUSTOMER_INITIAL_LINK_BINDING_PASS markers (19 denials each). No SQL in that run. Added optional actual browser-source PostgreSQL qualification at a04d4fa50050d9240b1ae322ff33b23443833f03 using existing rollback suite, same isolated account and consent, replaces only structural synthetic rows in savepoint; exact reviewed native bytes via initial-link binder and restricted SQL writer, committed function result then duplicate replay, missing/foreign receipt rejection, receipt readback, independent history replay and disabled release gate, no new events. Runner 8aaaa3aa3512802f41430fadc458b6255b0b478d, workflow 82723694d07998a833e468103065e52cb35aa6a5 switches to host runner with disposable PostgreSQL17, pinned Python/Node/Chromium, no hosted provider credentials. Exact run 48855753913 state [{"id":150232948494,"n":"actual-single-program","s":"in_progress","c":null}]. Both source cases must pass exact job; no credit before success. Auth and consent still fictional; native proof generated in isolated browser test process and handed to Python via stdin, not a deployed trusted review service. SQL tests rollback, not durable hosted commit or actual restricted-login qualification. Next qualify exact result then prioritize recurring transition and new-program sync support and real hosted integration, assembly/device/release gates. Storefront unchanged; no real customer activation or paid upgrade.

### Initial native browser-to-SQL roundtrip PASS; new-program and recurring review preparation

Exact run 48855753913/job 150232948494 PASS, two BFIT_CUSTOMER_BROWSER_SOURCE_SQL_ROUNDTRIP_PASS markers records=2 and records=1, sealed browser fixture proof, actual PostgreSQL rollback-only. Initial write/replay, receipt and independent history reconstruction passed. No live customer auth, actual dedicated native writer login or hosted commit.

Added separate reviewed one-family addition SQL f563f96779f9f5f62dd37cdb227edc90bd29237d; existing rows must remain exact, single new canonical known family, shares append intent namespace, current head/session/consent fence, checkpoint anchor rules. Existing recurring writer and receipt lookup accept new event domain 6a7907e57c4e50b933055490c1611bc4f3f8a841; independent replay recognizes addition only when key absent 2368c72903b3389630cae2e6e2f60b1802f16340. Fixed separate writer dispatch 4027bad14b1c8ebad12ff1150f814f093da80ee7; test 3c4de89d909238453826b5226eeb76c682490084 tests add at revision 18, replay, next recurring save, collision denial, exact receipt and reconstruction through revision 19, structural fixture only. Initial connected run 48857172453 in progress at observation. New private recurring/addition binder a921780f14b21d6f10c3be55b0dab6e233f51fb3 combines full source review, trusted current history, exact operation/changed key, separate trusted transition review and short-lived bound command; this binder is NOT yet tested and does not implement native transition semantics. Workflow trigger 75d33b8448dddfbe1be0def078a34a47db5933c1 runs [{"id":48857259221,"n":"Connected beta baseline and family boundary","s":"in_progress","c":null},{"id":48857259387,"n":"BFit site smoke tests","s":"in_progress","c":null}]. Next inspect exact tests, qualify binder with real native transition and new-program source evidence; actual hosted authentication/storage and customer sync, final assembly, device and publication gates remain. No hosted changes, storefront changes, expenses or actual customer activation.

### New-program SQL PASS and actual recurring strength qualification

Exact connected run 48857259221 all 3 jobs PASS; database job 150238266286 50 tests including BFIT_CUSTOMER_NEW_FAMILY_SQL_PASS: add family at revision 18, subsequent save at 19, shared intent collision denial, exact receipt and independent history reconstruction. Actual PostgreSQL rollback-only structural fixture; no native new-program semantic qualification yet. Exact earlier 48857172562 browser initial SQL suite also PASS. Site smoke 48857259387 failed; publication guard remains unresolved.

Added actual second push-up workout capture and independent sealed native strength replay at ffb22f9566a68db3d3cd1c78d98603e5396479b6: exact existing family change, independent prescription derivation, tampered target rejection, full source reviewed using observed fixture clock, no source mutations by review. Added recurring binder-to-writer integration at 734c610c18c64e17cf7ab2c394bf3caef512c5e5: exact current history, source and transition proof, stale base/operation/review denial, altered request denial, real SQL append/replay/receipt/readback, stale preparation denial. CI proof handoff remains fixture-only, not a production trusted reviewer. Workflow bd98b653fb42c03cf320ebd3b7ea8674cbf35d12 includes portable strength build and relevant triggers. Exact run 48858078627 at checkpoint [{"id":150241188241,"n":"actual-single-program","s":"in_progress","c":null}]. No test credit until verified. Other milestone and routine transitions, actual new-program initialization semantic review, dedicated hosted customer auth/session storage/write and recovery integration, final assembly/device and publication remain required. No changes to live customer access, guest app or completed storefront, no additional spend.

### Actual recurring strength SQL PASS; actual additional-program qualification

Exact run 48858078627/job 150241188241 PASS, verified log markers BFIT_CUSTOMER_ACTUAL_STRENGTH_TRANSITION_PASS (independent native strength replay) and BFIT_CUSTOMER_ACTUAL_RECURRING_SQL_PASS (binder, actual PostgreSQL rollback, receipt/replay). Native-origin second push-up workout is qualified in CI, not hosted customer operation. Added same-device Weekend Warrior initialization and actual completed session capture a632c163be1a492e1d75e6b45a4fa73c7deff8a4; require exactly one new native family and all existing strength rows byte-exact, sealed subset semantic reviewer, reject corrupt new row. Actual source observation is not independent derivation of arbitrary initialization or device provenance. Added third revision through existing binder/SQL writer/receipt/history readback c59a711c4cecf7132e897b13ded68d03d90e63ce, deny stale base/wrong operation/false proof/changed request, replay-noop, retain first receipt and all prior records. Exact actual-browser SQL run 48860008992 at checkpoint [{"id":150248058918,"n":"actual-single-program","s":"in_progress","c":null}]; connected regression 48860009101 and PG17 48860009024 triggered. No pass credit until exact run finishes. Remaining production trusted reviewer (fixture handoff is not an authorization), other native transition lanes and offline multi-change/hold behavior, real restricted writer/history/receipt connections, hosted customer auth/credential custody/sync, app assembly/device/fingerprint gates. No public or hosted mutation, storefront change, customer activation or extra spend.

### Cross-program native SQL PASS; independently recomputed reviewer worker

Exact actual-browser qualification 48860008992/job 150248058918 PASS with BFIT_CUSTOMER_ACTUAL_ADDITIONAL_PROGRAM_SOURCE_PASS and BFIT_CUSTOMER_ACTUAL_ADDITIONAL_PROGRAM_SQL_PASS; native Weekend Warrior addition after two push-up workouts, existing records preserved, binder/write/receipt/history readback. Connected 48860009101 all 3 jobs PASS and PostgreSQL17 schema/roles 48860009024 PASS (unrelated jobs skipped). Prior proofs were trusted CI observations, not independently recomputed by database-side binder.

Added private CI-only native-review worker f49198d4fcd63e87744de574693d224ad555e9c4 and Python direct subprocess adapter 292125ddc3c9250f485587b5e34f7231fa2c308a: fresh process loads sealed CI build, no provider or database credentials, strict fixed operations/source+strength transition; fixture clock supplied in launcher environment rather than request payload, bounded input/output/time, returns exact recomputed evidence. Browser captures clocks 24b0e32aa226a681b81a47f5ffc4f8aad21cd73c; SQL-side binder now recomputes source and strength transition independently (34193d95afeac58975c1078ec12ed39d07ef1291) rather than returning received browser proof. Additional-program transition still uses trusted CI observation plus separately recomputed source review, not independent native initialization derivation. Workflow b5b8093282a583e21e054750bc32fcef35a7d97d run 48860781389 in progress; direct seven denial checks 01b01e2a81c247ca78eac8bfefee47e8f4f4a3bf runs [{"id":48860831942,"n":"Connected beta baseline and family boundary","s":"in_progress","c":null},{"id":48860831995,"n":"BFit site smoke tests","s":"in_progress","c":null},{"id":48860831982,"n":"BFit customer single-program source qualification","s":"in_progress","c":null},{"id":48860832042,"n":"Provider history PostgreSQL 17 compatibility","s":"in_progress","c":null}]. No qualification credit before exact PASS. This worker uses CI fixture guards and a sealed build verified upstream; production runtime package pin, clock policy for offline saves, other native transition lanes, actual hosting and dedicated account/receipt/history/write credentials still required. Next prioritize deployable integrated customer service boundary (default-disabled), dedicated transaction lanes and held offline reconciliation, not more standalone proof-only artifacts. No live changes, customer activation, storefront changes or spend. Publication fingerprint remains gated.

### Independent native worker PASS; private customer service composition

Exact run 48860831982/job 150250971723 PASS with BFIT_CUSTOMER_SEPARATE_NATIVE_WORKER_PASS (7 denials), BFIT_CUSTOMER_ACTUAL_RECURRING_SQL_PASS (independent_worker=true), BFIT_CUSTOMER_ACTUAL_ADDITIONAL_PROGRAM_SQL_PASS. Connected regression 48860831942 all 3 jobs PASS. CI fixture clock/reviewer only; additional program transition remains trusted observed fixture rather than independent initialization derivation.

Added default-disabled private customer service candidate 6b165c66757d944076b6046a9d2f42c7f184f951: opaque session resolution from configured trusted adapter, exact projected claims and account binding, strict JSON/no duplicate keys, separate control/history/writer/receipt connection factory lanes, explicit one-use confirmation consumer bound to session/subject/account/operation and digest of parsed request payload excluding confirmation, session recheck, full source/transition binder, fixed SQL executors, exact result checks, close all acquired connections and no auto retry. Payload digest is order-sensitive parsed JSON serialization; confirmation issuer must use same encoding. No raw history exported or restore. Enrollment does not silently bind the session to an account. No HTTP exposure or hosted session/confirmation implementation. Confirmation consumption is dependency only; production atomic durable store and host authentication remain unqualified. Dedicated actual control login fixture c22b9308043d36e98116b45f639d3eafd981c14f exercises inspect/pause/resume/enable, wrong account, duplicate JSON, injected claims and missing/reused/altered confirmation, separate closed connections; simulated in-memory session and ticket. Initial/receipt service composition 98b2c666f4ea91b7e096cb7a3c082df582430c4b and recurring service composition a0ed4ac47fafc641bca3c794bddf20f4cf42a0c9 use existing actual browser proof and independent native worker with actual rollback PostgreSQL cores via CI lane shims, not dedicated writer/receipt/history logins. Workflow triggers 68529c55f50f4ec1744acd394a40c110cb8f4ebb and 6774be6a128c0dd6434abcd0a596d78269705ec0. Recent runs at checkpoint [{"id":48861776391,"n":"BFit site smoke tests","s":"queued","c":null,"sha":"6774be6a128c0dd6434abcd0a596d78269705ec0"},{"id":48861776364,"n":"BFit customer single-program source qualification","s":"queued","c":null,"sha":"6774be6a128c0dd6434abcd0a596d78269705ec0"},{"id":48861768807,"n":"BFit dedicated customer control login qualification","s":"queued","c":null,"sha":"68529c55f50f4ec1744acd394a40c110cb8f4ebb"},{"id":48861768756,"n":"BFit site smoke tests","s":"queued","c":null,"sha":"68529c55f50f4ec1744acd394a40c110cb8f4ebb"},{"id":48860832042,"n":"Provider history PostgreSQL 17 compatibility","s":"completed","c":"success","sha":"01b01e2a81c247ca78eac8bfefee47e8f4f4a3bf"},{"id":48860831982,"n":"BFit customer single-program source qualification","s":"completed","c":"success","sha":"01b01e2a81c247ca78eac8bfefee47e8f4f4a3bf"},{"id":48860831942,"n":"Connected beta baseline and family boundary","s":"completed","c":"success","sha":"01b01e2a81c247ca78eac8bfefee47e8f4f4a3bf"},{"id":48860831995,"n":"BFit site smoke tests","s":"completed","c":"failure","sha":"01b01e2a81c247ca78eac8bfefee47e8f4f4a3bf"}]. Next verify exact jobs, qualify true separate committed writer/history/receipt connections and durable confirmation/session hosting, real provider authentication and hosted synchronization, remaining native scopes and offline holds, app assembly/device/publication. No public guest, hosted customer, storefront or spending changes. Site publication fingerprint remains gated.

### Private service qualification PASS; dedicated workout lanes and durable confirmation

Exact 48861776364/job 150254317642 PASS with service initial receipt and recurring markers, actual rollback SQL cores and independently recomputed native worker; 48861768807/job 150254288435 PASS with actual dedicated control login. Added isolated committed fictional four-login qualification fcc6f3c357a417c132ad144796bedfea43c06e05, invoked after rollback browser tests at 52c2f9b5f29a24f780d6dd6f389d32ad78a1f6d8, workflow 1b78c85d67c4b666918deed4280f34c43eb82f9d run 48862629923 in progress when checked. Actual service uses dedicated control/writer/history/receipt logins, exact source and independent strength worker, committed initial/increment rows across separate connections, readback, cross-role denial, session revocation, gate off. Added single-host SQLite durable confirmation candidate 32d6487f13bdd9219dfcc0d4944921579409372d, stores only digests and expiry, atomic issue and delete-returning consume, exact binding, capacity and session revoke; integrated into actual dedicated lane fixture ea77fb3779c6d77986d471a6a215d6020e95e901. Standalone restart/race/expiry/revoke/capacity test 3ee56a33ac621b0f2301e64bc60429422a3d94e1; workflow 5ebd59b632f3d190d8cd7bb7571025e63f7f3542 runs [{"id":48862813850,"n":"BFit site smoke tests","s":"in_progress","c":null},{"id":48862813865,"n":"BFit customer single-program source qualification","s":"in_progress","c":null}]. No new test credit until exact completion. Durable confirmation issuer still requires actual authenticated UI, host storage custody, failover/clock and rollback qualification; session resolver remains simulated. Dedicated fixture uses ephemeral PG17, not hosted deployment. Next verify actual runs, assemble production hosting boundary and real account/session/confirmation flow, qualify native scopes and offline reconciliation, assemble app/device/publication. No live customer activation, storefront change or spend.

### Durable confirmation PASS; dedicated lane test correction; established session resolver

Exact 48862813865/job 150258021768 log BFIT_DURABLE_CONFIRMATION_PASS verifies persistence across restart, concurrent one-use, expiry/revocation/capacity. Overall dedicated-lane job failed at test-only schema-name lookup (InsufficientPrivilege), after executing committed initial/increment and receipt/history checks. Earlier 48862629923 same failure. Do not treat whole job as PASS. Corrected 61ea6129722278272876887701b5ee9604a7d3c4: administrator resolves OID for table and column privilege introspection, actual restricted connections must fail direct SELECT; no grants expanded. Exact corrected run 48863058638 state [{"id":150258892851,"n":"actual-single-program","s":"in_progress","c":null}]. Connected run 48863058761 PASS. Added established-account session resolver ff35c028be7dbe9659c8921e776682d801982c63: default disabled, only trusted opaque reference, fresh encrypted vault read, existing provider authentication, exact subject/session/timestamps, independent live account/session fence, second vault read to reject changed/revoked credential, returns only account and 8 claims. No signup, cookie issuance, refresh side effect, or unbound account bootstrap. Existing vault fixture expanded 84408a4dc996000dca3c9991a5e8a7fdb0024ce7; provider and live fence simulated, actual SQLite/AES-GCM; workflow 7f8ad03f397809c521cb31ee72ee4783f124f82b runs [{"id":48863255138,"n":"BFit customer session renewal qualification","s":"queued","c":null},{"id":48863255031,"n":"BFit site smoke tests","s":"queued","c":null}]. Current Supabase session docs rechecked: sensitive operations must check live auth.sessions, not JWT validity alone. Existing SQL fence retained. Next verify exact qualification and connect resolver to actual dedicated SQL inspect (distinct from renewal eligibility), host transport and account bootstrap/PKCE plus durable confirmation issuer, credential custody and deployment feasibility; no public activation before actual hosted and app/device gates. No storefront or live provider changes, no spend.

### Four dedicated lanes PASS; encrypted session SQL bridge and transport candidate

Corrected exact run 48863058638/job 150258892851 PASS: BFIT_DURABLE_CONFIRMATION_PASS and BFIT_CUSTOMER_SERVICE_DEDICATED_LANES_PASS (committed fictional rows, four separate restricted logins, durable confirmations and independently recomputed native worker). Earlier schema introspection test error fixed without grants. Exact 48863255138/job 150259602319 PASS established resolver and vault 41 assertions; provider/live fence simulated. Added established-session live eligibility adapter 49d7257792c2872c47f8958884007339634483a9 (exact binding/token timestamps, restricted same-owner inspect, active/paused only), CI encrypted vault/SQL bridge 875121e1158f65643f08b4f912071d69527f9e44 and dedicated SQL qualification 61cbd8f917c70f6cd6564c751a62cfd574b2d5fd including foreign account, elevated login, timestamp mismatch, revoked session and release gate denial. Integrated session bridge into actual service account controls b0c63c6d35c9d5893a593adf6b046e62c56b3a8f, simulated provider and fresh CI-only vault process; workflow e53875bf5df0cd49e72c43b969a168e2babd0155 run 48863756879. Added default-disabled WSGI transport 951dd138944b31b04366c18c714f5985e0cb59e9 with proposed same-origin route /bfit/api/customer-service on existing app origin, opaque cookie digest, exact origin/host/method/body limits, safe response envelope, no raw history or tokens, no CORS. Test fbdc17e18eaf1161bab754f069800d7fd00fbbf8; combined workflow a344ac16cf63b665e6e427d048114926c9adee02 runs [{"id":48863923154,"n":"BFit site smoke tests","s":"in_progress","c":null},{"id":48863923144,"n":"BFit dedicated customer control login qualification","s":"in_progress","c":null}]. No pass claim until jobs verified. Transport is offline WSGI candidate, not a deployed route; actual hosting must support Python/psycopg, TLS, request bounds/deadlines, log hygiene, persistent secret custody and secure cookie issuance. Existing Workers/Deno hosting does not automatically deploy this Python candidate; need qualify a no-extra-spend host/runtime choice, actual provider bootstrap/login/PKCE, durable confirmation issuer and session revocation, supported workout transitions/offline conflicts, assembly/device/fingerprint gates. No public or hosted changes, storefront edits or paid resources.

### HTTP service PASS and existing-host compatibility decision

Exact 48863923144/job 150261984939 PASS: BFIT_CUSTOMER_HTTP_TRANSPORT_PASS (18 request and 5 response denials), BFIT_CUSTOMER_SESSION_SQL_BRIDGE_PASS, BFIT_CUSTOMER_SERVICE_CONTROL_PASS. Current official Supabase Edge Functions limits and connection docs checked Dec 11: https://supabase.com/docs/guides/functions/limits and https://supabase.com/docs/guides/functions/connect-to-postgres ; free 150s wall-clock worker lifetime, 2s CPU limit; direct server-side PostgreSQL driver supported. Current Cloudflare Worker limits https://developers.cloudflare.com/workers/platform/limits/ free 10ms CPU; SQLite Durable Objects available free https://developers.cloudflare.com/durable-objects/platform/pricing/ subject to quotas. Render free https://render.com/docs/free does not provide durable local disks. Decision: preserve current Cloudflare public/guest origin and existing Supabase provider; qualify edge-compatible JS customer service with private server-side restricted SQL connections and independently qualified persistent credential/confirmation storage. Do not migrate Python WSGI or rely on ephemeral SQLite on a stateless function host; no new provider/paid plan. Python remains reference and test oracle. Free-tier suitability is not yet established: CPU, quotas, connection TLS/custody, durable state, rate limits and actual same-origin routing require tests. Existing wrangler.jsonc is assets-only; do not modify live deployment or QA runtime.

Added JS restricted control/receipt transaction candidate 2bffd0c51622aedaadbe7d0b8a988953ac4cacb6, default disabled, fixed operations, exact role/member checks, no caller SQL, parameterized claims, cleanup, commit/rollback/close. CI-only bridge 5e36df2c0a6eb9472a2526ee953c3838ab007fd6 and real dedicated PG fixture 6b671fba41abbc630fcd5adc6689a4a9158b4b4c exercise parity, cross-role/foreign/invalid receipt and revoked-session denials. Workflow 2365f19011cb15a530b9975c9a58a82482c6083e runs [{"id":48865003673,"n":"BFit customer single-program source qualification","s":"in_progress","c":null},{"id":48865003676,"n":"BFit site smoke tests","s":"in_progress","c":null}]. Bridge uses psycopg in CI only, NOT production IPC or actual Edge driver. Next pin and qualify direct Deno driver/TLS, port remaining writer/history/replay and session service integration, choose durable storage within existing plans, verify actual hosted customer path and supported scopes, app assembly/device/fingerprint. No hosted/public changes, no storefront changes, no spend.

### Edge control/receipt PASS; edge native writer and history implementation

Exact 48865003673/job 150265794627 PASS including BFIT_CUSTOMER_EDGE_TRANSACTION_SQL_PARITY_PASS, actual dedicated PostgreSQL control/receipt connections via CI bridge. Added independent edge-compatible native history replay and strict bounded JSON codec b03b86992f56fd405566c6c334bf1476addc53e8, rejects duplicate JSON keys and unpaired surrogate, reconstructs initial/replacement/addition history against trusted head and checkpoints, no semantic or restore authority. Added edge writer/history lanes 484fb95d397d27a2452809c6afb38248fcb88440 with fixed SQL, review-exact callback, canonical bytes/digest, exact prior inventory, role isolation, rechecked head. CI bridge 9352600ae4b47d5822877e89caec8ba20c52057d, actual browser packet 6aae4caa24b51258b92d918e85b146ea335004de, dedicated fixture c680b6d92c20e3881b5d870d19c0bb522ab718af: compare edge history to Python oracle, commit actual Weekend Warrior addition after prior Python saves, duplicate and wrong-lane denial, receipt and revocation checks. Actual addition transition remains trusted CI observation, native source independently recomputed. Strict codec/replay denial test ee183b3d93f462b50d75d57cdd8dee55a71cb7b5. Workflow 2d11bbfbf0615598b5571654e68200f07fe749e6 runs [{"id":48866252987,"n":"BFit customer single-program source qualification","s":"in_progress","c":null},{"id":48866251995,"n":"BFit site smoke tests","s":"in_progress","c":null}]. New paths not qualified until exact success. Direct Deno driver, runtime CPU/memory and storage limits remain untested (full history replay is bounded but may exceed free edge CPU at upper limits). No production route, role provisioning, actual auth deployment or public release. Next prioritize real driver, edge native binder and deployable service/runtime, durable state, actual provider bootstrap and native scope/offline qualification. No storefront edits or expenses.

### Four edge transaction lanes PASS; direct driver dependency and TLS boundary

Exact 48866252987/job 150270241809 completed success: strict history replay denials, control/receipt SQL parity, native SQL parity with actual committed additional program and independent history reconstruction. Direct driver still not used. Official provider docs checked 2026-12-11 https://supabase.com/docs/guides/functions/connect-to-postgres and https://supabase.com/docs/guides/database/connecting-to-postgres ; current Postgres.js v4.3.0 published Dec 8 per npm. Do not select older v3.4.9 given upstream reports https://github.com/porsager/postgres/issues/1189 and https://github.com/porsager/postgres/issues/1248 on transaction/reservation connection loss. Current v4 changelog and actual fault injection still require qualification; latest version is not evidence of safety. Existing local registry request failed DNS (EAI_AGAIN), no lock invented. Added default-disabled direct driver adapter 557b51d746f33847f5da4e9120354f61af87df24: proposed fixed per-lane login names and existing pooler hostname transaction port, trusted CA, strict TLS, single dedicated reservation, no shared reuse, retire on any query error/connection close, bounded timeouts, close. Login names are candidates only, no hosted role creation. Mock contract 77abfbf36c50a3877fe720bbe5000feb741d7081. Metadata-only isolated lock workflow c9fc6a5492d84e310873b52c4336335bb7b5f6d8 runs [{"id":48866739036,"n":"BFit site smoke tests","s":"in_progress","c":null},{"id":48866739126,"n":"BFit customer edge driver qualification","s":"in_progress","c":null}]. It resolves exact 4.3.0 lock using official registry, ignores lifecycle scripts, does not execute dependency, prints candidate lock for review. Next retrieve and commit exact lock, test actual pinned client against local TLS PostgreSQL, deliberate backend disconnect and ambiguous commit handling, Deno/Edge compatibility and actual provider pooler role identity. Then port binder and assemble hosted edge service. No live provider change, credentials, public launch, storefront or spending change.

### Locked direct driver TLS/fault qualification PASS; edge review binder

Exact 48866739126/job 150272010538 PASS mock connection contract and registry lock metadata for postgres 4.3.0. Committed actual lock/package e6184fcdce61a40323d02d807ed9d08d6fb592e8 / 2be276dab506e06ea439e265747c8e82ea822b74 (registry integrity exact, not invented). Actual locked driver qualification 5d58c0e3c784ec6ef5290d1cb3f4cc1fbf5b1094 / workflow 0efa9f98f905c9b8bc1b948259afdf6dc42c8b5d run 48868869173/job 150279599532 PASS BFIT_CUSTOMER_EDGE_REAL_DRIVER_PASS: local PG17 TLS verified, incorrect CA and hostname denied, normal committed insert visible, terminated transaction not committed, subsequent write refused. Uses CI-only loopback factory mapping proposed hosted config to disposable database, not provider pooler or Deno; no proof of post-COMMIT response loss handling or actual hosted restricted role identity yet. Existing receipt-only recovery remains required for unknown write outcome.

Ported native initial/recurring review binder to JS f32c226c3cd410e260ab8fe25e077f075d0d72cb: strict full source, exact source/native digest and proof, trusted head and one-change continuity, independently configured transition callback, short-lived exact evidence. Actual sealed native browser source and independent strength replay fixture 9fcfeca58e5bf7ef2b771c945e2a1999c0925bf6, tests changed evidence, duplicate JSON, invalid proof, stale head, wrong operation and expiry. Workflow d22cf5adb17f804c277d35311c597fe6b88adc9a runs [{"id":48869102842,"n":"BFit customer single-program source qualification","s":"in_progress","c":null},{"id":48869102844,"n":"BFit site smoke tests","s":"in_progress","c":null}]. No binder test credit before exact pass; history callback in this browser binder test is a fixture, production composition still required. Next connect all JS lanes to locked real driver in a single Deno-compatible fixture, compose actual edge service and durable storage/credential custody, qualify provider pooler/auth and bootstrap, native scope and offline conflict behavior, connected app/device/fingerprint. No public, hosted or storefront changes; no spending. Preserve earlier hosted disposable trial retirement records.

### Edge binder PASS; direct TLS edge service assembly

Exact 48869102842/job 150280440595 PASS BFIT_CUSTOMER_EDGE_REVIEW_BINDER_PASS (actual browser source, independent strength replay, nine denials), and earlier native SQL parity remained green. Added private default-disabled JavaScript service composition a663c84880130d1bd014acf25b50aacc326ea565: strict request, trusted opaque session, same-account checks, exact one-use confirmation, initial/increment review, fixed control/receipt/history/write lanes. No public HTTP or login issuer. Added direct driver service fixture 62ebb7081669f0cc94e62cc9610e7a37b0f414c4: sealed actual browser source, independent strength replay, four restricted logins using locked Postgres.js over TLS, enrollment, enable, initial and recurring commit, receipt recovery, duplicate/stale and foreign input holds, independent history. Session and confirmation fixtures simulated, provider not contacted. Separate fictional subject/account in real dedicated SQL fixture 8acb5d77a9664d61cfe2da0b449f7204cbf1c1c1; verifies counts across both accounts and revokes second fixture session. TLS setup on disposable CI service plus locked dependency install ee74a4ebb9f858f6f29373bb4e4f0ac3ba730417; exact runs [{"id":48871276021,"n":"BFit site smoke tests","s":"in_progress","c":null},{"id":48871276199,"n":"BFit customer single-program source qualification","s":"in_progress","c":null}]. No direct-service PASS until exact job and marker verified. Prior Python and bridge qualification still reference; no new real customer data. Remaining actual Deno runtime/package compatibility, durable edge session/confirmation storage, authenticated bootstrap/PKCE and live session checks, host transport and pooler role/TLS provisioning, native transition breadth/offline conflicts, real hosted qualification then connected app/device/fingerprint. No live deployment, storefront edits or extra spending.

### Direct edge service PASS; durable edge confirmations

Original 48871276199/job 150288117161 failed at initial native source review, after earlier binder/SQL checks passed. Root cause: subprocess omitted BFIT_SERVER_NATIVE_REVIEW guard needed by sealed review build. Restored explicit CI guards c8f77d8c033f0a2bf570e5a49ddd22185a9c7b35; no reviewer policy bypass. Exact corrected run 48871863926/job 150290206774 PASS, marker BFIT_CUSTOMER_EDGE_DIRECT_SERVICE_PASS: locked direct TLS driver, all four dedicated lanes, actual native browser source and independent strength replay, committed initial/recurring SQL. Session/confirmation simulated; no hosted connection. Added edge SQLite confirmation store a653436a0c332121b9c3ebc57a7c550c64b009a6: hashed one-use tickets, exact binding, atomic consume, expiry, bounded capacity, session revocation. Actual SQLite reopen and competing-consumer test bd83a86136a58b0dd6e21a8830a6f7e196cc72fc; integrated persistent confirmation into direct service fixture 324e6dd3c053327677a69bd06bbbcfca400e077b. Workflow d5984432d3878465dfde7d8a6d6cf6b2efab9d24 runs [{"id":48872060359,"n":"BFit site smoke tests","s":"in_progress","c":null},{"id":48872060392,"n":"BFit customer single-program source qualification","s":"in_progress","c":null}]. Do not claim new storage qualification until exact job and markers verified. Node SQLite storage contract only; hosted durability and explicit confirmation issuer still require implementation and qualification. Next: verify new run, durable credential/session registry and verified provider lifecycle integration, Deno/hosted runtime, controlled hosted pooler roles/TLS, app client sync/recovery and device/publication. No production/hosted/public or storefront changes; no spending.

### Persistent edge confirmations PASS; encrypted established session and Fetch transport integration

Exact 48872060392/job 150290907849 PASS BFIT_CUSTOMER_EDGE_CONFIRMATION_PASS (actual SQLite reopen, competing consumers, expiry/revoke/capacity) and BFIT_CUSTOMER_EDGE_DIRECT_SERVICE_PASS (locked direct TLS, four lanes, persistent confirmations, simulated session). Added encrypted established-session integration 988b63a304bfc25c5b3f2146e3de7d0932b6262b: actual AES-GCM SQLite vault, provider user endpoint simulated, real restricted control inspect as live account/session fence before each established-account service action, vault revocation denies further operations; bootstrap remains simulated, no real provider call. Added Fetch transport 808a8d079dfa504c72364c0777c2b078b7ef23c6 with default hold, exact app origin/path, same-origin request, opaque cookie hash, bounded streaming body/deadline, exact response envelopes and no-store. Integrated all direct fixture calls through this transport a81154675f112e0c6c19b131e232b6c45c63cbed. No-permissions Deno transport fixture c83f6f68633dc46986e47f22e99817733b377602, qualification workflow 3d59524492f8074e24a353dc24c0502ca1998f7b exact runs [{"id":48872580904,"n":"BFit customer single-program source qualification","s":"in_progress","c":null},{"id":48872580774,"n":"BFit site smoke tests","s":"in_progress","c":null}]. No pass until exact test results verified. Fetch contract is not a deployed route or cross-host proxy. Deno check/transport test does not qualify actual driver in Deno or provider Edge runtime. Remaining: actual auth bootstrap/PKCE and secure cookie issuance, durable storage host binding and key custody, provider session validation and renewal, direct Deno driver and actual pooler-role/TLS provisioning, bounded CPU/quotas, customer native transition scope/offline reconciliation, actual hosted qualification and connected app/device/publication. No hosted/public/customer/storefront changes or extra spend.

### Encrypted session and Fetch integration PASS; actual Deno driver and established sign-in bootstrap

Exact 48872580904/job 150292725561 PASS: persistent edge confirmations, BFIT_CUSTOMER_EDGE_HTTP_PASS in no-permission Deno (14 request/5 response denials), BFIT_CUSTOMER_EDGE_DIRECT_SERVICE_PASS with real locked TLS driver/four restricted lanes, actual native source, independent strength replay, encrypted SQLite session vault, real SQL live session fence, persistent confirmation and Fetch transport. Provider/initial enrollment bootstrap simulated. Official Supabase changelog and connection/PKCE docs rechecked Dec 11: https://supabase.com/changelog.md ; https://supabase.com/docs/guides/functions/connect-to-postgres ; https://supabase.com/docs/guides/auth/sessions/pkce-flow . Added actual locked driver Deno runtime test 2e70f538daf80016f82d28be7d4633084a4a1625, same disposable TLS PG17 and interruption/CA/hostname tests after reset of local fixture only, loopback network permissions. Added default-disabled private established-account PKCE exchange/credential admission 23387747c0286cf5ab8bd142f3b4f985683b53aa: consume exact one-use flow, verify provider token, trusted read-only account lookup and live session check, encrypted vault create, recheck then return opaque Secure/HttpOnly/SameSite=Lax cookie only; retire local credential on admission failure. No implicit enrollment, unknown account held; actual read-only subject->account lookup SQL and durable flow consumption not yet implemented. Test b988e1d8e19796dd5c666a9aef9d42c551af3ed0 uses actual SQLite AES-GCM and simulated provider/account lookup/flow/live checks; workflow 1bab8b5e48b70ce1b8d69453bb7c7a14b71c4f18. Runs at checkpoint [{"sha":"2e70f538daf80016f82d28be7d4633084a4a1625","runs":[{"id":48873091399,"n":"BFit customer edge driver qualification","s":"completed","c":"failure"},{"id":48873088113,"n":"BFit site smoke tests","s":"in_progress","c":null}]},{"sha":"1bab8b5e48b70ce1b8d69453bb7c7a14b71c4f18","runs":[{"id":48873262519,"n":"BFit site smoke tests","s":"in_progress","c":null},{"id":48873262450,"n":"BFit customer single-program source qualification","s":"in_progress","c":null}]}]. No pass credit until exact results. Refresh token min16 remains unverified against actual GoTrue opaque token format; before hosted admission confirm provider contract and adjust consistently across vault/renewal/sign-in if necessary. Deno local driver is not proof of Supabase Edge sandbox/pooler compatibility. Next prioritize actual own-account lookup, durable browser-bound PKCE flow and separate explicit first enrollment, provider storage/key custody, actual hosted isolated admission, native transition/offline coverage and app release. No live/public/provider/storefront modifications or additional expenses.

Follow-up exact Deno direct driver 48873091399/job 150294525212 FAIL at first SQL operation (check-real-driver.mjs line 15, admin CREATE ROLE) with CONNECTION_CLOSED 127.0.0.1:5432. Same exact run Node TLS/fault marker PASS; local fixture reset succeeded. Do not treat Deno driver as qualified, do not weaken TLS or silently downgrade dependency. Isolate Deno npm TLS/driver compatibility with non-mutating handshake and SELECT probe; consider independently pinned alternative driver or existing compatible runtime only after review. No public or hosted change. Sign-in qualification 48873262450 state [{"id":150295138368,"status":"in_progress","conclusion":null}].
