# Owner local launch checklist — controlled QA only
Status: real hosted hard-disabled smoke PASS, GitHub Actions 48710700946 (401 unauthenticated, 503 authenticated, local logout). No manual access JWT needed for that step. Hosted synchronization is still off.
## When home — first screen only
1. Open the existing BFit Supabase project in the dashboard (project ref plymigufepnnlzgybpuh); open the existing Windows PowerShell and BFit repo folder if available. No resets, new paid projects, schema changes, or credential sharing.
2. In PowerShell run the harmless checks:
```powershell
git --version
py --version
py -c "import psycopg; print(psycopg.__version__)"
```
If using Python rather than the Windows launcher, use python instead. Report only the version numbers or error message without passwords or tokens. Do not install anything until requirements are checked.
3. Find the previously downloaded official Supabase DB CA file; confirm it exists without showing its contents. If missing, use the project Connect/SSL settings to obtain the official certificate. Do not change DB passwords.
4. Open https://supabase.com/dashboard/account/tokens; check whether creating a scoped token is offered and whether it can be restricted to the BFit project and Edge Function Secrets read-write. Do not create a token yet or paste a token into chat. If scopes unavailable, hold rather than use a classic broad token.
5. Confirm the operator has exclusive access to the sandbox during the test. Use a clean trusted local terminal with verified TLS and no tracing/debug/proxy interception. Confirm provider result/log handling before a live canary. The reviewed script defaults to plan-only; no live flags until these gates are met.
## Launch acceptance after the canary
- Actual metadata delivery and exact-name cleanup, no persistent DB canary rows. Runtime import check with non-signing canary still needs qualification; do not interpret delivery as sync authority.
- Exact scoped activation with fixed disposable account, 15-minute maximum, no real customer data. Exercise append, transition, duplicate/retry, mismatch, offline reconnect, pause, export and separate restore review; close write gate first, revoke keys, clean secrets, retain necessary privacy access. Readback, consent and session checks.
- Physical iPhone: use a separate test context, not existing personal training records; open approved private candidate in Safari, verify install only if candidate supports it, test fresh-start, saved workout, reload, offline open, close/reopen, network reconnect, duplicate denial, export, cancellation. Record iOS/browser, build, observed outcome; no photos containing sensitive records. Do not clear existing browser data or uninstall the live app.
- Final release: separately review the actual hosted frontend artifact, source changes, user instructions and feature visibility. Current guest browser beta is unchanged and offline/account features are not publicly advertised. Do not blindly refresh source fingerprint. Private pilot first, then public release if all gates pass. No new features until launch.

## Updates before owner returns
Hosted revoked-only generator rehearsal PASS: PostgreSQL generated two distinct 32-byte keys, computed purpose-separated HMAC internally, rejected both because revoked, deleted test rows and rolled back. Independent counts keys/admission/enabled consent/mixed events/active QA sessions all zero. This is not proof of secret API delivery, runtime import, or safe transport result logging. Next local action remains version/CA/scoped-token readiness, not live execution. Full evidence matrix: CONTROLLED-HOSTED-QA-ACCEPTANCE.md.

## Hosted canary default-denial complete
Actual live 48714110592 PASS: no credentials 401; publishable-only exact 409 hold; active disposable session verified; authenticated random unconfigured namespace 409 hold; logout; independent database counts zero. All four deployed source files exact. No secret transfer yet.
Once Python, psycopg and the official certificate are confirmed, first use the new read-only preflight mode (no PAT, no disposable JWT):
```powershell
py technical/provider-sandbox/local-revoked-secret-canary.py --preflight --pooler --ca "PATH-TO-YOUR-OFFICIAL-CA-FILE"
```
Only run from checked-out integration branch after confirming the real CA file path and session pooler. Password prompt is local/hidden. Share only PASS/HOLD status; if failure, stop. This checks database TLS connection, three function pins, three denied roles and six zero counts. It does not prove provider result logging or scoped token availability, so do not proceed to live transfer automatically.
