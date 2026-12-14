# BFit role-aware app home — owner vision, 2026-12-13

Owner clarification: a single app Home Screen should allow entry as a client, athlete, coach or team, with each seeing the appropriate experience. The existing focused workout presentation is not sufficient on its own. This is a product architecture requirement, not permission to deploy unfinished role features.

## Proposed information architecture for review
- Personal / self-directed guest: Today, training, nutrition, progress; keep local-first access and optional account. Do not require a coach or account for guest training.
- Client: approved personalized program, assigned sessions, check-ins and communication.
- Athlete: assigned session, readiness, current exercise/effort/actuals, performance and own history.
- Coach: authorized clients/athletes, programming, assignment, review, communication and monitoring.
- Team: authorized team workspace, roster, attendance, group sessions, temporary substitutions and appropriate aggregate/individual access; team is a workspace, not a separate identity or unrestricted permission.
- One identity can have multiple authorized roles/workspaces. A role picker chooses among valid contexts, never grants access. Remember last authorized context, provide switcher, handle revocation/offline isolation and explicit consent.
- Client, athlete and personal active training converge on a shared accessible session execution interface: Start/Continue from Today, one exercise or prescribed timed effort at a time, optional overview, actual vs prescribed, safety, truthful saved/pending status, finish and history. No duplicate storage, timer or writer; preserve program-specific instructions/guardrails.
- Match existing design language and avoid showing inaccessible modes as if enabled. Future workspace entry can remain unavailable until the actual integration is qualified.

## Existing authority and release boundary
The protected Netlify candidate includes native focused presentation, not the complete role-aware home or Coach/Team runtime. Current owner feedback: focused start hard to find and logging still resembles a spreadsheet. Existing research on research/coach-import-preview-2026-12-12 documents I01 narrow compatibility passed, I02 binding incomplete, I03–I07 held, in technical/coach-mode-research/COACH-CONNECTED-INTEGRATION.md. Preserve server-derived actor/tenant/workspace membership and resource grants, separate membership from billing, enforce RLS and revocation. Do not use prototype identities, demo writers or client-selected roles as authorization. Use stable existing consumer session/attempt/receipt authority and preserve local and synced records.

## Implementation sequence (proposal)
1. Complete current account/backup/sync release gates; do not interpret this clarification as blanket launch expansion or permission to activate unqualified modes.
2. Reconcile homepage audit and qualified native interface into a distinct Today-to-active-workout route; preserve original form validation and tested recording logic. Test actual discoverability with novice and advanced tasks on devices.
3. Complete I02–I05 typed assignment, ledger, server authorization and offline multi-phone reconciliation before exposing real role-specific connected features.
4. Implement role/context-aware home and navigation using authorized memberships, shared session screen, appropriate dashboards, physical-device/accessibility/privacy and tenant isolation verification.
5. I06–I07 release qualification and exact approved candidate; no extra spending authorized.

Owner still needs to decide when full role-aware home enters release scope; this note captures the vision without changing the currently deployed candidate.
