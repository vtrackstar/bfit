# Account release — consolidated attended handoff, December 14
The upgraded Personal guest app is already public. Keep its origin, records, release and public account routes unchanged. This handoff supersedes the earlier piecemeal Windows setup instructions, not the Q00–Q07 release register. No hosted mutation is authorized by this file.

## Current checkpoint — after the owner-attended session
- December 14 owner explicitly confirmed independent recoverability of private remote account, separately held database and ledger passphrases, and generation/record-digest anchor. Custody owner-attested PASS, not independent technical verification. Download hash already PASS. Next actual isolated reconciliation only; no secrets collected.

- December 14 14:53 ET owner screenshot directly confirms PREINSTALL_EMPTY_LEDGER_LOCAL_PASS and two PowerShell SHA-256 comparisons of the owner-selected downloaded baseline.gpg against the pinned ciphertext digest returned True. Downloaded ledger integrity PASS; do not repeat. Independent recovery of remote account, separate passphrases and trust anchor, and actual isolated reconciliation remain unconfirmed. No screenshot, local username/path, or secret retained in GitHub.

- Owner-reported replacement AES256 database archive fresh-home recovery and private remote downloaded-copy hash comparison passed. Preserve both original and successor; do not rerun the seven-table recovery or rewrap.
- Owner-reported local encrypted initial deletion baseline capture passed: generation 1, exact canonical record digest and encrypted file digest recorded in the canonical index. This is the preinstall empty baseline only.
- Remaining owner evidence: confirm the **downloaded encrypted ledger** matches its recorded ciphertext digest; confirm independently recoverable remote account, both separately held passphrases and generation/digest anchor. Do not send passphrases or raw ledger.
- A narrow read-only isolated reconciliation helper is prepared in `review-preinstall-recovery-baseline.py`. It requires the exact downloaded ledger, independent anchor, existing local PG17 recovery database and confirmed encrypted workspace; fresh GPG-home decryption only when performing this outstanding reconciliation. It checks loopback, exact preinstall schema, zero fences/erasures/nonretired credentials, closed gates and matching gate revision. If the previous partial recovery lacks account/credential control relations, HOLD rather than reconstruct or fill them silently. No live connection, restore or alteration. Review the helper before owner execution; no actual reconciliation claimed. The historical anchor does not establish present-day freshness or full provider recovery.
- Remaining: review missing Auth/role/provider dependencies, independent custody and retention/rotation decisions, fresh hosted read-only preflight, exact dormant installation approval and separate restricted trial. The existing public guest app stays unchanged.

