# BFIT Personal app UI audit

## Purpose

Apply the same independent review standard used for the BFIT Hub to the sealed Personal guest app package. This audit is separate from functional qualification and separate from post-deployment closed-beta CBT. A passing parser or IndexedDB test does not establish that the interface is clear or usable.

## Five equally weighted review criteria

Score each criterion from 0–10 and report the evidence and blocking findings.

1. **Language** — short, plain instructions; define unfamiliar terms only when needed; remove repeated or implementation-focused explanations.
2. **Tone** — professional, encouraging, and direct; client-facing references use Coach Bryan; avoid generic or defensive copy.
3. **Beginner friendliness** — a first-time user can identify the next action without prerequisite training or technical knowledge. Use simple examples and AutoZone-style explanations when a concept genuinely needs teaching.
4. **Navigation** — clear destinations, predictable return paths, consistent names for Personal, My workouts, Import, and the saved library; no dead ends or misleading links.
5. **Usability** — action-first screens, readable hierarchy, consistent controls, clear status feedback, safe review/save boundaries, and low reading burden.

The five scores are equally weighted. Do not average away a serious safety, data-loss, navigation, or accessibility defect.

## Three audit passes

### 1. Visual identity
- Shared system font and coherent type scale.
- Consistent primary-action, secondary-action, heading, link, card, and warning treatments.
- Clear visual hierarchy and sufficient contrast in both dense and quiet states.
- Consistent spacing, borders, radii, and control dimensions.

### 2. Interface consistency, usability, and accessibility
- Mobile-first layouts at narrow phone, tablet, and desktop widths.
- No horizontal overflow or clipped controls.
- Keyboard-operable controls and visible focus.
- Explicit labels for form controls and understandable status announcements.
- Touch targets: aim for 44–48 CSS pixels; flag targets below 24 CSS pixels for review, while respecting the WCAG inline-text-link exception.
- Reduced-motion and light/dark theme behavior where the app exposes those preferences.
- Complete navigation and task journeys, not isolated screenshots.

### 3. Editorial and release review
- Copy is concise, accurate, and beginner-readable.
- Accepted file formats and limitations are stated accurately.
- Review-only, save, and execution authority are unmistakably distinct.
- Safety warnings are visually distinct and actionable.
- Existing saved records, training logic, and offline behavior remain intact after UI changes.
- Re-run functional, browser, offline, and package-integrity qualification after remediation.

## App-specific scope

Review the actual sealed package pages and journeys:

- Guest Home → Personal → My workouts.
- Build one workout → save → reopen → execute → log progress.
- Import a supported workout → review source and uncertain details → approve → save → reopen → execute/log where qualified.
- Return navigation between My workouts and Import.
- Free guide and paid-program links, including clear disclosure that checkout entitlement and one-tap transfer are not part of this beta.
- Empty, loading, success, disabled, held/review-required, and error states.

The browser audit captures screenshots at 390px, 768px, and 1440px widths and checks responsive overflow, heading structure, form labels, target dimensions, text contrast, and keyboard focus. Functional browser tests remain responsible for import, save, IndexedDB persistence, runner behavior, and offline operation.

## Boundaries

- Automated screenshots and DOM checks are evidence, not a substitute for human visual/editorial review.
- Physical iPhone installation and real-device use happen during CBT after the authorized deployment; they are not a pre-deployment UI-audit gate.
- The app remains a guest-only local-first beta. Do not imply accounts, cloud sync, restore, Coach/Team activation, paid entitlements, PDF import, or unqualified full XLSX/DOCX runner journeys.
- No production deployment or rehearsal deployment is authorized by a UI-audit pass.
