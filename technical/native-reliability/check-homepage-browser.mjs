import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {chromium,firefox,webkit} from "playwright";
const root="homepage-candidate",base="https://bfit-app.trainwithbfit.workers.dev/bfit/app/",manifest=JSON.parse(readFileSync(root+"/app/package-inventory.json")),files=new Map(manifest.entries.map(e=>[e.path,readFileSync(root+"/"+e.path)]));
const mime=p=>p.endsWith(".html")?"text/html":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")||p.endsWith(".webmanifest")?"application/json":p.endsWith(".svg")?"image/svg+xml":"application/octet-stream";
let checks=0;const ck=(v,m)=>{assert(v,m);checks++};
for(const [name,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
 const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block",timezoneId:"America/New_York"});
 let external=0;await c.route("**/*",r=>{const u=r.request().url();if(!u.startsWith(base)){external++;return r.abort();}const p=new URL(u).pathname.slice("/bfit/app/".length),b=files.get(p);return b?r.fulfill({contentType:mime(p),body:b}):r.abort();});
 const p=await c.newPage();p.setDefaultTimeout(8000);
 const goHome=async()=>{await p.getByRole("button",{name:"Home",exact:true}).click();await p.locator(".home-cards").waitFor();};
 await p.goto(base+"app/index.html");await p.locator(".home-cards").waitFor();
 ck(await p.getByRole("heading",{name:"Welcome to BFit",exact:true}).isVisible(),name+" welcome first");
 ck(JSON.stringify(await p.locator("nav.navigation button").allTextContents())===JSON.stringify(["Home","Train","Learn","More"]),name+" four tabs");
 ck(await p.getByRole("button",{name:"Home",exact:true}).getAttribute("aria-current")==="page",name+" home selected");
 ck(await p.getByRole("link",{name:"Find my starting point",exact:true}).getAttribute("href")==="https://vtrackstar.github.io/bfit/start/",name+" established Hub starting path");
 ck((await p.locator(".home-cards").innerText()).includes("Opens the Training Hub"),name+" external destination disclosed");
 ck(!/\b0 recorded|—|0 workouts/.test(await p.locator(".home-cards").innerText()),name+" no empty statistics");
 ck(await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).count()===0,name+" no forced setup");
 for(const width of [320,390,768,1366]){await p.setViewportSize({width,height:844});ck(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+" responsive "+width);ck(await p.locator("nav.navigation button").evaluateAll(bs=>bs.every(b=>b.getBoundingClientRect().height>=44)),name+" nav touch targets "+width);}
 await p.getByRole("button",{name:"View my progress",exact:true}).click();await p.getByRole("heading",{name:"Your progress starts with your first saved workout",exact:true}).waitFor();
 ck(p.url().endsWith("#progress"),name+" old progress route retained");ck(await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).count()===0,name+" progress does not force setup");
 await p.getByRole("button",{name:"Back to Home",exact:true}).click();await p.locator(".home-cards").waitFor();
 await p.getByRole("button",{name:"View today",exact:true}).click();await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).waitFor();
 ck(p.url().endsWith("#today"),name+" Today deep link");ck(await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).isDisabled(),name+" explicit fresh start still required");
 await p.goBack();await p.locator(".home-cards").waitFor();ck(p.url().endsWith("#home"),name+" browser back");
 await p.getByRole("button",{name:"More",exact:true}).click();await p.getByRole("button",{name:"View my progress",exact:true}).waitFor();await p.getByRole("button",{name:"View my progress",exact:true}).click();await p.getByRole("heading",{name:"Your progress starts with your first saved workout",exact:true}).waitFor();
 ck(p.url().endsWith("#progress"),name+" progress accessible from More");
 await p.goto(base+"app/index.html#today");await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).waitFor();
 await p.getByRole("checkbox",{name:/starting fresh/}).check();await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).click();
 await p.getByRole("heading",{name:"Your First Push-Up",exact:true}).waitFor();
 await goHome();ck(await p.getByRole("heading",{name:"Not sure where to start?",exact:true}).isVisible(),name+" initialized empty is still beginner");
 await p.getByRole("button",{name:"View today",exact:true}).click();await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).click();
 await p.locator("#pain").selectOption("no");await p.locator("#height").selectOption("Wall");await p.getByRole("button",{name:"Continue to movement check",exact:true}).click();
 await p.locator("#checkReps").fill("2");await p.locator("#checkResult").selectOption("manageable");await p.getByRole("button",{name:"Record check",exact:true}).click();await p.getByRole("button",{name:"Use this surface",exact:true}).click();
 await p.goto(base+"app/index.html");await p.locator(".home-cards").waitFor();
 ck(await p.getByRole("heading",{name:"Continue your training",exact:true}).isVisible(),name+" real native starting point adapts home");
 await p.goto(base+"app/safety-center.html");await p.locator("#source").selectOption("first-push-up");await p.locator("#report").click();await p.getByRole("heading",{name:"Your First Push-Up",exact:true}).waitFor();
 await p.goto(base+"app/index.html");await p.locator(".home-cards").waitFor();
 ck(await p.getByRole("heading",{name:"Review your safety records",exact:true}).isVisible(),name+" safety outranks continuation");
 ck(await p.getByRole("heading",{name:"Continue your training",exact:true}).count()===0,name+" no continue prompt under concern");
 ck(external===0,name+" no external fetches");await c.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"home, existing deep links, beginner state, actual native setup, safety, navigation and responsive; intercepted no production writes",releaseAdmission:false}));
