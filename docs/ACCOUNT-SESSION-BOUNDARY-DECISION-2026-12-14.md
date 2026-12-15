# BFit account session boundary decision — 2026-12-14

## Decision status: SELECTED — Path B (server-owned cookie/session)

The canonical customer identity boundary for the next implementation is the existing server-owned cookie/session runtime. The browser Supabase bearer/PKCE snapshot client is not the customer identity authority and must not be mounted alongside it. Keep the existing snapshot endpoint dormant during migration; do not delete its schema or data.

The current code contains two distinct account designs. They must not be treated as compatible merely because both use Supabase.

### Path A: optional snapshot sync transport

- `account-sync-client.mjs` performs browser-side Supabase email OTP/PKCE.
- It holds access and refresh tokens in memory and sends `Authorization: Bearer` to `/bfit/api/account-sync`.
- The deployed Worker forwards that route to the `bfit-account-sync` Supabase Edge Function.
- The Edge Function validates the bearer token against Supabase Auth, rejects anonymous identities, and stores a per-auth-user snapshot in `bfit_account_sync_training_snapshot`.
- The database currently contains zero snapshot rows and zero stored record bytes.

### Path B: existing private customer-runtime candidate

- `connected-account-client.mjs` uses same-origin `credentials: "same-origin"` requests to `/bfit/api/customer-auth/*` and `/bfit/api/customer-service`.
- `customer-edge-http-candidate.mjs` accepts only the server-owned `__Host-bfit-customer` cookie and explicitly rejects the `Authorization` header.
- `customer-runtime-composition.mjs` resolves that cookie through the existing server-owned vault/session, derives account identity from verified claims, and gates account operations and record service operations.
- Its service uses a separate receipt/replay contract; it is not the snapshot GET/PUT API.

### Proven incompatibility

A request from Path A cannot be passed directly into Path B: the cookie transport explicitly rejects bearer authorization. Conversely, Path B does not expose a browser bearer token that can be sent to the snapshot Edge Function. A synced `bfit-coach-team-v1` record is data only and cannot establish workspace membership, Coach/Team role, or authority.

### Deployed reality

The active Cloudflare Worker currently implements only `/bfit/api/account-sync` as an API route. Other `/bfit/api/*` paths return 503. The account-auth and customer-service runtime candidate is not attached to that Worker. The Supabase snapshot function is active at version 4, but no authenticated roundtrip has been qualified and no snapshot rows exist.

## Selected boundary and implementation contract

Use only the server-owned cookie/session runtime. Attach its reviewed customer runtime to the Worker and expose narrowly scoped account and Coach/Team operations that derive the account from the verified server session. Never accept caller-supplied subject/account IDs, browser bearer tokens, role claims, or workspace membership as authority. Map all account data to the server-derived customer account. The browser receives only a host-only, secure session cookie.

The standalone Supabase bearer/PKCE snapshot transport is a migration candidate only. Do not mount it in the app, accept it as an alternate identity, or write snapshots through it while Path B is canonical. Preserve its endpoint/schema in dormant state until a separately reviewed migration proves safe data ownership and cutover.

No hybrid fallback is permitted. No role or workspace authority may be inferred from sync records, email, paid tier, client UI, or a local mode switch.

## Coach/Team adapter dependency

The current Coach/Team gateway is a fail-closed injected contract. It needs the exact selected server session resolver and a separately approved current membership/action reader. Every Coach/Team operation must recheck account, tenant/workspace, service lifecycle, occurrence, subject, action, and membership epoch in the same transaction as the canonical read/write. Until those host dependencies exist, keep the gateway unmounted and the role surfaces private.

## Admission criteria

- One canonical identity/session boundary selected and documented.
- Same-origin callback/session lifecycle, expiry, revocation and logout tested.
- Account ownership maps deterministically to the server-derived user/account.
- Real app storage adapter identified; export and restore preserve the local record authority and conflict rules.
- Coach/Team membership and action authority are independent of account sync data and rechecked on every request.
- Authenticated read/write/readback roundtrip and two-device reconciliation tested without overwriting local data.
- Guest mode and offline local records pass unchanged regression.
- No production deployment until all above pass.

This is an architecture decision, not release approval. Keep customer routes and the owner/restricted pilot gate disabled until the production app storage adapter, callback, session lifecycle, and live end-to-end qualifications are complete.

## Release checklist

The ordered release gates are maintained in [BFit Launch Readiness and Release Gates](BFIT-LAUNCH-READINESS-AND-RELEASE-GATES-2026-12-14.md). This decision controls identity architecture; the launch checklist controls the broader release sequence. Both must be satisfied before production admission.

## Additional live-state readback — 2026-12-14

Read-only Supabase inspection confirms the dormant customer-runtime release gate is closed: `enabled=false`, `owner_pilot_enabled=false`, `restricted_trial_enabled=false`. Its hosted credential, PKCE-flow and confirmation tables each contain zero rows. The separate snapshot table also contains zero rows. The customer runtime's database schema exists, but there are no active customer sessions or enabled owner/restricted pilot.

This means the cookie runtime is not a live identity service today. The bearer snapshot endpoint is deployed and the Edge Function is active, but its browser entry/callback and local-record adapter are not connected and no authenticated roundtrip has been performed. Neither architecture is production-qualified. Do not infer that an installed schema means the service is enabled or that the deployed snapshot endpoint proves a working account UI.

## Rationale and implementation sequence

Path B is selected because it already has server-derived account mapping and richer customer lifecycle controls.

Reasons:
- The customer runtime already derives an account ID from verified provider claims and the existing account mapping; the snapshot function keys data directly by Auth user ID.
- The customer runtime stores provider authorization and refresh material encrypted in the server-side state vault, with generation, expiry, renewal and revocation state. The browser receives only a host-only session cookie.
- The existing customer service already uses explicit confirmation, receipt/replay and account lifecycle controls. The simple bearer snapshot endpoint does not yet share those controls or the canonical local record writer.
- The Coach/Team gateway can consume the same server-derived session object without accepting a browser-selected actor or role.

Required implementation sequence:
1. Keep the customer release gate closed while wiring and qualifying the existing runtime into the deployed Worker; do not enable an owner pilot or restricted trial merely to make the route respond.
2. Add account-sync read/write as a narrowly scoped operation under the same resolved account session, with explicit consent, current revision, immutable receipts and the real app's approved storage adapter. Do not map a second Auth-user identity or use the bearer snapshot function as a parallel writer.
3. Supply the Coach/Team gateway with that same trusted session resolver plus a separately approved current workspace membership/action reader; call canonical workout/attendance operations in the same transaction.
4. Only after exact source/package, local storage, callback, revocation, deletion/export, restore and two-device evidence pass, plan the cutover of the standalone bearer snapshot endpoint. Until then leave it dormant and do not delete its data/schema.

This recommendation does not remove the requirement for a reviewed local-record authority. The production app's actual writer is still not identified in the accessible source tree; the tracked common IndexedDB module is a diagnostic fixture. No live user records may be routed through that fixture.
