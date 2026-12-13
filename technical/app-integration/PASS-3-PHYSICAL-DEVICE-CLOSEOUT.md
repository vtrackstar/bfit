# Pass 3 physical-device closeout protocol
Browser qualification 252/252, coexistence66/66, cancellation18/18, retention23/23, isolated retirement36/36. Draft PR112 exact green candidate fa1f16327f09442633daaa645ceefe1af47c0f62. Sealed 109 files 2,904,554 bytes, gzip estimate822854, offline72 files1,578,602 bytes, two cohorts3,157,239 bytes, no size warning. These are logical CI values, not device power/disk.
Physical testing unavailable in current chat. Do not require owner to buy devices. Use existing real iOS Safari and Android Chrome when accessible, exact authorized HTTPS candidate with synthetic records only. Record model, OS, browser, battery/charging, thermal state, brightness, network, free storage, timestamp, build digest. Compare identical scripts with baseline and candidate: cold first open; first training download; 20-minute native workout including timer, pause, confirmed save; 5-minute idle and background; reconnect/reopen; verified update and rollback; reading download/removal. Repeat at least three times if feasible; record failures and ranges. Browser DevTools/remote debugging or platform instruments for memory, main-thread activity, transfer and logical storage estimates; device battery/energy measurements only when supported, note resolution and observer overhead. Do not infer energy from logical bytes or short noisy percentage changes. Track long realistic synthetic histories separately from receipt-only tests. No use of real customer data. No deletion of active/previous/unknown cache. Physical availability, precise production authority/restore, safe full-cohort retirement and approved deployment remain gates; no waiver or publication implied.

## Final connected candidate — attended device evidence capture

Use the canonical Q05/D01–D10 requirements in [the existing UX integration handoff](../ux-launch-audit/UX-INTEGRATION-HANDOFF.md) and [current state](../../docs/BFIT-CURRENT-STATE.md), not the historical Pass 3 artifact above. This sheet is a recording aid, not a new gate or a device test. Q05 remains HOLD until the exact candidate is identified, Q04 is satisfied and actual device access is approved. Existing public guest release checks may be recorded separately as baselines; never count them as connected-candidate passes.

### Bind the observation before opening the candidate

| Field | Record at execution |
|---|---|
| Candidate commit (40 hex), artifact SHA-256, configuration SHA-256 | Pending exact candidate |
| Inventory, worker/cohort digest, runtime/schema version | Pending exact candidate |
| Authorized HTTPS origin and scope; baseline/rollback artifact | Pending authorization |
| Device platform, model, OS/browser version, regular browser or installed icon | Pending actual device |
| Timestamp with time zone, observer, network state | Pending actual observation |
| Free storage, charging/thermal condition, brightness, measurement method | Pending; record unavailable where not observable |

Record each case on each available platform independently. Copy the exact expected behavior from D01–D10 rather than substituting a simplified pass criterion. Use only isolated fictional records; do not clear an existing owner's data or perform hosted mutation outside its separate authorization. A desktop emulation or WebKit automation result is not a physical-device result.

| Existing case | iPhone Safari / Home Screen | Android Chrome / installed | Evidence and observed vs expected |
|---|---|---|---|
| D01 — navigation and fresh start | HOLD | HOLD | Not run |
| D02 — save and reopen | HOLD | HOLD | Not run |
| D03 — install and context | HOLD | HOLD | Not run |
| D04 — downloaded training/reading, airplane-mode reopen | HOLD | HOLD | Not run |
| D05 — pause and safety hold | HOLD | HOLD | Not run |
| D06 — reconnect and consent | HOLD | HOLD | Not run |
| D07 — separately authorized sync/recovery | HOLD | HOLD | Not run; authorization prerequisite |
| D08 — export/sign-out/isolation | HOLD | HOLD | Not run |
| D09 — assistive technology, text size and novice journey | HOLD | HOLD | Not run |
| D10 — safe update and compatible rollback | HOLD | HOLD | Not run |

For each observation record a case ID, exact candidate binding, platform and launch context, expected and observed result, PASS/FAIL/HOLD, sanitized evidence reference, and any fix/retest reference. Record a repeat after an affected artifact change; never carry a prior pass forward automatically. Record before/after counts and verified digests rather than personal content. Capture screenshot evidence only if fictional and free of identifiers. A known failure is FAIL, not HOLD; unperformed or inaccessible is HOLD. Retain the original guest baseline and any unknown pending save; no blind retries, cache clearing, destructive downgrade, or forced sign-out of a personal account.

### Resource observations (existing physical protocol)

| Observation | Baseline | Candidate | Method / limits |
|---|---|---|---|
| Cold open and selected download transfer | Not run | Not run | Exact network bytes where measured |
| Workout session and idle/background activity | Not run | Not run | Existing 20-minute/5-minute scripts; instrument overhead noted |
| Logical storage/cache estimate and free space | Not run | Not run | Distinguish origin estimates from OS disk usage |
| Reconnect, update, rollback, reading removal | Not run | Not run | Verify retained current/previous cohort and records |
| Battery/energy | Not run | Not run | Only supported device measurements; no inference from byte counts |

Record repeats and ranges using the existing protocol. If a platform or instrument is unavailable, record that limitation instead of manufacturing a result. Return only sanitized case evidence to the canonical Q05 register; the final gate engine and separate owner approval remain unchanged. No hardware purchase, paid service, deployment or account activation is required by this template.
