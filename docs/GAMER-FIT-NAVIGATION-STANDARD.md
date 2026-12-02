# Gamer Fit individual navigation standard

Audited base: 576b108329ea758ccf995403482f9246104c6ed5 (PR #52). This is a guide-specific navigation refinement, not a redesign of other BFit guides.

## User journeys
- Learn: the Three-Book Walkthrough is a curated 12-topic reading path; it never starts an assessment or exposes worksheet inputs. Examples remain educational. Reading controls and optional references remain usable.
- Build: Skill Tree starts at assessment, then guided plan decisions. Saved answers, routines and downloadable notes remain unchanged.
- Browse: Table of Contents opens three independently collapsible books. Both sidebar and home contents derive their 22 primary chapters (7/6/9) and 43 underlying topics from the same manifest. Selecting a chapter opens its individual book route, not the last saved plan. Assessment and planner entries are labeled by purpose.
- Train: movement break and first workout remain direct entry points. Preserve workout content and safety guidance.
- Reference: central BFit Exercise Library direct link opens in a new tab; local exercise lookup and offline reference remain available.

## Interaction rules
Previous/Next follow the active route, with browser Back remaining browser history. Grouped chapter navigation belongs after the last topic. Contents, Guide home, Back to top and Navigate remain available in focused views. Primary chapter headings and sidebar orientation use the condensed chapter numbers; old deep links and original topic IDs remain stable. Search appears before planning options. Reading and Skill Tree resume positions use an additional sessionStorage map (gamerGuidePathPositionsV2); the legacy gamerGuidePathSessionV1 remains the compatibility pointer. No change to workout/plan data keys. New positions are browser-session scoped.

## Release gate
Require exact-head CI at 320, 390 and 1366 px, every Learn step without visible worksheet controls, independent resumes, ordered Previous/Next, contents selection, legacy links, first workout, backup restore, shared BFit checks and unchanged source budget. Source candidate 678,196 UTF-16 characters vs 1,131,503 original (~40.06% reduction). Retain all 115 exercise references and original six programs. Do not claim live deployment before verification.

Known limits: historical source metadata and detailed topic labels retain legacy wording where required for existing references; a separate full editorial Purpose and User Journey Audit must verify explanatory content, all cross-links, physical-device usability and subjective beginner experience. This navigation change is not a certification of the entire ecosystem against that new standard.
