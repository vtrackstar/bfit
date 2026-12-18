# BFIT Hub implementation plan

**Prepared:** December 18, 2026  
**Scope:** Public Hub only. The app is explicitly deferred until the Hub is implemented, tested, and accepted.  
**Research basis:** [BFIT Visual Design Research](BFIT-VISUAL-DESIGN-RESEARCH.md), [BFit visual and interaction standard](../BFIT_DESIGN_STANDARD.md), [BFit visual navigation](BFIT-VISUAL-NAVIGATION.md), and the current beginner-first/editorial standards.

## 1. Implementation goal

Make the Hub communicate BFIT's value quickly, help a first-time visitor choose a sensible next step, and make its existing resources feel like one professional training brand.

This is a focused homepage/discovery redesign, not a rebuild of the storefront, guide engines, app, or coaching business.

**Hub outcome:** a visitor should understand what BFIT offers, recognize where to begin, and reach a relevant free guide, milestone, app entry, or coaching destination without having to read the whole homepage.

## 2. Verified current source baseline

Repository: `vtrackstar/bfit`  
Published Hub: https://vtrackstar.github.io/bfit/  
Storefront: https://bfittraining.tiiny.site/ (out of scope)  
App: https://bfit-app.trainwithbfit.workers.dev/bfit/app/ (out of scope for this phase)

Current homepage source (`index.html`) contains:
- A six-link top navigation: Free Guides, Your First, Exercise Library, Personalized Services, Coach Bryan, and Connect.
- Hero headline “Find your way to better training,” a long supporting paragraph, a prominent “Not sure where to start?” card, a secondary Browse free guides action, and two additional prominent route cards for the app and personalized services.
- A “Why are the guides free?” explanation before the resource collections.
- A Free Guides collection containing eight cards, including featured Foundation Training.
- A separate Your First collection containing six milestone/routine cards.
- A direct Exercise Library route.
- A personalized-services section that links to the existing storefront.
- A Coach Bryan/about section and social links.

The homepage already has a mobile horizontal-card interaction, visible arrows, Show all/restore behavior, resource-specific accent colors, skip navigation, reduced-motion support, and responsive rules. These are assets to refine, not discard.

The existing `/start/` page already has a guided recommendation flow: a broad first choice, a relevant follow-up, a recommendation, back/start-over controls, and an expandable full topic directory. Do not build a duplicate quiz or replace this working route.

The following prior work is relevant and should be preserved:
- PR #197: improve the Hub first-step experience, including the primary Help me get started action, direct Browse free guides path, secondary app/services destinations, and collection deep-link behavior.
- PR #210: one-question-at-a-time guided start path with direct topic browsing and recommendation destinations.
- PR #192: eight-card Free Guides horizontal carousel, Foundation first/featured, and separate Your First collection.

These are existing foundations. Confirm their merged/live state from current main and current deployment checks before relying on them in release notes.

**Audit limitation:** this is a source-level review of current main and its interaction/content structure. A fresh rendered screenshot review, physical-device check, and uncoached first-visitor test have not yet been completed. Do not represent this document as a completed visual or accessibility audit.

## 3. Main design decisions

### A. Simplify the first screen

Keep the existing BFIT headline unless rendered review shows a clear reason to change it. Its message is understandable and already established.

Make the hero hierarchy:
1. One concise headline.
2. One short supporting statement.
3. One clear primary action: **Help me get started** → existing `/start/` route.
4. One secondary action: **Browse free guides** → existing guide collection.
5. A compact, clearly secondary route to the BFit App and personalized services.

Suggested supporting copy direction (working draft, not final):
“Learn how to train, build a routine, or work toward a goal. Start where you are.”

Do not show four equally prominent calls to action. Keep the app and coaching discoverable, but do not let them compete with the primary beginner path. An App link can remain in the top-level navigation or in a compact secondary route. Personalized services remain visible without duplicating storefront details.

### B. Make navigation purposeful

Reduce the visual weight and number of competing top-level navigation links. Recommended primary navigation:
- Start
- Free Guides
- Your First
- App

Keep Exercise Library and Personalized Services accessible through a secondary destination group or their relevant page sections. Keep Coach Bryan and social links in the trust/about and footer areas. Do not remove any destination or break existing anchors; this is a presentation and information-hierarchy change, not a link-removal exercise.

Use the established rounded navigation-card/chip language for actual destinations. Keep ordinary contextual prose links as ordinary links.

### C. Keep the free-content explanation, but make it easier to scan

The current “Why are the guides free?” explanation supports BFIT's education-first philosophy and should remain. Preserve its position near the top of the page, but compress it into a short, readable statement with the distinction between:
- Free guides: learn and practice independently.
- Your First: follow a more focused routine toward a specific milestone.

Avoid repeating this explanation in multiple sections.

### D. Make the resource collections easier to discover

Keep Free Guides and Your First as separate collections. Preserve Foundation first and featured.

Review whether each collection should be expanded by default on the homepage. The preferred direction is to make the first useful guide choices visible without an extra click, while keeping the page scannable and avoiding an unnecessarily long wall of cards. Test both default states at phone widths before deciding. Do not hide the collections behind an interaction that visitors may overlook.

Preserve:
- The horizontal swipe/scroll row.
- Previous/next controls when overflow exists.
- Show all/restore behavior.
- The separate Your First collection.
- Existing card destinations, stable IDs, and resource-specific accents.

### E. Shorten card copy without flattening the content

Several homepage card descriptions are longer than necessary for a choice card. Reduce each to one concise sentence, usually one or two short lines on a phone.

The card should answer:
- Who or what is this for?
- What useful thing will I get to do?

