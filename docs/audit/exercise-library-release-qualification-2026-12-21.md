# Exercise Library release qualification · 2026-12-21

## Candidate and completed evidence

Reviewed library source candidate: `a0ada32b0cda00fb641b8962c0fa2c0607d3492d`, PR #243, base `947f10a9dd113a70e9cbb338e12ce066a929f0df`.

- 264 stable catalog records, 263 normal browse results and one withheld direct-link reference (BFIT-00265).
- All 264 records have expanded metadata fields; intentionally empty muscle lists are retained for activity/region-dependent entries and the withheld reference.
- The 131 original generic safety paragraphs were replaced. This is editorial work, not physical or clinical certification.
- Catalog JSON and embedded fallback match. The feed guards reject incomplete metadata, missing existing IDs, removal of a withheld status, and conflicting same-version snapshots.
- Mobility development run [50935741734](https://github.com/vtrackstar/bfit/actions/runs/50935741734): engine, library browser and integrated browser jobs succeeded.
- Site smoke run [50935741944](https://github.com/vtrackstar/bfit/actions/runs/50935741944): purpose journeys and first-5K browser succeeded. Audit stopped at the expected source-fingerprint guard.
- Eight workflows succeeded; education release boundary skipped; site smoke failed at the observed fingerprint guard (later audit steps were not run).

## Source fingerprint reconciliation

The CI audit on the pinned PR candidate computed `736ec0e917a73282e55a99a7b4505433d6d873eb5cc285eb075b3d231e85af9c`. The previous recorded value is `a41834e95180ad5a3591aba6a6efa06d6ae513be12ecce5cf6a25155091ebf89`.

Compared the complete PR file list and existing app-guide configuration with the base. The only changed files included in the fingerprint's guarded source paths are:

- `exercise-library/README.md`
- `exercise-library/app.js`
- `exercise-library/catalog-feed.js`
- `exercise-library/catalog.json`
- `exercise-library/index.html`

The app-guide configuration differs from base only in its source fingerprint. The library continues to support exercise lookup; this change does not alter the hosted app entry, approved app revision, account mode, saving, restoration, privacy, installation or download claims. Update only the expected fingerprint using the exact CI result. Retain the guard algorithm and all previous hosted release evidence unchanged. Re-run the site audit on the new head.

## Remaining release conditions

- Qualify the exact final candidate's full site audit; check the final branch against current main before release.
- Reconcile the Living Master and approved companion spreadsheet by stable ID, preserving provenance, reviewed dates and withholding. No spreadsheet writes have been made in this qualification.
- Confirm the app's actual packaging/source branch and library entry route, including the offline catalog where bundled. Passing the Hub browser suite does not prove a new Worker app artifact contains this candidate.
- Preserve machine-specific in-person prerequisites, withheld swimming, guest-only access and local record safeguards. No new demo or physical-device claims.
- Keep production unchanged until the appropriate app and Hub release qualification and owner deployment authorization are in place. Do not use this document as a new owner approval or hosted deployment record.

Human handoff: use this PR and the exact commits and workflow links above; do not rebuild the library or renumber IDs. Continue with the specific remaining conditions.
