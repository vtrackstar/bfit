// Presentation-only overlay. Apply before cohort inventory/sealing; not a release.
import assert from "node:assert/strict";
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,"Exact homepage anchor: "+a);return s.replace(a,b);};
export function beginnerHomeShell(shell){
shell=once(shell,"Find your starting point, build your routine and make progress at your own pace.","Choose workouts, log meals and habits, and track your progress at your own pace. No account needed to start.");
shell=once(shell,'q.append(el("p","Opens the Training Hub. You can also explore training or learn right here."));','q.append(el("p","Opens the Training Hub."));action(q,"Browse workouts in BFit",()=>navigate("Train"),true);');
shell=once(shell,'const progress=homeCard("My progress",','const nutrition=homeCard("Nutrition","Log food and habits. Start saving workouts on this device first.");external(nutrition,"Open nutrition","../nutrition/full-session-preview.html");\n const progress=homeCard("My progress",');
shell=once(shell,'const paid=homeCard(','const install=el("a","Install BFit or prepare for offline training");install.href="../install/download.html";install.className="home-feature action home-secondary";group.append(install);\n const paid=homeCard(');
shell=once(shell,'help.append(steps,','help.append(el("p","Coming from Twitch, Discord or another social app? For installation, open BFit in Safari on iPhone or Chrome on Android."),steps,');
return shell;
}
export function beginnerHomeIndex(index){
index=once(index,"</head>",'<style id="bfit-home-entry">.bfit-nutrition-shortcut{width:100%;max-width:760px;margin:0 auto;padding:0 16px 12px;overflow-wrap:anywhere}.bfit-nutrition-shortcut p{margin:.5rem 0}.bfit-nutrition-shortcut a{min-height:48px;text-align:center}.bfit-nutrition-shortcut a:focus-visible{outline:3px solid #f9cd80;outline-offset:3px}body:has(#screen .home-cards) .bfit-nutrition-shortcut{display:none}</style></head>');
index=once(index,'<nav class="navigation"','<aside class="bfit-nutrition-shortcut" aria-label="Nutrition"><a class="action secondary-action" href="../nutrition/full-session-preview.html">Open nutrition</a><p>Start saving workouts on this device before opening the local nutrition test.</p></aside><nav class="navigation"');
return index;
}
