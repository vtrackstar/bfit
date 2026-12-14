# Athlete-first implementation evidence checklist
Use for each affected BFit app or interactive workout-guide PR; link the exact design standard, source/candidate commits, existing applicable passing evidence, before/after screenshots and unresolved items. This is a review gate for affected UX, not a newly imposed account/sync release gate. Do not mark a box checked on the basis of mockups, source alone, or test success unrelated to the box. Use N/A only with a reason. Retain current safety and authorization gates.

## UX and visual evidence
- [ ] Fresh and returning ready user: visually dominant Start/Continue on representative phone viewport; distinguish preview, setup and active workout.
- [ ] Start enters focused current-effort screen, not just a scroll to a long guide; relevant actual fields, timer, progress, optional overview/instructions and visible or directly reachable safety action.
- [ ] Required readiness/warm-up/recovery/hold remains prominent and effective; no redesign bypass.
- [ ] Same exercise type has consistent interaction across Personal, Client, Athlete, and applicable website workouts; different measurement types retain correct fields. Coach/Team retains operational efficiency and actual authority.
- [ ] Actual rendered before/after captures at 320, 390, 768 and 1280px, relevant themes and large text; inspect visual hierarchy, wrapping, touch targets, keyboard focus, safe areas, labels/contrast and no overlapping bars. Distinguish automated measurements from human observations.
- [ ] More → Learn & resources links to existing website; clear external destination, return and preserved session. Offline educational content remains accessible where supported. No duplicate long-form content or gratuitous navigation.
- [ ] Capture actual first-time human/physical-device review where required; explicitly disclose any not done.

## Functional and data integrity
- [ ] Original programming, safety, adaptive rules and typed measurement semantics preserved; no false actuals or incompatible transformations.
- [ ] Old record fixtures load; start/record/finish/resume, interrupted/partial, reload/back, errors, export and history remain correct, including timer state and actual save status.
- [ ] Existing writer/authority, local identity, scope, roles and offline/download/print compatibility; no second tracker or role grant.
- [ ] Coordinate latest parallel workstreams and exact generated package; only rerun relevant changed contracts. No live release without separately applicable approval.

## Book-specific evidence (when applicable)
- [ ] Canonical source inventory, source hash/edition, text parity and substantive asset/reference/safety preservation; separate static book and interactive download.
- [ ] PDF title/cover, clickable contents, bookmarks, readable text, page numbers, diagrams/tables when present, links and print layout; page-by-page actual rendered inspection. Test PDF text extraction, reading order and tagging as applicable.
- [ ] Download link/file size/version truthful, offline open and mobile/tablet/print inspection; no false runnable/book-as-backup claim.
- [ ] No duplicate manuscript, unapproved paid material, new service cost or silent library download.

## Current pilot evidence
- Mobility generator and read-only workflow: commits 2cb5781a and e245e116, run https://github.com/vtrackstar/bfit/actions/runs/49329188060. Status initially in progress; must inspect exact job and artifacts before marking any book-specific item PASS.
- Standalone guide pilot: latest observed audit branch Weekend Warrior blob 2a9539784a9b999a2c8ddba8c36e4995806d467e differs from this branch and main ef4ef2c1f3e82dcfb6ac5cea215bebd222ac1824. Reuse its staged compact-entry work, not a blind overwrite; inspect latest exact qualification before focused execution translation. Glutes likewise needs latest candidate reconciliation.
- App shell, More links, active-workout changes, human/device and cross-surface verification not completed by this design branch. Track in #147 / #148. Do not equate checklist existence with a passed requirement.
