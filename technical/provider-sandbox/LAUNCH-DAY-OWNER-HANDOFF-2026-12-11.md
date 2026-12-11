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
