# Mobile offline qualification checkpoint — 2026-12-09

## Verified evidence (not release admission)
- Run 48269690432, job 148184043445: sealed candidate, 86 cohort files, 2,052,126 logical bytes; full candidate including inventory 2,099,322 bytes. Earlier candidate seal 0483f6b3a79efcacaf9624bece19d3f255326d857b8cc10c4ab01ad2cc61e09c; subsequent manager changes produce a different seal.
- Run 48319157235, job 148356619856: 66/66 native offline journey checks, including missing static seed fail-closed and intact authority.
- Run 48320266583, job 148360554012: 78/78, including real repair action, corrupt replacement rejected, exactly one missing resource requested, and record preservation.
- Run 48320345341, job 148360838276: 96/96 on Chromium, Firefox, WebKit. Includes four viewport widths (320, 390, 768, 1280), minimum 44px control height, no horizontal overflow in manager and keyboard-expandable installation instructions.
- Asset validator 28, PWA contract 23, pure sync reconciliation 23, pure receipt transitions 12; these are separate scopes, not production sync approval.
- Latest retention policy job 148363997921 passed; policy is read-only diagnostic and does not authorize deletion.

## Owner operations and decisions
- MOB-005: Explicit repair of the active cohort only; verify each replacement before storing and verify entire cohort before readiness. Never clear IndexedDB, localStorage, other caches or active training records.
- MOB-006: Normal worker activation; do not force activation over an open workout. Finish/save, close all BFit windows, reopen. Successor and cancellation qualification remains open.
- MOB-007: Keep current and rollback assets; no automatic deletion until an independently reviewed lifecycle ledger and exclusive coordination exist. Existing pure retention policy is not a mobile deletion adapter.
- MOB-008: Installation guidance remains collapsible, distinguish home-screen icon from verified download. Browser and standalone contexts may have different storage. Physical iOS and Android checks required.
- Reproduce in the isolated branch using .github/workflows/mobile-offline-isolated.yml; inspect each job, not just the aggregate workflow badge. Do not deploy generated diagnostic artifacts.
- Never merge inherited account ancestry into public main indiscriminately. Reconcile explicit paths with the latest account and public release revisions before reviewed integration. No production records, credentials, network uploads or paid hosting changes authorized here.

## Open gates
- Reading cache coexistence: Chromium synthetic nested reading fixture passed; Firefox registration/controller failure and earlier WebKit unrelated cache loss after failed install remain unresolved. Synthetic reading claim is test-only. Real reading packs must be exercised with the actual host-bound architecture; previous diagnostic successes do not authorize the combined candidate.
- Lifecycle suite: first cancellation assertion failed before delayed request/control readiness was established. Revised timing is committed, not yet verified. Test update label, automatic update behavior, existing network-only worker migration, interruption and exact native history across successor remain gates.
- Guest/offline account compatibility: current contract-level tests are not authenticated integration. Preserve one authoritative journal, explicit consent and fail-closed reconciliation.
- Resource efficiency: raw bytes are not device storage or transfer. Measure network requests, actual storage, CPU/memory, latency, long-term journal and physical battery; no claimed device energy savings.
- Accessibility: automated manager layout is not a full visual, contrast, screen-reader, zoom, language or beginner journey audit.
- Physical installation, actual HTTPS candidate, release provenance, rollback and cross-device/account integration remain unqualified.
- No additional expenses introduced; public beta untouched by this branch.

## Release decision
Not admitted. All unresolved blockers stay visible until independently verified. Use immutable run/job evidence and record exact candidate seal when advancing.
