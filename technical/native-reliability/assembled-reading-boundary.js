// Reading-only mode. Never mutate workout or safety records; no print-to-training action.
(()=>{
"use strict";
const p=document.getElementById("manual-safety");
if(p){p.replaceChildren();const h=document.createElement("h3");h.textContent="Safety and training";const t=document.createElement("p");t.textContent="This is a reading copy. Do not start an example workout from this page. Stop activity if you have pain or concerning symptoms, and seek appropriate healthcare advice. Review your confirmed training and safety records in the app.";p.append(h,t);}
for(const n of document.querySelectorAll("[data-example-safety-note]"))n.textContent="Reading example only. This page does not check your readiness or authorize a workout.";
for(const b of document.querySelectorAll("[data-print-guide]")){b.disabled=true;b.title="Printing a training example is not available in this reading copy.";}
document.documentElement.dataset.exampleSafety="paused";
// Keep navigation within this set of reading references. External sources remain ordinary online links,
// but local links to unconverted training pages never switch the app into a second training system.
const root=new URL("../",document.currentScript.src);
const read=new Set(["guides/mobility/example-week.html","guides/run-strong/example-week.html","guides/understanding-macros/index.html","exercise-library/index.html","guides/foundation/example-week.html","guides/athleticism/example-week.html","guides/conditioning/example-week.html","guides/gamer-fit/walkthrough.html","guides/50-plus/example-week.html","app/index.html","app/reading.html"]);
document.addEventListener("click",e=>{const a=e.target.closest("a[href]");if(!a)return;const u=new URL(a.href,location.href);if(u.origin!==root.origin)return;if(!u.pathname.startsWith(root.pathname)){e.preventDefault();return;}const path=u.pathname.slice(root.pathname.length).replace(/\/$/,"/index.html");if(!read.has(path)){e.preventDefault();const n=document.createElement("p");n.setAttribute("role","status");n.textContent="This resource is not part of the reading copy. Return to the app to choose training.";a.after(n);}},true);
})();
