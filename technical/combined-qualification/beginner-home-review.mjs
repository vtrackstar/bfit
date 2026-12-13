// Presentation-only overlay. Apply before cohort inventory/sealing; not a release.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
// Build-time only: derive presentation from the canonical shared design authority.
const design=readFileSync(new URL("../../assets/bfit-design.css",import.meta.url),"utf8");
const token=(name,pattern)=>{const matches=[...design.matchAll(new RegExp(name+":("+pattern+")(?=[;}])","g"))];assert.equal(matches.length,1,"Unique canonical token "+name);return matches[0][1];};
const radius=token("--bfit-radius","[0-9]+px"),control=token("--bfit-control-radius","[0-9]+px");
const dark=design.match(/html\[data-bfit-surface="dark"\]\{([^}]+)\}/);assert(dark,"Canonical dark theme");
const heading=dark[1].match(/--bfit-heading:(#[a-fA-F0-9]{6})(?=[;}]|$)/)?.[1];assert(heading,"Canonical heading token");
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,"Exact homepage anchor: "+a);return s.replace(a,b);};
export function beginnerHomeShell(shell){
shell=once(shell,"Find your starting point, build your routine and make progress at your own pace.","Choose workouts, log meals and habits, and track your progress at your own pace. No account needed to start.");
shell=once(shell,'q.append(el("p","Opens the Training Hub. You can also explore training or learn right here."));','q.append(el("p","Opens the Training Hub."));action(q,"Browse workouts in BFit",()=>navigate("Train"),true);');
shell=once(shell,'const progress=homeCard("My progress",','const nutrition=homeCard("Nutrition","Log food and habits. Start saving workouts on this device first.");external(nutrition,"Open nutrition","../nutrition/full-session-preview.html");\n const progress=homeCard("My progress",');
shell=once(shell,"I'll help you find training that fits your goals, experience and schedule.","Find training that fits your goals and schedule.");
shell=once(shell,"Choose what you want to work on when you're ready.","Choose your next workout.");
shell=once(shell,"Look back at the training you've saved and see how far you've come.","Review your saved training.");
shell=once(shell,"Learn how to keep track of your training as you get started.","Track your training as you go.");
shell=once(shell,"Find workouts and routines that fit your goals.","Browse workouts and routines.");
shell=once(shell,"Understand what you're doing and why.","Explore fitness guides.");
shell=once(shell,"The free training guides and interactive routines are available now. I'm working on bringing purchased programs and individual coaching into the app.","Free guides and routines are available. Paid programs and coaching aren't in the app yet.");
shell=once(shell,"For now, explore programs and coaching options on the BFit services site. Purchases and delivery are separate from this app.","Purchases and delivery are separate from BFit App.");
shell=once(shell,'const paid=homeCard(','const install=el("a","Install BFit or prepare for offline training");install.href="../install/download.html";install.className="home-feature action home-secondary";group.append(install);\n const paid=homeCard(');
shell=once(shell,'help.append(steps,','help.append(el("p","Coming from Twitch, Discord or another social app? For installation, open BFit in Safari on iPhone or Chrome on Android."),steps,');
return shell;
}
export function beginnerHomeIndex(index){
index=once(index,"</head>",'<style id="bfit-home-entry">#screen:has(.home-cards) h1,.home-cards h2{color:'+heading+'}.home-cards section,.home-help{border-radius:'+radius+'}.home-cards .action{border-radius:'+control+'}.bfit-nutrition-shortcut{width:100%;max-width:760px;margin:0 auto;padding:0 16px 12px;overflow-wrap:anywhere}.bfit-nutrition-shortcut p{margin:.5rem 0}.bfit-nutrition-shortcut a{min-height:48px;text-align:center}.bfit-nutrition-shortcut a:focus-visible{outline:3px solid #f9cd80;outline-offset:3px}body:has(#screen .home-cards) .bfit-nutrition-shortcut{display:none}</style></head>');
index=once(index,'<nav class="navigation"','<aside class="bfit-nutrition-shortcut" aria-label="Nutrition"><a class="action secondary-action" href="../nutrition/full-session-preview.html">Open nutrition</a><p>Start saving workouts on this device before opening the local nutrition test.</p></aside><nav class="navigation"');
return index;
}
