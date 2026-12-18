import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html=readFileSync(".github/bfit-private-app/transfer.html","utf8");
const js=readFileSync(".github/bfit-private-app/transfer.mjs","utf8");

// Focused editorial audit against docs/BFIT-HUMAN-LANGUAGE-STANDARD.md.
// Checks the actual recipient-facing labels, explanations, privacy boundary,
// and action sequence. This is not a substitute for a human reading the screen.
for(const phrase of [
  "Receive a BFIT workout",
  "Coach Bryan sends you a workout file",
  "Check the sessions and exercises",
  "Choose a BFIT workout file up to 2 MB",
  "does not confirm payment or connect it to an online account",
  "Make sure Coach Bryan sent this file to you",
  "another person's private information",
  "How should you track this exercise?",
  "I checked this workout and want to save it to My workouts on this device.",
  "Review before saving",
  "Save to My workouts on this device"
]) assert(html.includes(phrase), "Missing or changed customer wording: "+phrase);

for(const phrase of [
  "Planned:",
  "sets",
  "reps per set",
  "Workout checked. Choose how to track each exercise",
  "Everything is ready. Press Save to add this workout to My workouts.",
  "Saved to My workouts on this device."
]) assert(js.includes(phrase), "Missing or changed customer-facing runtime wording: "+phrase);

const customerCopy=html+"\n"+js;
for(const term of [
  "authenticated account assignment",
  "executionMetricBySourceRow",
  "source row",
  "data persistence",
  "recipient transfer",
  "authority:"
]) assert(!customerCopy.toLowerCase().includes(term.toLowerCase()), "Internal wording leaked into recipient experience: "+term);

assert.match(html,/<input id="recipient-acceptance" type="checkbox">/);
assert.match(html,/<button id="save-transfer" type="button">Save to My workouts on this device<\/button>/);
assert.match(js,/savePreparedBrowserPersonalImport/);
assert.match(js,/saveButton\.addEventListener\("click",save\)/);
console.log("PASS recipient transfer language audit: plain-language instructions, privacy/payment limits, exercise tracking labels, and explicit save action");