Keep deeper teaching inside the guide. Do not remove meaningful distinctions, safety information, age/audience qualifiers, or the unique purpose of any guide.

Keep each resource's established accent and character. “Consistent BFIT” does not mean identical guide cards.

### F. Make the Hub visually stronger without depending on photos

No approved athlete photography is currently available. Do not block the redesign on photography, add random stock images, or invent a photo library.

Use:
- Stronger typography and spacing.
- A more deliberate hero composition.
- Clear primary/secondary action contrast.
- Existing resource accent colors.
- Consistent card alignment and clear card actions.
- Simple visual cues only where they help identify a destination or explain a training concept.

Do not add decorative complexity, an aggressive gamer aesthetic, excessive gradients, or an unapproved logo/palette replacement. The existing canonical BFIT tokens and resource accents remain the starting point.

### G. Clarify personalized services without rebuilding the storefront

Keep a concise Hub explanation that personalized programs, video reviews, and individual coaching are available through the existing services destination. Use one clear action to the current storefront. Do not duplicate prices, checkout flows, questionnaires, or service terms on the Hub.

Keep Coach Bryan's identity and first-person tone. The full coaching explanation can remain lower on the page; consider a short credibility cue near the first screen only if it improves trust without adding clutter.

## 4. Proposed homepage order

1. **Compact navigation** — BFIT identity plus a small number of useful destinations.
2. **Hero** — clear promise, one primary action, one direct browse action.
3. **Secondary routes** — app and personalized services presented as available paths, not equal competing hero actions.
4. **Why the guides are free** — short education-first explanation.
5. **Free Guides** — visible collection, Foundation first, concise cards.
6. **Your First** — separate, clearly named milestone collection.
7. **Exercise Library** — a clear utility destination for people looking up a specific movement.
8. **Personalized services** — concise explanation and one route to the existing storefront.
9. **Meet Coach Bryan / Connect** — credibility, coaching philosophy, and social destinations.
10. **Footer** — useful return-to-top and site identity.

The exact order of items 3–6 should be validated with the rendered mobile layout. The goal is not to force every visitor through one funnel; it is to make the most useful paths obvious.

## 5. Implementation passes

### Pass 0 — Baseline and safeguards
- Re-read `docs/BFIT-CURRENT-STATE.md`, design standards, current main, and exact deployment status.
- Capture the live Hub at phone and desktop widths.
- Record the current homepage links, IDs, app entry, storefront route, guide order, collection behavior, and deep links.
- Confirm the existing design manifest and generated CSS snapshot requirements.
- Create an isolated Hub-only development branch from current main.

### Pass 1 — First-screen hierarchy
- Refine navigation density and hierarchy.
- Recompose hero layout around the existing primary Start path.
- Keep Browse free guides immediately available.
- Demote app and services to clear secondary destinations without hiding them.
- Keep existing routes and anchors.
- Review the first screen at 320, 390, 768, and 1366px.

### Pass 2 — Resource discovery and copy
- Refine the Free Guides and Your First collection headings, intros, and default visibility.
- Shorten the eight free-guide descriptions and six Your First descriptions.
- Preserve card order, links, accents, and swipe/arrow/Show all behavior.
- Make the Exercise Library destination easier to recognize.

### Pass 3 — Trust and service handoff
- Refine the Coach Bryan section and its relationship to the education-first message.
- Make the personalized-services section concise and clear.
- Preserve the exact existing storefront destination and commercial wording/terms.
- Keep social destinations accessible without crowding the primary navigation.

### Pass 4 — Skeptical review and release
- Inspect actual rendered screenshots at all four widths.
- Check 320px and 390px first, then 768px and 1366px.
- Test keyboard navigation, focus, touch targets, contrast, reduced motion, text zoom/reflow, and no horizontal page overflow.
- Test every important anchor, deep link, start-flow path, collection toggle, carousel control, and outbound destination.
- Run the exact-head site smoke, hub, accessibility, and relevant coaching regression checks.
- Conduct an uncoached first-visitor walkthrough if possible.
- Deploy only through the existing approved release path after checks pass. Physical-device verification remains a separate acceptance item.

## 6. Acceptance criteria

The Hub redesign is complete only when:
- A first-time visitor can identify what BFIT offers and the next step without reading several paragraphs.
- “Help me get started” is visually primary and opens the existing guided start experience.
- Visitors can still browse free guides directly without answering questions.
- App and personalized-services paths remain easy to find and accurately described.
- Free Guides and Your First remain distinct, useful, and easy to navigate.
- Foundation remains first and featured.
- Every existing guide/service/app destination and required deep link still works.
- The Hub feels like one BFIT brand while preserving individual resource accents.
- Card descriptions are shorter without losing important audience or purpose distinctions.
- No feature, service, price, account, app capability, or coaching availability is invented or overstated.
- Responsive, keyboard, accessibility, and exact-head release checks pass.
- No changes are made to app runtime, training engines, saved records, programming, pricing, checkout, or storefront.

## 7. Explicit exclusions

Until the Hub is complete and accepted:
- Do not redesign the app.
- Do not change the storefront.
- Do not add account systems, Coach/Team features, or app functionality.
- Do not add new questionnaires, search, centralized dashboards, or new tracking.
- Do not alter workout prescriptions, guide engines, safety rules, storage formats, stable IDs, pricing, checkout, or coaching intake.
- Do not commission or generate a new logo or make a palette replacement without separate approval.
- Do not depend on photos or paid design assets.

## 8. Next action

Begin with Pass 0 and Pass 1: capture the current rendered Hub, then implement the first-screen hierarchy on an isolated branch. Review the resulting screenshots before proceeding to card copy and lower-page sections. Keep the app untouched until all Hub acceptance criteria are satisfied.
