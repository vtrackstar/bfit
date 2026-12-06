# BFit acceptance matrix — predeclared tests
All tests NOT RUN for this specification unless a separate evidence record identifies exact version, environment and result. Previous 2,160 synthetic rendering checks are historical evidence only. Execute independent feature and regression reviews after each batch. Use fictional fixtures only outside verified live read-only inventory and owner-only provider tests.

| ID | Fixture/action | Expected result |
| --- | --- | --- |
| A01 | Inventory actual main and deployed routes, all current products/forms | Versions and purpose/route/action mapping recorded; existing prices, links and terms preserved |
| A02 | Hub expanded/collapsed, Foundations book chapter, Gamer Fit, Your First, library, services at 320/390/768/1280 | Actual matched screenshots; no unexplained layout changes; no mandatory assessments in learning |
| A03 | Keyboard, touch, back navigation, zoom, print/download | Focus visible, reachable controls, no clipped text, correct destinations, output readable |
| A04 | Missing browser/screenshot capability | Mark blocked, not passed via HTML inspection |
| B01 | Check daily required workout, reload, edit date, uncheck, recheck | Single session status, correct dates and original entry timestamp; progress recalculates |
| B02 | Native entries on different days vs dated paper entries all logged at end | Both accepted evidence paths; no automatic penalty based on timestamp pattern |
| B03 | Offline, clock change, lost browser storage, quota error, restore | Accurate provenance, no claim of server proof; visible error and backup/restore path |
| B04 | Optional session completed, extra session, duplicate required ID | Denominator and numerator unchanged by optional/extra/duplicate; conflicts held |
| B05 | 12 required / 9,10 complete; 24 / 19,20; 36 / 28,29; 48 / 38,39; 60 / 47,48 | Below threshold fails, boundary qualifies for review; exact integer math |
| B06 | 0 required, missing schedule version, adapted workout, revised schedule | Not applicable or hold missing/revision; approved adaptations count once |
| B07 | Future completion date, unknown historical date, missing ID, malformed date/status | Clarification or correction, no fabricated date or fraud label |
| B08 | CSV commas/quotes/newlines/Unicode, spreadsheet formula-like notes, repeated import | Safe export, roundtrip, no unintended formulas, no double count, correction path |
| B09 | Form inaccessible upload or no Google account | Private accessible alternative; no public links or obligatory photo |
| B10 | Negative, absent, positive private feedback with same valid log | Same eligibility; no public testimonial condition |
| B11 | Wrong purchase email/order, unpaid/refund/dispute, coaching/video/free | Hold mismatches/exclude ineligible; no coupon issued |
| B12 | Form duplicate and simultaneous claims, prior redemption | One buyer/campaign reward; reconciliation required before issuance |
| B13 | Pause or medically advised change, later completion | No pressure to make up workouts, manual review as appropriate |
| B14 | Customer export/deletion/privacy request | Correct restricted access and retention procedure, no unnecessary collection |
| C01 | Purchase today, delivery/start later | Purchase acknowledgement only; welcome on confirmed start |
| C02 | Delivery and start same day; replay event or copy version update | One welcome; no duplicate |
| C03 | 4/8/12 weeks, daylight saving, different timezone, delayed start | Correct calendar dates, midpoint 2/4/6, penultimate 3/7/11, final 4/8/12 |
| C04 | Pause then resume after several due dates | No backlog burst; rescheduled future events documented |
| C05 | Blank/malformed/Unicode name and unverified URLs | Safe greeting fallback; hold missing required links; no placeholder leakage |
| C06 | Each actual profile/duration sequence, each unique email | Independent natural language and safety review, unique tips, Coach Bryan, no progress claims, actionable, coherent |
| C07 | Tracker off or weekly sequence off; reward unavailable | Truthful welcome variant; no unsupported features advertised |
| C08 | Promotional suppression but support enabled; support opt-out | Noncommercial support only as permitted; suppress appropriate events |
| C09 | Concurrent worker, repeated payment event, sequence version update | Stable key prevents duplicates in actual production storage |
| C10 | Timeout after send, crash after claim, uncertain Stripe creation | Hold and reconcile before retry, never blindly duplicate |
| C11 | Quota, definite pre-send error, invalid recipient | Bounded retries/hold, exception queue, no real sends in tests |
| C12 | Refund/dispute/paused state after queued claim | Fresh reread prevents inappropriate dispatch |
| C13 | Owner-only actual Gmail/Forms/ledger integration | Correct account, rendered mobile email and receipt, matching record; no actual customer sends |
| C14 | First-charge reward, regular price, expiry, one use, no stack, excluded SKU | Verify existing/approved actual Stripe settings and acceptance flow in permitted test mode; no live mutation by test |
| C15 | Workbook pivot with unsubmitted logs and duplicate claims | Correct denominators, missing distinguished from zero; no inferred failures or double revenue |
| D01 | Hypertrophy vs recomp target/audience, 3/4/5-day candidates | Distinct goals, verified evidence, schedule/volume logic, avoid unsupported options |
| D02 | Beginner, time/equipment constraints, missed session, pain/fatigue | Appropriate alternatives and current safety/referral logic; no dangerous catch-up |
| D03 | Training week, development/maintenance/practice, concurrent activities | Weekly volume/effort and progression coherent; decision rationale recorded |
| D04 | Actual new paid artifact, tracker/export/weekly message sequence | End-to-end compatible and links valid, no overlap with personalized product terms |
| D05 | Proposed offer price/name/duration/SKU and terms | Owner approval and provider verification before public listing |
| E01 | Fresh visitor, free reader, paid buyer, native/paper log, claim, coaching inquiry | Every promised action delivers intended outcome; no unrelated free layout or flow regression |
| E02 | Actual before/after screenshots all affected shared templates/routes/states | Independent review resolves unexplained differences; required evidence retained |
| E03 | Current catalog vs staged catalog and actual provider links | Existing 36 offers unchanged unless expressly approved; no live premature claims |
| E04 | Merge/deploy, live hub smoke, Tiiny artifact upload last | Correct commit/links and rendering; owner upload verified separately |
| E05 | Rollback rehearsal, kill switch, real record preservation | Prior approved experience recoverable; new sends stop; genuine records retained |
| E06 | Any mandatory gate blocked/failed, target date reached | Do not publish affected release; report exact evidence and blocker |

For each result record test ID, batch, commit, environment, fixture, exact observed outcome, evidence link, reviewer, time and disposition. A synthetic fixture is not live provider proof. Independent reviewer records at least one attempted falsification of assumptions for each feature; no requirement to invent defects. Re-run shared dependencies after every batch and final rebase.
