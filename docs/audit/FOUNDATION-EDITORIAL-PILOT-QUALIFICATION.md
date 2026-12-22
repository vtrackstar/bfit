# Foundation editorial pilot qualification — December 22, 2026

PR #248. Opening and chapter 1 refinement commits feaa3a8, 575b9bc; browser assertions 78ce507. Chapters 2–5 editorial revision 23f76ee, blob 8710eada1a83f3d1d5def677cf320d34c4386234. Scoped pilot only, no new engine, no activation of older generator or app deployment.

## Editorial changes
- Chapter 1 introduces workout notation via bullets, moves schedule comparison after foundational explanation and adds topical headings.
- Chapter 2 presents splits as a short list, keeps reasoning and physiological nuance in prose, adds headings for progression and schedule adjustments.
- Chapter 3 converts preparation and effort instructions into scannable lists; all original workout examples, numerical prescriptions, alternatives and workload notes retained.
- Chapter 4 avoids duplicate heading and separates research discussion from training-method table.
- Chapter 5 groups existing progression and scheduling advice by decision type.

The chapter 2–5 edit compared complete original/candidate table HTML, exercise row lists, scripts, safety notices, IDs, links, figures and details blocks: byte-identical in each category. Changes were 13 targeted replacements. This is structural parity plus manual semantic review, not proof of rendered behavior or independent review. Earlier opening changes intentionally relocate utility links. No evidence of exact app customization destination yet.

## Workflow evidence
At 78ce507, PR runs 51058767437 visual teaching, 51058767301 guide navigation, 51058767379 coaching and 51058767517 SEO succeeded. Site smoke 51058767306 failed job 157649325133 in sync-bfit-app-guide.mjs: expected source fingerprint b1a6116cbe21e2c5e8c0744644080594aca0cff2d5852570a570a7107e24ccc9, recorded 14613823fa93cb2ccc536c6e0eb94d983c35920ba12446a6499b3d59bcad9452. Subsequent steps, including free-guide example flows, did not run in that job. Do not refresh evidence blindly or weaken release checks; reconcile app-guide fingerprint with the app owner workstream. New isolated guide workflow 4689839 runs existing free-guide browser suite and saves screenshots independent of app metadata. Exact new-head results and actual screenshot review pending. Prior green checks do not qualify later commits.

Next gates: verify dedicated browser run, inspect all widths and chapter screenshots, check actual table/figure usability, compare original/current chapter claims, collect independent reader and design feedback, reconcile latest main and app handoff. No merge or production release authorized.
