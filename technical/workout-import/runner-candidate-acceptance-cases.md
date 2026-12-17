# Runner candidate acceptance cases

These cases qualify only the pure state machine in `native-session-runner-candidate.mjs`; they do not qualify a browser UI, local persistence or the released app.

| Case | Expected result |
|---|---|
| Source observation metric says `time`; explicit BFit execution metric says `loaded-repetitions` | Use the explicit reviewed execution metric; preserve the source metric separately |
| Source-row review map assigns `2 → loaded-repetitions`, `3 → repetitions` | Both movements are eligible for runner review if their prescriptions validate |
| No execution metric mapping is supplied | HOLD; do not infer from exercise name or movement kind |
| Loaded movement lacks kg/lb, load basis or side basis | HOLD |
| Actual load is entered using a different unit or basis | Reject the set record |
| Ranged sets are prescribed | User may stop after the minimum completed sets; unperformed sets are explicitly skipped with a reason |
| A set is skipped before the minimum completed sets | It does not count toward the minimum |
| User ends the session with movements still outstanding | Mark completed-with-skips and list remaining movements |
| Sprint, distance, timed or hold movement is supplied | HOLD until its native metric and recording behavior are qualified |

The next integration must preserve these semantics while using the existing local snapshot authority and shared app navigation. This candidate has no production write or execution authority.
