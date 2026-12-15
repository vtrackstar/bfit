# BFit developer handoff packet

Audience: a first-time contractor, software engineer, web designer, data engineer, maintainer or owner. Goal: BFit remains maintainable without its original author, ChatGPT or access to private conversations.

Prepared 2026-12-12 against main 0f777feeaf80bdcbab3059cbbf0429a024c63d86 and relevant development refs; this is a documentation candidate, not proof of a complete local build or provider access. Recheck current state first. No runtime, payment, database or deployment changes are authorized here.

## Choose the work you need to do

| Assignment | Start with |
| --- | --- |
| Understand architecture, locate files, set up local tools | [Architecture and source map](ARCHITECTURE.md) |
| Edit Hub, content, shared design, exercise library, storefront | [Website and commercial recipes](WEBSITE-AND-COMMERCE.md) |
| Modify app, workout tracking, nutrition, accounts, offline behavior or integrations | [App and data recipes](APP-AND-DATA.md) |
| Test, review, release, roll back, diagnose | [Quality, releases and troubleshooting](RELEASE-AND-QA.md) |
| Gain access, secure information, recover sources, offboard | [Security and recovery](SECURITY-AND-RECOVERY.md) |
| Resume work or hand over unfinished work | [Canonical current state](https://github.com/vtrackstar/bfit/blob/main/docs/BFIT-CURRENT-STATE.md), [handoff and maintenance](HANDOFF-AND-MAINTENANCE.md) |

## Read before changing behavior
- [ECAS](../BFIT-ECOSYSTEM-CHANGE-ASSURANCE-STANDARD.md): applicable three-pass review, decision and evidence records, exact-revision release gates.
- [Editorial standard](../../BFIT_EDITORIAL_STANDARD.md), [human language](../BFIT-HUMAN-LANGUAGE-STANDARD.md), [design](../../BFIT_DESIGN_STANDARD.md), [navigation](../BFIT-VISUAL-NAVIGATION.md), [journeys](../BFIT-PURPOSE-AND-USER-JOURNEY.md).
- [Programming evidence](../BFIT-PROGRAMMING-EVIDENCE.md), [safety and exercise references](../BFIT-UNIVERSAL-SAFETY-AND-EXERCISE-REFERENCE.md), [cross-guide information](../BFIT-CROSS-GUIDE-INFORMATION.md), [technical scalability](../BFIT-TECHNICAL-AND-SCALABILITY-STANDARD.md). Read actual effective decisions; some standards contain proposals.
- [Owner guide](../../OWNER-README.md), [repository README](../../README.md), [changelog](../../CHANGELOG.md), [reader walkthrough](../../READER_WALKTHROUGH.md).

## Existing companion work (not yet adopted at authoring)
[PR #128](https://github.com/vtrackstar/bfit/pull/128) contains the owner code and maintenance handbook, project continuity restart procedure, app/ecosystem reconciliation, long-term evolvability, identity preservation and review protocols. Use its actual head, not older dated status. [PR #133](https://github.com/vtrackstar/bfit/pull/133) contains the historical narrative. [PR #142](https://github.com/vtrackstar/bfit/pull/142) contains source recovery/continuity standards. [PR #139](https://github.com/vtrackstar/bfit/pull/139) nutrition and [PR #112](https://github.com/vtrackstar/bfit/pull/112) app foundation are workstream evidence, not necessarily current integration source. Check whether merged, replaced or still open. The existing canonical current state is the only living status index; these documents are methods and evidence.

## Authority rules
Latest explicit owner decision governs scope, safety, business commitments and release approval; resolve conflicts rather than guessing. Exact current source is implementation evidence, actual deployed readback is deployment evidence, and current provider/authorized private records are operational evidence. A draft, fixture, historical report, successful build, test, merged commit and live verified service are different things. Never promote one into another. Current public product claims are from the reviewed release manifest and observed host, not older design notes. Use the current state index to locate the real candidate. Contractors are not authorized to change training prescriptions, commercial policies, privacy terms, or live provider state simply because they can edit code.

## Documentation verification boundary
File reads and historical workflow instructions inform this packet; the full clone, production credentials, private originals, actual device and clean-room contractor exercise are not available in this documentation session. Use the source-discovery commands and verification checklist before doing live work. Branch-specific paths are explicitly marked. Avoid interpreting a missing path as proof a feature is absent: generated packages and external private sources may not live on main.
