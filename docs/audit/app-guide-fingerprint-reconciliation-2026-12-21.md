# App-guide source fingerprint reconciliation · 2026-12-21

## Result

The site audit's app-guide guard was failing on the Exercise Library PR because the app-guide source fingerprint includes the tracked `exercise-library/` tree. The base-branch site-smoke audit at commit `947f10a9dd113a70e9cbb338e12ce066a929f0df` passed; the PR merge candidate failed after its Exercise Library changes.

The PR changed only these files within the fingerprint's declared source paths:

- `exercise-library/app.js`
- `exercise-library/catalog.json`
- `exercise-library/index.html`

No `app/`, `guides/`, `milestones/`, `shared/`, `assets/`, or listed `technical/` source files were changed by this PR. The remaining PR changes are tests, workflow wiring, audit documents, and Services-page social metadata.

## Review performed

- Reviewed the 22 staged variation entries BFIT-00245 through BFIT-00266 and their revised instructions/conditions.
- Reviewed the 21 movement-specific safety-copy replacements in existing entries.
- Reviewed the Exercise Library UI behavior for withheld swimming, Beginner/Intermediate filtering, search, equipment filtering, unavailable deep links and offline catalog fallback.
- The app-guide's existing description of Learn as a place to read guides and look up exercises remains accurate. This PR does not add, remove, or change an app capability, account mode, installation mode, data-saving behavior, or app destination.
- The catalog's controlled-beta boundary remains unchanged: the 22 staged entries are not represented as formally approved; swimming remains withheld; equipment-dependent entries retain exact-model demonstration conditions.

## Fingerprint update

- Previous recorded fingerprint: `386acc167f2832e89a5de7c237ef5e77669d2e2e566f01ae6403c6d8b1efa1e4`
- Exact fingerprint emitted by the failing CI run for its checked-out PR merge candidate: `c91bba47a4375bc14118f9912a2b1f019144cda85d4702a866295c207d5203fe`
- Updated only `release.sourceFingerprint` in `config/bfit-app-guide.json` to the exact computed value. The fingerprint algorithm and guarded source paths were not weakened.
- Existing reviewed candidate, owner approval, hosted deployment evidence, browser verification, privacy wording, support wording, and release URL were not changed.

## Limits

This is an editorial/source reconciliation for the app-guide guard, not a new app deployment, new owner approval, physical-device test, exercise safety certification, or public Exercise Library release. The PR still requires a genuinely isolated beta review path and a separate deployment decision.
