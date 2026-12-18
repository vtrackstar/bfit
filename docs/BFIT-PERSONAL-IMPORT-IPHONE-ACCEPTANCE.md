# BFIT Personal Import Beta: Physical iPhone Acceptance

**Purpose:** record real-device acceptance of the exact guest beta candidate before production traffic is changed.

**Current state:** no current device-test endpoint is part of the launch path. The public production Worker remains on its existing release. The previously used rehearsal Worker is not maintained as a release candidate and must not be used for acceptance. This checklist does not authorize creating another rehearsal deployment or changing production traffic.

## Before testing

- The owner must first explicitly authorize a specific device-test candidate endpoint and confirm its exact build/commit.
- Use an iPhone with Safari.
- Use a synthetic or de-identified workout file. Do not upload athlete health information, client contact details, or private records during beta acceptance.
- Keep the file on the phone so it can be imported while offline if the app shell has already been cached.
- Record the iOS version, test date, browser (Safari or installed Home Screen app), exact candidate build, and any visible error text.

## Acceptance sequence

1. Open the explicitly authorized candidate endpoint in Safari while online. Confirm the Personal importer page loads and identifies the coach-facing BFIT experience.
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

**Release gate:** physical iPhone acceptance is complete only after this sequence has actually been performed against the exact authorized candidate and the result recorded. Automated Chromium/WebKit qualification does not substitute for this device test. Production remains gated by explicit release approval and the repository's production confirmation controls.
