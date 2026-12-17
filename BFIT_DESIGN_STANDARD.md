# BFit visual and interaction standard

One recognizable platform, resource-specific accents. The original rollout baseline was main `32afc5b53a167bf90d43300dbe3e504b72c9abb0`; this SHA is historical, not the current repository head. Canonical source: assets/bfit-design.css; the current design manifest is authoritative for registered pages and snapshots (do not rely on the old 21-page count). Embedded copies support self-contained offline guides. Regenerate snapshots with node scripts/sync-bfit-design.mjs; --check verifies exact copies. Never edit generated blocks by hand.

**App and active workout presentation addendum (December 14, 2026):** [Athlete-first, task-first standard](docs/BFIT-APP-ATHLETE-FIRST-DESIGN-STANDARD.md). Use the existing brand tokens for all surfaces, but use focused execution layout for the app and actual workout portions of premade guides. Translate existing workflows in place; retain educational sections and the original program, safety, record and offline contracts. This addendum does not authorize deployment or supersede release/authority gates.

## Design roles
Dark: navy #101820, cards #1b2832, sky-blue headings #b8ddf2, green action #a7e3aa with dark ink #14251a, text #f7f7f4, muted #c0cbd0. Coordinated light: #f5f7f6, white cards, deep blue heading token #234c64, forest primary action #184a35 with white text, body #20352a. Preserve safety notices, diagrams and training-state colors. Native light/dark surface retained; persistent whole-page user theme toggle needs a separate comprehensive nested contrast migration, not a misleading shell-only switch.

Resource accent: Foundation sky; Athleticism amber; Gamer Fit lavender; Run Strong teal; Conditioning and companion gold; Mobility and companion sage; Keep Moving powder blue; Weekend Warrior blue-grey; Glutes rose; all Your First lime; Macros tan; Library teal. Decorative only, not evidence-based psychological associations or status colors. Hub cards mirror the resource accent. System UI typography; 44px preferred touch targets; shared 10px control and 12px component radii. Preserve reading widths and specialized layouts. No color-only information.

## Navigation
Visible native BFit Hub return uses shared label and styling. Keep existing guide-specific contents, workout and progress controls. Macros chapter picker is the reference for long document-style lessons, not imposed on interactive apps. Native links/details, optional More from BFit on simple pages, in-flow back-to-top where appropriate. Preserve horizontal collections, visible arrows and optional View all expansion, Foundation parity and ordering. No goal questionnaire, extra search, account or centralized dashboard. Paired guides share accent. Never remove functioning links, print/offline features or saved history. Pass 2 addresses deeper card/timer/form normalization; pass 3 includes language/tone/car analogy audit and full release.

## Release
Require shared design contract, responsive and navigation checks, full smoke, mobility, conditioning and macros workflows at exact PR head. Review contrast, print and offline behavior, keyboard and mobile layouts. Physical devices and actual readers separately. No algorithm, storage schema, catalog content, coaching pricing or intake changes. Keep main public until release approved.


## Brand identity and external design handoff — December 16, 2026

This file defines the existing interface visual system; it is not a complete corporate brand identity. For an external identity project, use [the BFit graphic designer brief](docs/BFIT-GRAPHIC-DESIGNER-BRIEF.md) as the consolidated scope. Audit the current tokens and resource accents before proposing changes. A new logo, palette change, or ecosystem lockup requires owner approval and must be reconciled with the shared CSS, manifest, contrast, safety/status colors, responsive layouts, and offline snapshots before implementation.
