# BFIT Personal Import Beta: iPhone Acceptance

**Target:** private rehearsal Worker only  
**Rehearsal URL:** https://bfit-host-rehearsal.trainwithbfit.workers.dev/bfit/app/app/index.html  
**Production status:** untouched. This checklist does not authorize production deployment.

**Sharing note:** the rehearsal URL is not behind a login/password gate. Anyone with the URL can open the guest app. It is marked noindex, but noindex is not access control. Share it only with intended beta testers and use synthetic or de-identified data.

## Before testing

- Use an iPhone with Safari.
- Use a synthetic or de-identified workout file. Do not upload athlete health information, client contact details, or private records during beta acceptance.
- Keep the file on the phone so it can be imported while offline if the browser already has the app shell cached.
- Record the iOS version, test date, browser (Safari or installed Home Screen app), and any visible error text.

## Acceptance sequence

1. Open the rehearsal URL in Safari while online. Confirm the Personal importer page loads and the page identifies the coach-facing BFIT experience.
2. Use Share → Add to Home Screen. Launch the installed icon and confirm the same importer page opens.
3. With the page loaded, enable Airplane Mode. Fully close the Home Screen app, relaunch it, and confirm the cached app shell and Personal importer remain available.
4. Import a small CSV or TSV workout file. The following one-session sample is suitable:

   ```csv
   phase,week,day,date,session,exercise,sets,reps,load,load unit,load basis,side basis,rest,rest unit
   Prep,1,Monday,2027-01-04,AM,Back squat,2,5,100,lb,combined,total,2,min
   ```

5. Open the review screen. Confirm the source row is visible, choose the appropriate tracking method, approve the movement, and confirm the reviewed selection.
6. Prepare the program. Confirm the save panel appears only after review and preparation. Save explicitly to this device's Personal library.
7. Close and reopen the installed app while still offline. Confirm the saved program remains in the Personal library and can be opened.
8. If available, repeat with one representative XLSX or DOCX training plan. Confirm source notes, session order, and unresolved items remain visible for review. Do not assume unsupported prescriptions were converted into executable movements.
9. Restore connectivity. Confirm the app remains usable and that no account or cloud-sync flow was silently enabled.

## Pass criteria

- The Home Screen app launches online and offline.
- Importer and Personal library routes load without horizontal overflow or a blank screen.
- Review, approval, preparation, and save are distinct steps.
- The program is not saved until the explicit save action is taken.
- Saved data survives app close/reopen on the same device.
- No account, cloud sync, payment entitlement, or Coach/Team assignment is implied.
- Unsupported or ambiguous source content stays held for review rather than being guessed into executable exercises.

## Record the result

Mark each sequence step Pass / Fail. For any failure, record the exact status message and attach a screenshot with names, emails, and athlete identifiers removed. Do not repeatedly retry a failed save if the app cannot confirm whether it completed; first reload the library and check whether the program is already present.

**Release gate:** physical iPhone acceptance is complete only after this sequence has actually been performed and the result recorded. Automated Chromium/WebKit qualification and a successful rehearsal deployment do not substitute for this device test. Production remains gated by explicit release approval and the repository's production confirmation controls.
