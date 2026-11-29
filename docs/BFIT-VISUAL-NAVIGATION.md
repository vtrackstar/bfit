# BFit visual navigation — pass 1

Base: 08c497c10435aa532383f615c1918cb62a9d7212. Branch audit/visual-navigation.

Reference: Foundation numbered navigation and Gamer Fit gg-nav-card, chapter-nav-button and exercise-route-link. Preserve existing older guide components where already aligned. Use rounded chips for explicit navigation, cards for contents, existing primary action styles, 44px targets, shared light/dark tokens. Do not style citations or inline glossary terms as buttons. Keep URLs, routing, workout state and exports unchanged.

Initial implementation: ten pages, embedded visual navigation CSS, explicit nav classes, Mobility contents grid and hero links, generated chapter pager styling. Existing shared design snapshots untouched. Remaining pass 1 work: consolidate repeated CSS into a maintained source and check dynamic exercise links and active states, companion links and older guides. Pass 2: rendered browser comparison, mobile, keyboard, regression and deployment. No publication yet.
