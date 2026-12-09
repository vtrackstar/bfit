# Combined reconciliation — 2026-12-09
Status: candidate reconciliation, qualification pending. No release authorization.

## Source pins and verified prior evidence
- Existing combined parent b5e8bddaf5defafcaba2b71479461a6a0cfc8c6f; five green push workflows 48337327970, 48337327826, 48337327948, 48337327612, 48337327742.
- Account prior baseline 949b5be4799229ba80fb841d236dd8e3148d7e0d; latest 901ba2ae57059847727a66a3a5b6c38296f2b2f3, five commits ahead, four net changed files. Exact latest push runs 48339312465, 48339312638, 48339312444 successful. Functional head 2e855450c2133b904d496267887869bb201a23a1 runs 48337380163, 48337379978, 48337379965 successful.
- Offline 62d5d7fb23b5a17b2050b30559793e746a538d4a, push run 48336840181 success. All 13 non-workflow mobile delta blobs verified identical to combined parent. Combined workflow adds combined branch to existing trigger.
- Public main observed 39677322b80069790c2686ff4b95e7ea1daff870, owner-approved educational illustrations. Do not overwrite newer public Hub assets; reconcile current content when building final sealed package.

## Decision and method
Copy exact four qualified account blobs into existing combined parent. Modified paths matched the previous account baseline; added paths absent from combined. No overlapping mobile paths. Preserve source branches, original combined workflows and job steps. Add only a shared qualification marker path filter to the two path-filtered workflows, so each intentional combined checkpoint can run all five at one SHA without gratuitous workflow reruns. No ancestry merge or force push. Exact blobs:
- technical/app-integration/ACCOUNT-COMBINED-INTEGRATION-HANDOFF-2026-12-09.md f4f295989ca53e1fc5932e74bc76695a3186c5dc
- technical/app-integration/native-account-consent-view.fixture.mjs 5bdae3be2b05fb858be70fee46f3319add256910
- technical/backend/run_actual_native_increment_roundtrip.py ad9ed3ebc46cda3c76db0dde6697a9750f543069
- technical/native-reliability/check-connected-release2-native-browser.mjs 6496d90036b0b1cf6ef54dfa8d8951678eb6c450

## Remaining gates (not passed by this commit)
1. Exact-head five workflow qualification and verify seal. Existing independent tests are not integrated runtime evidence.
2. Single actual browser journey using installed candidate, native authority, separate education cache and explicit private review; offline edits/reload/reconnect, acknowledgement loss and identity conflict, holds, drafts/timer/main preference preservation; inspect cache, requests and credentials. Expand across Chromium/Firefox/WebKit.
3. All-nine HTTP/service bridge with actual provider sandbox lifecycle (create, sign in, recovery, revocation, account switch, export/delete), RLS/authorization, durable transactional idempotency, retention and backup restore; no fixture exposure or paid activation.
4. Integrated programming/safety, beginner navigation, language, accessibility, visual/desktop, performance, all-family long history, schema upgrade/rollback, update and install reliability; preserve latest approved Hub content, storefront links and paid-feature gates.
5. Real HTTPS and physical iPhone/Android, human accessibility, device storage/energy and failure recovery; owner release approval only after evidence. No production change, provider operation, new infrastructure expense or public diagnostic fixture.

Maintenance: add a dated entry in this directory for each intentional combined qualification batch; report exact SHA, run/job links, failed checks and their disposition; never infer integrated or physical success from a passing isolated suite.
