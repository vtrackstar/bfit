# Personal local-store adapter candidate

This adapter composes the Personal program/history record contracts with the existing guest authority's `inspectAuthority` and `mutateAuthority` callbacks.

- It does not open IndexedDB or define a new database.
- It reads the current snapshot revision before displaying the Personal library.
- It saves a reviewed program with the caller's expected revision.
- It upserts session attempts by stable attempt ID, allowing per-set persistence without duplicate history rows.
- It rejects stale revisions and invalid program/session references.

The current released snapshot validator does not yet allow `bfit-personal-programs-v1` or `bfit-personal-session-history-v1`. Therefore this candidate cannot write to the live app until the sealed package transform extends the strict allowlist and shell projection, and the resulting browser/offline journey passes qualification.
