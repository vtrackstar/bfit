# BFit — restricted hosted connection qualification
Status: staged, disabled by default. Not a deployment or write authorization.

## Verified December 10
- Hosted same-bearer session qualification: 48623675863, both jobs successful.
- TLS configuration 48624476901 failed before tests because GitHub could not resolve the setup-python pin. Verified v6 immutable ref ece7cb06caefa5fff74198d8649806c4678c61a1; corrected run 48624909655/job 149432874607 passed 14 configuration denials. No network connection.
- Direct transaction-local SET of protected logging parameter failed (42501). A temporary NOLOGIN role capability probe successfully applied all three role-level settings, verified catalog and intentionally raised P0001 to roll back the entire probe. Follow-up catalog confirmed both ephemeral and proposed connection roles absent. No global changes.
- Local role, TLS configuration and actual hosted authentication qualified independently. Actual restricted hosted connection remains unqualified.

## Owner-assisted secret handoff, only when ready
The connected tools currently cannot securely set repository or Edge Function secrets. Do not send passwords, DSNs or access tokens in chat or commit them. No new paid services.

1. Verify the sandbox project plymigufepnnlzgybpuh and its shared transaction pooler hostname/CA in the provider dashboard Connect panel and Database SSL configuration. Download the provider CA, preserve exact PEM bytes and compute SHA-256. Do not use a wildcard host as the actual destination. No paid dedicated pooler.
2. Prepare dedicated bfit_qa_connection_probe NOLOGIN role with NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 2, no membership or table/function grants. Set role-level log_statement=none, log_parameter_max_length=0, log_parameter_max_length_on_error=0. Verify all effective settings and only CONNECT as necessary. No role has been created yet. Do not alter shared database configuration. Confirm role creation and catalog before activation.
3. Use a secure administrator connection and local password manager to generate a unique random credential; use an interactive psql password command or secure provider-supported credential provisioning rather than placing a plaintext password in SQL, source or chat. Enable LOGIN only after password and restrictions are established. Dedicated credential only, never postgres or service_role.
4. In repository Actions settings set secrets BFIT_HOSTED_PROBE_PASSWORD and BFIT_HOSTED_CA_PEM; set variables BFIT_HOSTED_POOLER_HOST and BFIT_HOSTED_CA_SHA256. Preserve exact certificate bytes (including trailing newline). Confirm credential and role expire/are removed after qualification. Do not enable BFIT_HOSTED_TLS_PROBE_ENABLED until reviewed. Actual job requires variable exactly 1 and a qualifying push on candidate branch.
5. The actual probe must pass config-only first; verified TLS with hostname + pinned CA, exact login, no role membership/elevation, no private table or existing BFit RPC access, no prepared statements, effective logging protections, read-only transaction and two successive checks. It emits only sanitized results. Any missing setting or connection failure is a hold; no permission broadening or fallback. No user/workout records accessed.
6. After test, disable the variable, revoke/remove temporary credential and role after sessions close, remove probe secrets; record cleanup. Separate scoped durable writer credentials and provider-side locked session authority remain a later qualification. Passing this probe is not release admission.

## Current boundary
No provisioned credentials, no real pooler connection, no app deployment, no account/history or consent changes. ECAS checkpoint is source of truth.

## December 10 final pre-provisioning gate
Actual hosted rollback-only dry run created the exact proposed NOLOGIN role, set role logging and read-only/timeout defaults, then checked catalog ACLs. Intentional P0001 rollback marker: private_table_access=0 bfit_rpc_access=0 memberships=0 schema_create=0 settings_verified=1. Follow-up count=0. No role or secrets persist. This proves catalog compatibility, not effective settings after connecting through Supavisor. No global grants changed.

The actual job now requires an explicit manual workflow_dispatch on feature/bfit-combined-account-offline-2026-12-09 and BFIT_HOSTED_TLS_PROBE_ENABLED=1, after the workflow is made available for dispatch. A routine push cannot activate the credentialed job. GitHub requires workflow_dispatch definition on default branch; if absent there, use the pre-reviewed candidate's existing push-gated workflow only after a deliberate owner-approved opt-in, or an explicit approved default-branch workflow-only change; do not merge app code to default just to dispatch. Keep flag off until that path is verified.

Owner setup should be limited to safe credential provisioning; assistant can prepare restricted NOLOGIN role after readiness and verify metadata. Never reset or share existing postgres password solely for the probe. Credential/CA secret names in this document remain exact. CA hash on Windows PowerShell: (Get-FileHash -Algorithm SHA256 -LiteralPath 'path-to-downloaded-ca.pem').Hash.ToLowerInvariant(). Use the same PEM bytes in the Actions secret, not re-encoded text. Confirm no added spend. After secure provisioning, validate actual connection and settings twice, then revoke/remove dedicated credential and probe role, with sanitized cleanup evidence. Do not authorize hosted writes on the basis of this probe alone.
