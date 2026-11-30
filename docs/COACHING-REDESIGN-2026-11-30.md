# Coaching page release — 2026-11-30
Approved scope: Pass 1 final specification and user authorization to implement, test and publish without repeated confirmation. Baseline coaching/index.html blob a92d0ed7433b4d8e010257626b62795ee15226c6; branch from latest main.

## Changes
Eight sections; visible prices and experience, compact process and onboarding, three training views and four scenarios, shared client timeline with Elite midweek nutrition example, two professional roles (coach and RD/RDN), preserved package table and inquiry URLs. All original IDs preserved. Food seed and calculation engine preserved; labels distinguish logged-so-far from planned. No live client data or persistent storage. No new package features or credential-status claims. Macro guide route confirmed in hub.

## Data contract
Friday squat records weeks 1–3: 30/35/40 lb, 10/10/10 reps, attendance 3/3/2 of 3. Week 3 missed Wednesday. Week 4: stronger 45 lb 10/10/10; difficulty 45 lb 10/8/6; missed null; fatigue 45 lb 10/9/8. Attendance 11/12 (92%) except missed 10/12 (83%). No future or missing point in chart. Week 5 decisions are conditional examples, not prescriptions. Food log 705.8793 kcal, 80 g oats edit 818.3793, planner 2441.7931, energy estimate 2474.5. Breakfast 267.5 -> 380. Food values are existing sample inputs, not newly validated.

## Gate and rollback
New coaching regression workflow covers scenario/view combinations, reset/reload, nutrition mode independence and arithmetic, invalid inputs, prices, anchors, keyboard and four viewport widths. Require exact-head coaching and established site/mobility/macros/conditioning workflows to pass before merge. Record run evidence in PR. Revert release merge if a production regression occurs. Verify Pages separately from merge. Physical-device and human reader tests, credential active status, jurisdiction-specific nutrition clearance and optional permissioned testimonials/photo remain outside verified scope. No guaranteed inquiry timing or nutrition outcomes.
