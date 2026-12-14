# BFit account-sync handoff — 2026-12-14

## Owner-facing summary

No local Windows PostgreSQL, hidden-folder recovery, password-manager work, or database password is required for normal BFit account synchronization. The supported path is the existing hosted Supabase project plus the private connected host. Disposable PostgreSQL 17 is used by GitHub Actions for repeatable tests; it is not a user setup step.

The offline account-sync implementation is already substantially built and has passed browser and PostgreSQL 17 rehearsal. It is not yet live for customers because the hosted project still lacks the journal schema/functions required by the sync runtime, and all account-release gates remain off.

## Verified code and CI

Working branch: `prep/disposable-trial-initialization-2026-12-13`

Latest branch head before this handoff: `e2e694b2de45e41016f9bd2c2aaf6574652e62eb`.

Successful checks:

- GitHub Actions run **49169485281**, job **151256720532**, `BFIT_CONNECTED_OFFLINE_HOST_BROWSER_PASS`: exact private connected host; synthetic authenticated proxy/receiver; existing guest and nested shell coexist; offline three-session original disk; changed consent held; lost-response receipt recovery; eleven unique writes; verified local clear. The test explicitly downloads a workout day, opens it offline, then synchronizes it after reconnect.
- GitHub Actions run **49169485272**, job **151256720633**, `BFIT_EXACT_RESTRICTED_RUNTIME_SQL_CONTROL_PASS`: exact sealed host/runtime/client against disposable PostgreSQL 17; encrypted session state; consent/control revisions; journal append/replay; offline restart and interrupted-update recovery; admission holds; restricted trial gate and expiry/revocation checks; nonpartitioned deletion rollback; core extension rollback. All fixture changes were rolled back.
- Earlier real hosted-auth qualification passed in GitHub Actions runs **48498646266**, **48485036051**, and **48502287584**. Those checks used the existing disposable email/password QA account and the then-deployed auth validator. They do not prove that the newer email-OTP/PKCE customer runtime or workout journal is live.

These are CI/rehearsal results, not proof of public production sync.

## Read-only hosted Supabase inspection

Project: `bfit-account-sandbox` (`plymigufepnnlzgybpuh`).

Current inventory:

- 18 tables across six `bfit_*` schemas.
- All 18 tables have row-level security enabled and forced.
- `bfit_training_candidate` currently contains seven tables: `anchor`, `consent`, `erasure_receipt`, `event`, `head`, `initial_receipt`, and `restore_review`.
- No customer journal table or customer journal read/append functions are installed. The only currently matching mixed/journal routines are fixture export/inventory/restore routines.
- `bfit_account.customer_release_gate` currently reports `enabled=false`, `owner_pilot_enabled=false`, and no owner pilot subject assigned.
- Supabase Auth currently has two confirmed email identities. No email addresses were copied into this handoff.
- Applied migrations currently end at `20261212022552 bfit_owner_pilot_dormant_admission`; the dormant core/journal extension and restricted-trial gate have not been applied to the hosted project.
- No Supabase development branches currently exist. Creating one can incur usage charges and requires owner cost approval.

Deployed Edge Functions observed read-only:

- `bfit-auth-qualification`: deployed auth/JWT qualification endpoint.
- `bfit-customer-runtime`: connection-probe runtime, not the full customer sync service.
- `bfit-owner-account-pilot`: owner-only pilot; training writes/confirmation remain disabled.
- `bfit-mixed-workout-staging`: staging/QA path.

Do not overwrite these functions as a shortcut. The restricted connected runtime is a separate candidate and should be deployed under a new function name only after its hosted schema and admission gate are approved.

## Private QA host

Netlify project `bfit-connected-qa` is protected by team SSO. Its latest observed deploy was ready, but this is a private QA host, not the public BFit app. No deploy or environment-variable change was made during this inspection.

## Authentication delivery constraint

The current customer provider adapter uses Supabase email OTP/PKCE. Supabase's built-in SMTP only delivers to addresses on the project's organization team and is not a public production mail service. Public email OTP requires custom SMTP. A social OAuth provider (for example Google) is an alternative, but it must be configured in Supabase Auth before the button can work. Do not disable email confirmation as a workaround.

The existing confirmed team email accounts can support a limited owner/team pilot if the owner authorizes it; that does not qualify public signup.

## Remaining steps — no local computer work

1. Obtain explicit owner approval before applying the tested additive, default-off journal/core schema extension to the hosted sandbox. This is a hosted database change; it is not a local PostgreSQL operation.
2. After the migration, deploy the restricted connected runtime as a **new** Edge Function with the trial gate still default-off, then bind the private SSO QA host to it. Do not enable general customer admission.
3. Run the real hosted email-OTP/PKCE session, renewal, journal read/write/replay, pause/resume, export, and deletion checks against a disposable account. Use existing protected CI credentials where appropriate; never ask the owner to paste passwords into chat.
4. Verify a second browser/device and offline reconnect against the hosted trial. Only after those checks and a separate release decision may general customer admission be considered.
5. Before public signup, configure a real email sender or a supported social OAuth provider. Keep email confirmation enabled.

## Actions not taken

- No hosted schema migration or database write.
- No Supabase Edge Function deployment or replacement.
- No Supabase Auth user creation, email send, or provider setting change.
- No Netlify deploy, environment-variable change, or SSO change.
- No production account gate enabled.
- No customer workout/nutrition records read or modified.
- No local Windows folders, PostgreSQL services, passwords, or recovery files touched.

The next owner decision is only whether to authorize the additive schema extension on the existing hosted sandbox. There is no need for the owner to run PowerShell, open hidden folders, recover a local database, or share a password.
