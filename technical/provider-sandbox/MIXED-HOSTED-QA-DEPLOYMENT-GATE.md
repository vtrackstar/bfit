# Mixed workout hosted QA deployment gate
Status: HOLD. Development evidence only. No hosted schema change or release authorized by this file.

## Scope and entry
- One separately approved disposable QA account, never owner/customer data. Existing guest beta remains independent. Existing QA consent off until explicit official opt-in; no admin SQL bypass. Do not reuse retired TLS probe or broad service role.
- Exact integration revision, portable Deno bundle, existing provider project and existing single head/anchor/event authority. Default-disabled server gate, distinct transition/append signing purposes, no client-supplied identity, key, history or signature.
- Before any hosted change: compare exact schema/role/function definitions, owner ACLs, effective RLS, session helper, extension schema and available quota with reviewed migrations. Verify existing native-only APIs do not corrupt mixed history; preserve their behavior on native accounts. Require format-aware export, restore review, erasure and consent pause/reconnect, including old-path denial for mixed format. Do not treat native-only export hold as a completed privacy path.
- Stage exact forward and reverse migrations in disposable PG17. Fixture SQL is not an approved migration. Verify default-disabled RPCs and no direct table access to client roles; explicit activation and short-lived purpose-bound keys only after review. No key material in Git, logs, user chat or browser. Confirm server request logging/redaction, memory and CPU bounds, and hosting quota before activation.
- Build exact server entry with bounded request parser, runtime-owned immutable config, QA allowlist, authenticated same-bearer RPC calls. Verify Deno import graph with no remote dependencies and artifact digest. Existing orchestrator is not yet HTTP entry.
- Required additional recovery contract: if entire client-facing response disappears before receipt metadata reaches device, recover by original intent/command bytes without issuing a second write; current metadata-based reconciliation handles RPC response loss inside server and retained receipt metadata only.

## Controlled live evidence (separate owner approval required)
1. Record redacted baseline and exact existing native history digest, counts, consent revision and session validity. Use only fictional QA training records.
2. Stage disabled endpoints; assert unauthenticated, wrong account, disabled consent and forged/expired ticket denials. Verify no changes to head or grants.
3. Activate only approved QA scope; explicit consent via ordinary existing account flow. Initial transition + first reviewed batch atomic, independent readback, preserved prior prefix. Append second batch, verify receipt and exact retry after later append, stale ticket hold.
4. Exercise actual network failure, revocation, pause, re-consent and old-ticket denial, export while paused, one-time restore review, authorized training deletion and erasure receipt. No physical device or real member data until live evidence passes.
5. Disable gate, revoke/retire both purpose keys, revoke temporary endpoint access if needed, revoke QA session and disable consent by official flow. Verify no access, no extra grants, no remaining active test credentials. Preserve redacted evidence.

## Rollback
- Before first committed mixed transition: disable entry, revoke temporary RPC execute grants, retire keys, remove only new verified dependencies with reverse migration in dependency order. Preserve existing roles/tables/functions and pretest native state.
- After any committed mixed transition: **do not drop mixed readers or revert schema blindly**. Disable new writes and retain privacy/read/erasure support. A legacy-only recovery function cannot reconstruct mixed history. Preserve exact original legacy prefix; recovery/cleanup only via explicitly approved disposable-account lifecycle with independent digest/readback. Never truncate shared tables or delete actual training records to regain compatibility.
- If privacy, migration or rollback qualification fails: keep advanced sync closed and public guest beta independent. Do not refresh public release fingerprint to bypass guard.

## Acceptance
All gates need evidence at the exact candidate revision: code and CI, restricted runtime/SQL, actual hosted disposable QA, privacy lifecycle, physical mobile/offline, private pilot, final release audit. No assumed pass from another fixture or green browser test. No new paid service authorized.
