import assert from "node:assert/strict";
import { athleteFirstShell, athleteFirstIndex, athleteFirstDashboard } from "./athlete-first-shell-candidate.mjs";

const route='const initialTab=()=>lean?(tabs.find(t=>"#"+t.toLowerCase()===location.hash)||"Home"):(location.hash==="#learn"?"Learn":"Today");';
const originalResources='const resources=card("Learn & resources","Read the BFit website or use your saved educational guides.");action(resources,"Open learning resources",()=>navigate("Learn"));action(resources,"Personal overview",()=>navigate("Personal"),true);';
const originalCopy='s.append(el("p","Your training records are stored separately in this BFit app on this device. This app starts with a new, empty record history."));';
const source=[
  'const mode="Your training starts here"; const admit=admitFreshFixture;',
  'const tabs=["Home","Personal","Today","Train","Progress","Learn","More"];',
  route,
  'external(s,"Review existing training records","../destination-record-review.html");',
  'action(s,"Check a previously saved file",()=>navigate("More"),true);',
  'action(q,"Check a previously saved file",()=>navigate("More"),true);',
  'action(resources,"Home",()=>navigate("Home"),true);',
  'action(helpWrap,"Switch mode",()=>navigate("Home"),true);',
  'if(lean&&selected==="More"){',
  'if(selected==="Learn"){return;}',
  originalResources,
  originalCopy
].join("\n");
const transformed=athleteFirstShell(source);
assert.equal(transformed.split('const resources=card("Backup and records"').length-1,1,"More must retain one backup card");
assert.equal(transformed.split('external(resources,"Back up BFit data","./data-transfer.html")').length-1,1,"Backup link must attach to the backup card");
assert.equal(transformed.includes('card("Learn & resources"'),false,"Learning content stays in the More/Learn destination");
assert.match(transformed,/action\(resources,"Learn & resources",\(\)=>navigate\("Learn"\)\)/,"More must retain a clear route to the BFIT Hub");
assert.match(transformed,/data-bfit-train-gateway/,"Train must render its own workout gateway");
assert.match(transformed,/Continue or choose a workout/);
assert.match(transformed,/Create a workout/);
assert.match(transformed,/Import a workout/);
console.log("PASS guest shell transform: backup navigation does not collide with the existing resources binding.");

const navSource='<nav class="navigation" aria-label="App navigation" data-athlete-primary><button data-tab="Today">Today</button><button data-tab="Train">Train</button><button data-tab="Progress">Progress</button><button data-tab="More">More</button></nav>';
const index=athleteFirstIndex(navSource+"</head><main></main><aside><p><a href=\"../offline/pilot.html\">Download educational guides</a></p></aside><aside><p>Start saving workouts on this device before opening nutrition.</p></aside></body>");
assert.equal((index.match(/data-tab=/g)||[]).length,4);
for(const tab of ["Today","Train","Progress","More"])assert.match(index,new RegExp('data-tab="'+tab+'"'));
assert.doesNotMatch(index,/bfit-learn-link|data-tab="Learn"/);
assert.doesNotMatch(index,/Download educational guides/);
assert.doesNotMatch(index,/Start saving workouts on this device before opening nutrition/);
assert.match(index,/position:fixed!important/,"Primary navigation must remain fixed at the bottom while scrolling.");
assert(index.includes("env(safe-area-inset-bottom"),"Bottom navigation must respect the iPhone safe area.");
assert(index.includes('button[aria-current="page"]'),"Current app destination must be visually distinguishable.");
console.log("PASS primary navigation: fixed thumb-accessible Today, Train, Progress and More with safe-area spacing.");

const hidden='if(o.hidden.length){const s=section(host,copy.hidden,"Your progress is still available in My progress.");s.append(el("p",o.hidden.map(x=>x.title).join(", ")));button(s,"View my progress",()=>controls.navigate("Progress"));}';
const refresh='manage(host,data,controls);const refreshRow=el("details");refreshRow.className="athlete-dashboard-tools";refreshRow.append(el("summary","Refresh training records"));button(refreshRow,"Refresh saved training",()=>controls.refresh());host.append(refreshRow);return;';
const emptyCta='else{const s=section(host,"Choose what to work on",o.chooseMain?copy.choose:"Explore a guide that fits your goal. You can read its instructions first.");button(s,"Explore training",()=>controls.navigate("Train"));}';
const dashboardSource='const projection=authority.projectShellRows(snapshot); if(tab==="Today"){'+emptyCta+hidden+refresh+'} if(tab==="Progress"){section(host,"Your saved training",copy.progressIntro);}';
const dashboard=athleteFirstDashboard(dashboardSource);
assert.match(dashboard,/authority\.projectGuestShellRows\(snapshot\)/);
assert.doesNotMatch(dashboard,/authority\.projectShellRows\(snapshot\)/);
assert.doesNotMatch(dashboard,/bfitProgressOnToday/);
assert.doesNotMatch(dashboard,/progress-program-filter/);
assert.doesNotMatch(dashboard,/progress-date-filter/);
assert.match(dashboard,/Build or import a workout/);
assert.match(dashboard,/link\(s,"Build or import a workout","\.\/programs\.html"\)/);
assert.match(dashboard,/s\.dataset\.bfitNextWorkout="true"/,"Primary Today action must have a stable styling hook.");
assert.doesNotMatch(dashboard,/Explore training/);
assert.match(dashboard,/No saved workouts yet/);
assert.doesNotMatch(dashboard,/bfitProgressOnToday/);
assert.match(dashboard,/bfitProgressPage/);
assert.match(dashboard,/link\(progress,"View workout history","\.\/programs\.html#history"\)/);
assert.doesNotMatch(dashboard,/View my progress/);
assert.match(index,/data-bfit-next-workout/,"Today primary action styling must ship with the shell.");
console.log("PASS Today dashboard: concise daily view and prominent workout CTA; full progress is a separate destination.");