## Already completed; do not repeat
- Owner PG17/Gpg4win/BitLocker setup; secure TLS logical capture, encrypted copy and actual isolated seven-training-table restore with matching content and permission digests. Preserve original ciphertext and key. Original fresh-key import failed; do not claim otherwise.
- Durable dormant SQL install/reconnect, exact host/runtime review, symmetric recovery transport and signed current-trial deletion ledger: passed in fictional/disposable environments. Real custody, complete provider recovery and external ledger remain held.
- [Recovery helper syntax/default denial](https://github.com/vtrackstar/bfit/actions/runs/49280944808) passed. Actual Windows prompts and backup execution not verified.
- No reinstall, password reset, PostgreSQL server restart, repeated restore of the seven already qualified tables, or public redeployment is required merely to change the recovery encryption.

## Remaining attended recovery session — do not repeat completed setup
The exact recovery review helper and its capture-validator dependency must be saved together from [12f2a67a](https://github.com/vtrackstar/bfit/tree/12f2a67a8f8c146f44f7fa87d1e84bd05129e0cd/technical/provider-sandbox). The [direct CI job 151849153154](https://github.com/vtrackstar/bfit/actions/runs/49344679726/job/151849153154) passed BFIT_PREINSTALL_LEDGER_VALIDATOR_PASS and BFIT_PREINSTALL_ISOLATED_RECONCILIATION_REVIEW_PASS at 17:12 UTC Dec 14. This was syntax, default-denial and fictional aggregate validation only, not Windows execution or actual recovery. No further synthetic run needed absent a change.

1. Verify the encrypted **ledger**, not the already verified encrypted database archive. Copy the existing encrypted baseline.gpg to the approved private remote storage, download it, and compute SHA-256 with PowerShell Get-FileHash -Algorithm SHA256 on that downloaded file. Expected ciphertext digest: 3362d56113947e89703e375e154a62dd4a20514ff27127adb5b4f66b2fe97163. Do not upload plaintext. Preserve the local and original copies.
2. Confirm independent recovery of the remote account and separate database and ledger passphrases (without the original computer), and recover the ledger generation and record digest from the independently held anchor, not from the downloaded ledger or this handoff. Expected generation 1; expected record SHA-256 c442d5d4d308400fdbadc0be32f88b257379bf4e18d19deb800fa609736823c9. The values here are comparison pins, not independent anchor custody evidence. Do not send any secrets or raw ledger. If the independent anchor was not stored, HOLD and review an attended rebaseline; do not retroactively claim independent capture.
3. With the existing encrypted Windows workspace and known isolated PG17 database/port only, invoke review-preinstall-recovery-baseline.py with --downloaded-ledger (actual downloaded path), --generation (independently recovered generation), --independent-record-sha256 (independently recovered digest), --local-database (existing isolated recovery database), --local-port (existing local port), --encrypted-workspace-confirmed and --isolated-recovery-confirmed. Never use the hosted credentials or database. GPG prompts for the ledger secret; psql prompts for the isolated local password. Report only PREINSTALL_EMPTY_LEDGER_ISOLATED_RECONCILIATION_PASS or HOLD. If prior partial recovery omitted gate, identity, consent, erasure or credential relations, stop on HOLD; do not create empty surrogate tables, bypass RLS, or rerun the successful seven-table restore. Reconcile the exact missing control inventory from the verified archive separately. No live restore.
4. Review the remaining recovery dependency inventory below and approve operating policy. Do not install while any required dependency or independent custody remains held.

### Windows continuation commands (owner-attended, no hosted connection)
Resume from the existing encrypted ledger and verified archive; do not rerun capture/rewrap or install software. Owner reports the earlier session may have stopped before the final checks. No new PASS assumed. Use the existing encrypted Windows workspace. Select the actual downloaded private-drive ledger (not the local original). In PowerShell:

```powershell
$ledger = (Read-Host 'Full path of downloaded encrypted baseline.gpg').Trim('"')
(Get-FileHash -LiteralPath $ledger -Algorithm SHA256).Hash -eq '3362d56113947e89703e375e154a62dd4a20514ff27127adb5b4f66b2fe97163'
```

Expect True; on False or error, stop and inspect the path/copy without replacing the original. Report True/False only. Confirm independent recovery of the remote account and both separately held secrets and trust anchor; never paste them into chat. If anchor custody is absent, HOLD for attended rebaseline.

Once the hash and custody checks pass, save the actual Python source of [review-preinstall-recovery-baseline.py](https://github.com/vtrackstar/bfit/blob/12f2a67a8f8c146f44f7fa87d1e84bd05129e0cd/technical/provider-sandbox/review-preinstall-recovery-baseline.py) and [capture-preinstall-deletion-baseline.py](https://github.com/vtrackstar/bfit/blob/12f2a67a8f8c146f44f7fa87d1e84bd05129e0cd/technical/provider-sandbox/capture-preinstall-deletion-baseline.py) together in Downloads, not HTML. Review the exact source. In PowerShell, only after confirming that the existing isolated cluster and its database name/port are known, encrypted workspace is protected, and the generation/digest were independently recovered:

```powershell
$generation = Read-Host 'Independently recovered ledger generation'
$anchor = Read-Host 'Independently recovered record SHA256 (not ciphertext digest)'
$db = Read-Host 'Existing ISOLATED local recovery database name'
$port = Read-Host 'Existing ISOLATED local PostgreSQL port'
python -B "$env:USERPROFILE\Downloads\review-preinstall-recovery-baseline.py" --downloaded-ledger "$ledger" --generation "$generation" --independent-record-sha256 "$anchor" --local-database "$db" --local-port "$port" --encrypted-workspace-confirmed --isolated-recovery-confirmed
```

If any value is unknown, do not guess (especially not the database or port); recover it from the previous local setup first. If Python is unavailable under that command, inspect the existing installation rather than reinstall. Enter only the ledger secret at the GPG prompt and isolated LOCAL password at the psql prompt. Report sanitized PASS/HOLD only. On missing relations or any mismatch, stop; review exact archived control relations, not synthetic substitutes. No password reset, server restart, new live capture, schema changes, or public deploy in these commands. Capture-validator dependency is imported only; do not invoke its main capture routine.

### Recovery dependency review — existing evidence and remaining proof
| Dependency | Existing evidence | Remaining proof / decision |
| --- | --- | --- |
| Seven training tables and original identity | Owner-attested nine records, exact content digests, nine training foreign keys and 34 other validated constraints, seven forced-RLS tables and 44 policies, matching grant digests | Preserve prior evidence; no duplicate restore. Confirm any additional control relation inventory separately. |
| Gate, consent, erasure and credential state | Earlier hosted read-only aggregates zero open gates, enabled consent, deletion fences, erasures, nonretired credentials; exact empty ledger local capture | Downloaded ledger hash, independent anchor and isolated aggregate reconciliation, then fresh hosted read-only gate/schema/revision check before installation. Historical zero counts alone cannot admit a restore. |
| Roles and grants | Isolated local roles NOLOGIN; prior 91 schema/table and 69 column grants verified; prior hosted 6/6 restricted-role attributes and four function fingerprints match | Compare missing account/control role attributes, memberships, owners, function definitions, RLS and effective grants to authoritative evidence before admission. Preserve NOLOGIN in recovery, never recreate live credentials. |
| Supabase Auth | Original identity mapping recovered, no hosted credentials or sessions reactivated | Managed Auth identity continuity, token/session revocation and credential retirement must be reviewed independently; no claim of full Auth recovery, no revival of pre-erasure credentials, no raw Auth records or tokens in evidence. Use only newly authorized disposable identity for hosted trial. |
| Managed provider dependencies | Vault unavailable locally; prior metadata zero Vault secrets, storage objects and direct BFit function Vault references | Recheck relevant provider settings, runtime secret availability by presence only, Auth configuration and actual dependencies; document exclusions and restore procedure. A partial logical archive is not a full provider snapshot. |
| Backup operations | Encrypted archive and ledger local roundtrip owner-reported; archive downloaded copy hash owner-reported | Separate custody as above; owner approve retention/rotation, daily backup target (at most 24 hours of lost writes, not guaranteed), incident/erasure holds and existing storage capacity. No automatic deletion, new service or additional spend. |

Report only sanitized PASS/HOLD and nonsecret references. Recovery admission stays HOLD until actual required evidence is verified. Do not replace this with more simulated tests.

## Agent's hosted sequence after recovery admission
- Recheck exact current baseline, provider capacity and operator grants, protected deployment 6b1f55fc6af382eab15433dc and authenticated served bytes; all writers stay disabled.
- Bind the [review artifact 16739784672](https://github.com/vtrackstar/bfit/actions/runs/49268293289/artifacts/16739784672) (expires Dec 21 10:45:39 UTC) and tested SQL body bf1325391447a51f227ae9af807d430e49a03effd9f42ff9d580dc3edc20e2b5. Obtain explicit dormant installation approval and reviewed commit-capable migration. No use of rollback-only SQL as migration or stale approvals.
- Deploy only the admitted, disabled restricted runtime, verify actual readback and all gates off, and obtain a separate exact scope approval for a single newly created disposable identity (maximum 24 hours). Keep existing paused identity and all public roles untouched. Follow H01–H06, actual synchronization/receipt/export/revocation/cleanup, no unknown-mutation retries.
- Q05 physical-device verification only in the authorized private context; then Q06/Q07 release/rollback evidence and separate exact public account approval. Do not change the currently live Personal guest app before those gates pass.

Do not repeat completed synthetic qualifications absent changed code or evidence. Independent owner custody, provider access and actual device use are not substitutable by more simulated tests.
