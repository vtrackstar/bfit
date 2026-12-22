# BFit — start here (owners, contractors and maintainers)

**Repository archives:** use the [archive index and post-release audit](docs/archive/README.md) to locate retired work. Do not resume archived branches as active source; preserve current release and recovery dependencies.

**For a human taking over:** open the latest [current-state entry](docs/BFIT-CURRENT-STATE.md) before any dated report, then use the [handoff and maintenance procedure](docs/developer/HANDOFF-AND-MAINTENANCE.md) for access, local setup, a safe first assignment, evidence and offboarding. Do not need ChatGPT or a private chat transcript. If a referenced PR has merged or its head changed, reconcile against the current record and exact GitHub/provider evidence. Never use old handoff branch commands as current release instructions.

This is the permanent entry point for changing any part of BFit. It is not a release approval. Read the current state before editing anything.

1. **[Living continuity / current state](https://github.com/vtrackstar/bfit/blob/main/docs/BFIT-CURRENT-STATE.md)** — the single canonical resume index for actual current work, evidence, blockers and next steps. Do not copy it into another handbook.
2. **[Technical onboarding and specialty change map](docs/developer/TECHNICAL-ONBOARDING-MAP.md)** — ecosystem overview, live-vs-candidate boundaries, and where each technical specialty should work.
3. **[Developer handoff packet](docs/developer/README.md)** — architecture, source ownership, setup, common change recipes, testing, deployment, security and recovery.
4. **[Owner guide](OWNER-README.md)** — business and coaching orientation; dated statements must be reconciled against current state and provider evidence.
5. **[ECAS](docs/BFIT-ECOSYSTEM-CHANGE-ASSURANCE-STANDARD.md)** — mandatory ecosystem change assurance, including evidence, safety, language and release controls.
6. **[Graphic designer brief](docs/BFIT-GRAPHIC-DESIGNER-BRIEF.md)** — current brand context, visual foundation, requested identity deliverables and scope boundaries.
7. **[Release history](CHANGELOG.md)** — what changed, not proof of current deployment.

First assignment: obtain the owner's scope, identify the authoritative source and active workstream, establish an exact base SHA, identify applicable standards, and agree on acceptance tests. Do not start a competing implementation, change a shared interface without impact review, or publish without authorization. The public repository must never contain private business/customer records, passwords, keys, tokens, actual health data or private paid program source. See the [access and recovery guide](docs/developer/SECURITY-AND-RECOVERY.md).

For a handoff, give the next maintainer a link to this file and the relevant PR, not a stale attachment or a chat transcript. Update the canonical current state on material changes. No new paid infrastructure or automated release authority is implied.
