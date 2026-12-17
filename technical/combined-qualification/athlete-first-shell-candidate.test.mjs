import assert from "node:assert/strict";
import { athleteFirstShell } from "./athlete-first-shell-candidate.mjs";

const route='const initialTab=()=>lean?(tabs.find(t=>"#"+t.toLowerCase()===location.hash)||"Home"):(location.hash==="#learn"?"Learn":"Today");';
const originalResources='const resources=card("Learn & resources","Read the BFit website or use your saved educational guides.");action(resources,"Open learning resources",()=>navigate("Learn"));action(resources,"Personal overview",()=>navigate("Personal"),true);action(resources,"Home",()=>navigate("Home"),true);';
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
  originalResources,
  originalCopy
].join("\n");
const transformed=athleteFirstShell(source);
assert.equal(transformed.split('const resources=card("Learn & resources"').length-1,1,"Existing resources card must remain the single binding");
assert.equal(transformed.split('external(resources,"Back up BFit data","./data-transfer.html")').length-1,1,"Backup link must attach to the existing resources card");
assert.equal(transformed.includes("const backupResources="),false,"No duplicate backup card binding should be introduced");
console.log("PASS guest shell transform: backup navigation does not collide with the existing resources binding.");
