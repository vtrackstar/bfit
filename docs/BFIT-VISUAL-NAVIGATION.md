# BFit visual navigation — pass 1

Base: 08c497c10435aa532383f615c1918cb62a9d7212. Branch audit/visual-navigation.

Reference: Foundation numbered navigation and Gamer Fit gg-nav-card, chapter-nav-button and exercise-route-link. Preserve existing older guide components where already aligned. Use rounded chips for explicit navigation, cards for contents, existing primary action styles, 44px targets, shared light/dark tokens. Do not style citations or inline glossary terms as buttons. Keep URLs, routing, workout state and exports unchanged.

Implementation checkpoint: a700f2cbed49e5fa7da6333f71279c585efd723c. Eleven pages carry embedded snapshots of assets/bfit-visual-navigation.css, maintained by scripts/sync-bfit-design.mjs. Macros and Mobility contents grids and chapter controls; Conditioning and companion navigation; 5K jump links; Glutes and Weekend Warrior resource menu; Coaching standalone shortcuts; Library header and generated glossary shortcut; Run Strong exercise references; generated Mobility workout references. Existing Foundation, Gamer Fit, Athleticism, Keep Moving and push/pull milestone navigation retained. Inline contextual links, research and glossary definitions remain ordinary links. No workout engine changes. Chapter router adds aria-current and explicit next style. No claim of universal exercise panels.

Pass 2 acceptance: inspect rendered navigation at 320, 390, 768, 1366px; compare reference guides; check wrapping, keyboard focus, current states, primary contrast, chapter routing, saved workouts, glossary and offline exports; fix any missed links or styles; run existing workflows and publish only on success. Physical-device and manual screen-reader checks remain unverified. No publication in pass 1.

## Mandatory standard for future resources

Register every new public page in the design manifest and embed the shared visual navigation stylesheet. Use cards for chapter/destination choices, chips for compact navigation and dedicated exercise references, clear current states, and primary buttons for the next action. Keep contextual prose links, citations and optional glossary definitions inline. Preserve guide-specific accents, semantic links/buttons, 44px targets, keyboard focus, responsive wrapping, saved state and offline functionality. Use Foundation and Gamer Fit as visual references. Include this check in every new guide release; do not wait for a separate user request.

Center standalone navigation bubbles and horizontal navigation groups, including wrapped rows. Preserve readable sidebar and numbered-card alignment. Apply this to future resources by default.

## Ecosystem consistency follow-up — November 29, 2026

Existing legacy navigation is acceptable when it meets the same behavioral and visual contract; do not replace it solely to add a shared CSS marker. Use `.bfit-nav-row` for standalone groups of compact destinations, not paragraphs with dot separators. Keep ordinary prose references inline. Keep dedicated exercise reference panels and citations distinct. Gamer Fit is excluded from changes until the owner supplies its standalone file. The hub, workout record and 404 may retain purpose-specific layouts; assess utility-page styling independently rather than inserting guide navigation into printable records or error recovery pages.
