// Homepage-only candidate on exact live language release; no deploy.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,existsSync,cpSync} from "node:fs";
import {createHash} from "node:crypto";
import {join,resolve} from "node:path";
import {execFileSync} from "node:child_process";
const [src,out]=process.argv.slice(2),parent="b4602d7d9cf19e91477cb615bb3b4fe20d1ae53e5a9698634d572fadc9b8cf01",manifest="app/package-inventory.json",sha=b=>createHash("sha256").update(b).digest("hex");
assert(src&&out&&resolve(src)!==resolve(out)&&!existsSync(out));
const original=readFileSync(join(src,manifest));assert.equal(sha(original),parent);
const inv=JSON.parse(original),seen=new Set();
for(const e of inv.entries){assert(!seen.has(e.path)&&!e.path.startsWith("/")&&!e.path.split("/").includes(".."));seen.add(e.path);const b=readFileSync(join(src,e.path));assert.equal(b.length,e.bytes);assert.equal(sha(b),e.sha256,e.path);}
assert.equal(seen.size,89);cpSync(src,out,{recursive:true,errorOnExist:true});
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,"Exact anchor: "+a);return s.replace(a,b);};
const shell="app/shell.mjs",html="app/index.html";
let h=readFileSync(join(src,html),"utf8");
h=once(h,'<button data-tab="Today">Today</button>','<button data-tab="Home">Home</button>');
h=once(h,'<button data-tab="Progress">Progress</button>','');
h=once(h,'<h1>Training</h1>','<h1>Welcome to BFit</h1>');
h=once(h,"</head>",`<style id="bfit-home-layout">
.home-intro{margin:0 0 1rem}.home-intro p{margin:.5rem 0}.home-help{border:1px solid var(--border);border-radius:12px;padding:.5rem .75rem;margin:0 0 1rem}.home-help summary{cursor:pointer;min-height:44px;display:list-item;padding:.625rem 0}.home-help ol{padding-inline-start:1.5rem;margin:.5rem 0}.home-help li{margin:.625rem 0}.home-help li p{margin:.25rem 0}.home-help p{overflow-wrap:anywhere}.home-cards{display:grid;gap:.75rem;grid-template-columns:minmax(0,1fr)}.home-cards section{margin:0}.home-cards .home-feature{grid-column:1/-1}.home-cards .action{min-height:48px}.home-cards .home-secondary{background:transparent;color:var(--text);font-weight:600}.home-back{min-height:44px;margin-bottom:.5rem}
@media(min-width:650px){.home-cards{grid-template-columns:repeat(2,minmax(0,1fr))}}
</style></head>`);
let s=readFileSync(join(src,shell),"utf8");
s=once(s,'const tabs=["Today","Train","Progress","Learn","More"];','const tabs=["Home","Today","Train","Progress","Learn","More"];');
s=once(s,'const initialTab=()=>lean?(tabs.find(t=>"#"+t.toLowerCase()===location.hash)||"Today")','const initialTab=()=>lean?(tabs.find(t=>"#"+t.toLowerCase()===location.hash)||"Home")');
const code=`
const homeRoutineKeys=["bfit-glutes-v1","bfit-mobility-draft-v1","bfit.conditioning.public.v1","bfit-50plus-v1","bfit-weekend-warrior-v1"];
function homeHasSavedTraining(){
 if(unavailable)return false;
 if(homeRoutineKeys.some(k=>rows.has(k)))return true;
 return routes.some(r=>{try{const x=JSON.parse(rows.get(r[2])||"null");if(!x)return false;if(r[0]==="first-5k")return !!(x.active||x.pending||x.state?.profile||x.state?.history?.length);if(r[0]==="first-pistol-squat")return true;return !!(x.profile||x.history?.length);}catch{return false;}});
}
function drawHome(){
 screen.replaceChildren();markTab();
 const hasTraining=homeHasSavedTraining(),intro=el("div");intro.className="home-intro";
 intro.append(el("h1",hasTraining?"Welcome back to BFit":"Welcome to BFit"),el("p","Find your starting point, build your routine and make progress at your own pace."));screen.append(intro);
 const help=el("details");help.className="home-help";help.append(el("summary","How to use BFit"));
 const steps=el("ol");
 for(const [title,description] of [
  ["Find your starting point","Choose training that fits your goals and experience. You can also read a guide before choosing a routine."],
  ["Follow your routine","Open your guide and follow its workout instructions at a comfortable starting level."],
  ["Record what you did","Save your actual workouts and how they felt. Wait for the guide to confirm your save before leaving."],
  ["Review your progress","Look back at your saved entries and follow your guide's next steps."]
 ]){const item=el("li");item.append(el("strong",title),el("p",description));steps.append(item);}
 help.append(steps,el("p","No account is needed. Workouts are saved in this browser, not online. Keep a copy of your saved records from More."));screen.append(help);
 const group=el("div");group.className="home-cards";screen.append(group);
 const homeCard=(title,description,featured=false)=>{const q=el("section");if(featured)q.className="home-feature";q.append(el("h2",title),el("p",description));group.append(q);return q;};
 // Surface existing record checks and safety pauses first. No independent
 // readiness logic, progression decision, or training recommendation.
 let concern=false;
 if(!unavailable){try{concern=[...routes.map(r=>r[0]),...routineRoutes.map(r=>r[0])].some(id=>{const q=safety(id);return !q.ok||q.blocked;});}catch{concern=true;}}
 if(unavailable&&storageState!=="missing"){const q=homeCard("Check your saved workouts","I couldn't confirm your saved workouts. Keep your existing records and check them before starting again.",true);q.classList.add("warning");action(q,"Check saved workouts",()=>navigate("Today"));}
 else if(concern){const q=homeCard("Review your safety records","A training concern needs checking. Keep affected training paused and follow the guidance in the guide where you reported it.",true);q.classList.add("warning");external(q,"Review safety records","./safety-center.html");}
 else if(hasTraining){const q=homeCard("Continue your training","Return to a routine you've started, or review your next step in its guide.",true);action(q,"Open today's training",()=>navigate("Today"));}
 else{const q=homeCard("Not sure where to start?","I'll help you find training that fits your goals, experience and schedule.",true);external(q,"Find my starting point","https://vtrackstar.github.io/bfit/start/");q.append(el("p","Opens the Training Hub. You can also explore training or learn right here."));}
 const today=homeCard("Today",concern||unavailable&&storageState!=="missing"?"Check your saved workouts and safety instructions before training.":hasTraining?"Review your next workout or recovery check in your guide.":"Choose what you want to work on when you're ready.");action(today,"View today",()=>navigate("Today"),true);
 const progress=homeCard("My progress",hasTraining?"Look back at the training you've saved and see how far you've come.":"Learn how to keep track of your training as you get started.");action(progress,"View my progress",()=>navigate("Progress"),true);
 const train=homeCard("Explore training","Find workouts and routines that fit your goals.");action(train,"Explore training",()=>navigate("Train"),true);
 const learn=homeCard("Learn","Understand what you're doing and why.");action(learn,"Explore learning guides",()=>navigate("Learn"),true);
 const paid=homeCard("Personalized training · Coming to the app","The free training guides and interactive routines are available now. I'm working on bringing purchased programs and individual coaching into the app.",true);
 paid.append(el("p","For now, explore programs and coaching options on the BFit services site. Purchases and delivery are separate from this app."));
 external(paid,"Explore personalized training","https://bfittraining.tiiny.site/");
}
`;
s=once(s,'function draw(){screen.replaceChildren(el("h1",selected));markTab();',code+'\nfunction draw(){if(lean&&selected==="Home"){drawHome();return;}screen.replaceChildren(el("h1",selected));markTab();\n if(lean&&(selected==="Today"||selected==="Progress")){const back=el("button","Back to Home");back.type="button";back.className="home-back";back.onclick=()=>navigate("Home");screen.append(back);}\n if(lean&&selected==="Progress"&&unavailable&&storageState==="missing"){const q=card("Your progress starts with your first saved workout","Choose a training guide when you are ready. Your saved entries will appear here as you train.");action(q,"Explore training",()=>navigate("Train"));action(q,"Check a previously saved file",()=>navigate("More"),true);return;}');
s=once(s,'if(lean)s.append(el("p","There are no saved workouts in this browser. You may be new here, or your previous records may be on another device or have been lost. Only start fresh if you mean to."));','if(lean){s.append(el("p","To follow and record workouts here, first choose to save them in this browser. You can read the guides without doing this."));s.append(el("p","There are no saved workouts in this browser. You may be new here, or your previous records may be on another device or have been lost. Only start fresh if you mean to."));}');
s=once(s,'if(lean&&selected==="More"){','if(lean&&selected==="More"){\n  const historyCard=card("My progress","Review the training you have saved on this device.");action(historyCard,"View my progress",()=>navigate("Progress"));\n  card("Accounts and saving across devices · Coming soon","No account is needed for the free app. For now, your workouts stay in this browser. Saving across devices is not available yet.");');
s=once(s,'for(const r of routes){const rec=record(r);card(r[1],rec.count===null?rec.summary:rec.count+" recorded session"+(rec.count===1?"":"s")+" · "+rec.summary);}',`if(lean&&!homeHasSavedTraining())card("Your progress starts with your first saved workout","Open a guide below to see its own progress and saved entries. This overview does not yet combine every routine.");
  for(const r of routes){const rec=record(r),q=card(r[1],!rec.count?rec.summary:rec.count+" recorded session"+(rec.count===1?"":"s")+" · "+rec.summary);routeLink(q,r);}
  if(lean)for(const [id,title,path] of routineRoutes){const q=card(title,"Open this routine to review your saved entries.");external(q,"Open "+title,"../"+path);}`);
writeFileSync(join(out,html),h);writeFileSync(join(out,shell),s);execFileSync(process.execPath,["--check",join(out,shell)],{stdio:"inherit"});
const changed=[html,shell],entries=inv.entries.map(e=>{const b=readFileSync(join(out,e.path)),next={...e,bytes:b.length,sha256:sha(b)};if(!changed.includes(e.path))assert.deepEqual(next,e);return next;});
const stats={files:entries.length,bytes:entries.reduce((n,e)=>n+e.bytes,0)};
const raw=JSON.stringify({...inv,scope:"homepage-only guest beta candidate; not deployment approval",releaseAdmission:false,stats,entries},null,2);writeFileSync(join(out,manifest),raw);
console.log(JSON.stringify({parent,seal:sha(raw),changed,stats,deploy:false}));
