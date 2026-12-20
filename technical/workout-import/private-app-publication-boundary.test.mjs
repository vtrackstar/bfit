import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const publicPaths = [
  "app/import.html",
  "app/import.mjs",
  "app/programs.html",
  "app/programs.mjs",
  "app/data-transfer.html",
  "app/data-transfer.mjs",
  "technical/workout-import/private-app/import.html",
  "technical/workout-import/private-app/import.mjs",
  "technical/workout-import/private-app/programs.html",
  "technical/workout-import/private-app/programs.mjs",
  "technical/personal-migration/private-app/data-transfer.html",
  "technical/personal-migration/private-app/data-transfer.mjs",
  "shared/workout-import/interpret-weekly-calendar-training-plan-xlsx.mjs"
];
for (const path of publicPaths) {
  assert.equal(existsSync(path), false, "Private candidate must not be published from the repository Pages root: " + path);
}
assert.equal(existsSync("technical/workout-import/private-app"), false, "Candidate import/program UI directory must not exist in the Pages root");
assert.equal(existsSync("technical/personal-migration/private-app"), false, "Candidate backup UI directory must not exist in the Pages root");
const privatePaths = [
  ".github/bfit-private-app/import.html",
  ".github/bfit-private-app/import.mjs",
  ".github/bfit-private-app/programs.html",
  ".github/bfit-private-app/programs.mjs",
  ".github/bfit-private-migration-app/data-transfer.html",
  ".github/bfit-private-migration-app/data-transfer.mjs",
  "technical/workout-import/interpret-weekly-calendar-training-plan-xlsx.mjs"
];
for (const path of privatePaths) {
  assert.equal(existsSync(path), true, "Private package source is missing: " + path);
}
const builder = readFileSync("technical/combined-qualification/build-personal-import-private-package.mjs", "utf8");
assert(builder.includes('path.replace("app/",".github/bfit-private-app/")'),
  "Private package builder must read app pages from the `.github` source directory excluded from the Pages artifact");
assert(builder.includes('const uiReplacements=["app/import.html","app/import.mjs","app/programs.html","app/programs.mjs"]'),
  "Only the approved import and Personal program UI files may be replaced from private UI sources");
assert(!builder.includes('"app/data-transfer.html"') && !builder.includes('"app/data-transfer.mjs"'),
  "Existing sealed backup pages must be preserved from the live guest package, not replaced during this UI-only change");
console.log("Private Personal app publication boundary passed.");
