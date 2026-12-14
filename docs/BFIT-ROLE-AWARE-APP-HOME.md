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

## Owner-approved surface separation — December 13
Personal mode contains all free BFit guides. Preserve the original educational view on the website/Training Hub; the app-specific presentation is task-first training rather than an embedded guide or sheet. The same program, prescription, progression, timer, safety and recording authority must power both; use surface-specific presentation adapters, not duplicated training engines. An explicit app route/context selects the app view (including browser use of the app); do not rely on user-agent or installed-PWA detection to decide access. Website can offer a clear optional Open in BFit handoff to the corresponding program; do not silently start a workout or copy personal records between storage origins. Within the app, Learn more opens the optional educational material, including appropriate saved/offline content when available. Keep reference-only guides available in the Personal library without inventing a workout or completion record.

### Personal mode program adaptation
- Strength skill milestones: Your First Push-Up, Pull-Up, Pistol Squat — current progression/set, prescribed vs actual, rest, required safety and finish through native authority.
- Your First 5K and Your First Conditioning Workout — current timed phase, walk/run/activity instructions, pause/stop and native outcome; no fake reps or second timer.
- Build Your Glutes — one exercise/set view, relevant prescribed and actual values, optional day overview, existing finish/validation.
- Build Your Mobility — one movement at a time, side/hold/rep guidance and symptom-aware practice recording.
- Weekend Warrior — today's selected session, movement/circuit/timer/rest appropriate to native plan.
- Keep Moving / 50+ — readable movement guidance, explicit standing/support/safety requirements and native recording only where supported; read-only preview is not completion.
- Inventory remaining free guides and resources (including Gamer Fit, general educational material and mobility reference) before promotion; route actual trainable sessions to adapters, reference-only content to library. Do not claim the nine tested families exhaust the free catalog.

### Acceptance
App Home → Personal → Today or Programs → select/start → distinct active session view → native confirmed save → Progress. Returning user sees a clear Continue workout, not setup repeated every visit. Preserve independent same-day sessions, original history and program settings, guest access, offline behavior, required safety, accessible focus and truthful save state. Shared workout shell also serves future authorized client/athlete assignments through reviewed typed contracts. The website's existing guide routes, deep links, educational depth and accessibility remain functional. Test all free catalog routes and actual device paths; do not infer completion from earlier focused-view tests. Implementation remains separate from current protected launch until owner decides promotion scope and relevant tests pass; no new spend or provider changes.

### Educational deep-link standard — owner clarification
Use the existing public Training Hub as the canonical source of extended educational content. In the app, contextual Learn more links should target the relevant guide or stable section anchor, rather than duplicate articles or send users to the website homepage. Keep prescribed exercise instructions, essential safety cues, symptom decisions, timers and all recording controls inside the app and available offline as appropriate. Clearly identify external links and preserve active session, timer authority, draft and return context when opening an educational resource; never require an external page to finish a workout. When offline, offer an already saved educational copy if available or explain that extended reading needs a connection. Website-to-app links may offer a corresponding program preview or explicit Start/Continue action, but must not silently enroll, create a workout, grant a role or transfer private records. Verify link integrity, mobile return behavior and accessibility during the separate interface implementation. No duplicate guide maintenance or new deployment authorized by this clarification.
