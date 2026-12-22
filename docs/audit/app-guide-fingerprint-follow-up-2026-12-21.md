# App-guide fingerprint follow-up · 2026-12-21

The second Exercise Library copy pass changed the catalog JSON and its embedded offline snapshot. The site audit therefore correctly computed a new app-guide source fingerprint and rejected the previously recorded value.

- Previous recorded value: `c91bba47a4375bc14118f9912a2b1f019144cda85d4702a866295c207d5203fe`
- New exact value emitted by CI: `e2ad9833063c170747d71b24cf41d19e2fe7b8b3067ef84e969b4089a0bcf15f`
- The catalog copy changes were reviewed and documented in `docs/audit/exercise-library-second-pass-2026-12-21.md`.
- No app capability, installation, account, data-saving or destination claim changed.
- The fingerprint algorithm and source paths remain unchanged. Only the expected fingerprint value was refreshed.
- The updated value is in `config/bfit-app-guide.json`; the next exact-head site audit must pass before this reconciliation is considered validated.

This does not approve or publish the Exercise Library, and it does not replace beta review.
