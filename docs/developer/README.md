# BFit developer handoff packet

**Post-deployment entrypoint:** Combined Personal app is now deployed; consult the [canonical current state](../BFIT-CURRENT-STATE.md) and [post-deployment audit](../archive/2026-12-21-POST-DEPLOYMENT-AUDIT.md). Older active-candidate status references are historical. Use [unified Progress handoff](UNIFIED-PERSONAL-PROGRESS-HANDOFF.md) for the shared source/package and recovery method.

**Archive and retirement:** [repository archive index and post-deployment audit](../archive/README.md) — historical PR references, retirement rules, dependency checks and recovery boundaries.

**December 21 handoff review:** The latest [current-state entry](../BFIT-CURRENT-STATE.md) supersedes historical candidate references in this packet. Start with [continuity and contractor acceptance](HANDOFF-AND-MAINTENANCE.md) for the first-day checklist. Use [importer handoff](../../technical/workout-import/IMPORTER-DEPLOYMENT-HANDOFF.md) and [Exercise Library handoff](../../exercise-library/README.md) for the active workstreams; [graphic designer brief](../BFIT-GRAPHIC-DESIGNER-BRIEF.md) for brand-only work. This is a repository/provider-evidence reconciliation, not a completed fresh-clone or real-device contractor rehearsal.

Audience: a first-time contractor, software engineer, web designer, data engineer, maintainer or owner. Goal: BFit remains maintainable without its original author, ChatGPT or access to private conversations.

Reviewed 2026-12-16. This packet is the detailed how-to set; the [technical onboarding and specialty change map](TECHNICAL-ONBOARDING-MAP.md) is the cross-discipline starting point and current source-navigation guide. The [canonical current-state index](../BFIT-CURRENT-STATE.md) controls live status, active PRs and exact release evidence. The review updated navigation only; it does not certify a full local build, fresh-clone contractor rehearsal, provider access or deployment authority.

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

## Historical companion work and branch reconciliation
The following PR references were noted in the original Dec 12 packet and are not a claim that their branches remain active or unmerged. Recheck actual GitHub state and the canonical current-state index before reuse. [PR #128](https://github.com/vtrackstar/bfit/pull/128) contains the owner code and maintenance handbook, project continuity restart procedure, app/ecosystem reconciliation, long-term evolvability, identity preservation and review protocols. Use its actual head, not older dated status. [BFIT_HISTORY.md](../../BFIT_HISTORY.md) preserves the historical narrative from [PR #133](https://github.com/vtrackstar/bfit/pull/133); historical estimates and proposals are not current commercial or release evidence. [Source recoverability and continuity standard](../BFIT-SOURCE-RECOVERABILITY.md) consolidates the durable procedure from [PR #142](https://github.com/vtrackstar/bfit/pull/142); historical evidence remains at its pinned source. [PR #139](https://github.com/vtrackstar/bfit/pull/139) nutrition and [PR #112](https://github.com/vtrackstar/bfit/pull/112) app foundation are workstream evidence, not necessarily current integration source. Check whether merged, replaced or still open. The existing canonical current state is the only living status index; these documents are methods and evidence.

## Authority rules
Latest explicit owner decision governs scope, safety, business commitments and release approval; resolve conflicts rather than guessing. Exact current source is implementation evidence, actual deployed readback is deployment evidence, and current provider/authorized private records are operational evidence. A draft, fixture, historical report, successful build, test, merged commit and live verified service are different things. Never promote one into another. Current public product claims are from the reviewed release manifest and observed host, not older design notes. Use the current state index to locate the real candidate. Contractors are not authorized to change training prescriptions, commercial policies, privacy terms, or live provider state simply because they can edit code.

## Documentation verification boundary
File reads and historical workflow instructions inform this packet; the full clone, production credentials, private originals, actual device and clean-room contractor exercise are not available in this documentation session. Use the source-discovery commands and verification checklist before doing live work. Branch-specific paths are explicitly marked. Avoid interpreting a missing path as proof a feature is absent: generated packages and external private sources may not live on main.
