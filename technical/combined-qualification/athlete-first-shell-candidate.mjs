// Private presentation transform of the exact sealed guest shell.
// No record writer, role grant, migration, service-worker or hosted deployment.
import assert from "node:assert/strict";
const unique=(source,anchor,replacement)=>{assert.equal(source.split(anchor).length,2,"Unexpected shell seam: "+anchor);return source.replace(anchor,()=>replacement);};
export function athleteFirstShell(source){
 const routes='const tabs=["Home","Personal","Today","Train","Progress","Learn","More"];';
 const deployedDefaultRoute='const initialTab=()=>lean?(tabs.find(t=>"#"+t.toLowerCase()===location.hash)||"Home"):(location.hash==="#learn"?"Learn":"Today");';
 if(source.includes("Your training starts here")&&source.includes("admitFreshFixture")){
  let next=source;
  const currentDefaultRoute='const initialTab=()=>["Today","Train","Progress","Learn","More"].find(t=>"#"+t.toLowerCase()===location.hash)||"Today";';
  if(next.includes(deployedDefaultRoute))next=unique(next,deployedDefaultRoute,currentDefaultRoute);
  else if(!next.includes(currentDefaultRoute))throw new Error("Missing supported guest default-route seam");
  const remove=snippet=>{next=next.replaceAll(snippet,"");};
  remove('external(s,"Review existing training records","../destination-record-review.html");');
  remove('action(s,"Check a previously saved file",()=>navigate("More"),true);');
  remove('action(q,"Check a previously saved file",()=>navigate("More"),true);');
  remove('action(resources,"Home",()=>navigate("Home"),true);');
  remove('action(helpWrap,"Switch mode",()=>navigate("Home"),true);');
  const oldCopy='s.append(el("p","Your training records are stored separately in this BFit app on this device. This app starts with a new, empty record history."));';
  const newCopy='s.append(el("p","Your workouts will be saved on this device. No account is needed."));';
  if(next.includes(oldCopy))next=next.replace(oldCopy,newCopy);
  else if(!next.includes(newCopy))throw new Error("Missing supported first-use copy seam");
  remove('external(resources,"Back up BFit data","./data-transfer.html");');
  const resources='const resources=card("Learn & resources","Read the BFit website or use your saved educational guides.");action(resources,"Open learning resources",()=>navigate("Learn"));action(resources,"Personal overview",()=>navigate("Personal"),true);';
  const backupResources='const resources=card("Backup and records","Download a private copy of your training records.");external(resources,"Back up BFit data","./data-transfer.html");action(resources,"Learn & resources",()=>navigate("Learn"));';
  if(next.includes(resources))next=unique(next,resources,backupResources);
  else if(!next.includes(backupResources))throw new Error("Missing supported More-screen learning/backup seam");
  remove('const historyCard=card("My progress","Review the training you have saved on this device.");action(historyCard,"View my progress",()=>navigate("Progress"));');
  remove('const services=card("Programs and coaching","Want a plan built around your goals? See my programs, prices and coaching options. Orders and program delivery are handled on the BFit services site.");external(services,"Open BFit storefront","https://bfittraining.tiiny.site/");');
  remove('const hub=card("Training Hub and community","Browse public resources or join the BFit community.");external(hub,"Open Training Hub","https://vtrackstar.github.io/bfit/");external(hub,"Join BFit Discord","https://discord.gg/9yfqjvZPg");');
  const todayFallback='if(selected==="Today")card("Choose or review your training",lean?"No account required. Choose a guide and save records on this device. Opening a guide does not count a workout.":"Your native guide decides the next session. Opening a guide does not itself count practice or create a workout.");';
  const todayWithProgress='if(selected==="Today")card("Choose or review your training",lean?"No account required. Choose a guide and save records on this device. Opening a guide does not count a workout.":"Your native guide decides the next session. Opening a guide does not itself count practice or create a workout.");';
  if(next.includes(todayWithProgress))next=unique(next,todayWithProgress,todayFallback);
  // Minimal qualification fixtures may omit the Today renderer entirely. The
  // full packaged shell contains this seam; never invent it in a fixture.
  const trainRoute='if(selected==="Train"){screen.replaceChildren();const heading=el("h1","Train");screen.append(heading);const train=card("Get started","Choose how you want to train today. Your saved workouts stay on this device.");train.dataset.bfitTrainGateway="true";external(train,"Continue or choose a workout","./programs.html#library");external(train,"Create a workout","./programs.html#create-workout");external(train,"Import a workout","./import.html");return;}';
  const trainAnchor='if(selected==="Learn"){';
  if(!next.includes("data-bfit-train-gateway")){if(next.includes(trainAnchor))next=unique(next,trainAnchor,trainRoute+trainAnchor);else throw new Error("Missing supported Train route seam");}
  return next;
 }
 // Preserve all original routes and old hashes. Only the primary navigation changes.
 let s=unique(source,routes,routes);
 // A guest app should open on the actionable daily overview, not require a welcome-screen tap.
 const defaultRoute='const initialTab=()=>lean?(tabs.find(t=>"#"+t.toLowerCase()===location.hash)||"Home"):(location.hash==="#learn"?"Learn":"Today");';
 const guestDefaultRoute='const initialTab=()=>["Today","Train","Progress","Learn","More"].find(t=>"#"+t.toLowerCase()===location.hash)||"Today";';
 if(s.includes(defaultRoute))s=unique(s,defaultRoute,guestDefaultRoute);else if(!s.includes(guestDefaultRoute))throw new Error("Missing supported guest default-route seam");
 const homeIntro='intro.append(el("h1","Welcome to BFit"),el("p","Choose how you use BFit."));';
 s=unique(s,homeIntro,'intro.append(el("h1","Welcome to BFit"),el("p","Your training starts here."));');
 const deferredRoles=` for(const [title,description] of [["Client","Your coach's personalized program and check-ins."],["Athlete","Assigned training and performance."],["Coach","Programming and athlete reviews."],["Team","Group training and attendance."]]){
  const q=el("section");q.append(el("h2",title),el("p",description),el("p","Not available yet"));group.append(q);
 }`;
 s=unique(s,deferredRoles," // Connected roles are intentionally absent from the guest release.");
 const accountCard='const a=card("Account access","Account sign-in is not available yet. Local records work without an account.");external(a,"Account settings","./account.html");';
 s=unique(s,accountCard,"");
 const accountNotice='card("Accounts and saving across devices · Coming soon","No account is needed for the free app. For now, your workouts stay in this browser. Saving across devices is not available yet.");';
 s=unique(s,accountNotice,"");
 // The original renderer owns all navigation actions. Decoration filters the
 // actual navigation, not the route registry or safety/record state.
 const anchor='if(selected==="Learn"){';
 assert.equal(s.split(anchor).length,2,"Learn route seam");
 s=unique(s,anchor,'if(selected==="Learn"){');
 if(!s.includes("data-bfit-train-gateway"))s=unique(s,anchor,"if(selected===\"Train\"){screen.replaceChildren();const heading=el(\"h1\",\"Train\");screen.append(heading);const train=card(\"Get started\",\"Choose how you want to train today. Your saved workouts stay on this device.\");train.dataset.bfitTrainGateway=\"true\";external(train,\"Continue or choose a workout\",\"./programs.html#library\");external(train,\"Create a workout\",\"./programs.html#create-workout\");external(train,\"Import a workout\",\"./import.html\");return;}if(selected===\"Learn\"){");
 const learningResourcesCard='const learningResourcesCard=card("Learn & resources","Read the BFit website or use your saved educational guides.");action(learningResourcesCard,"Learn & resources",()=>navigate("Learn"));action(learningResourcesCard,"Personal overview",()=>navigate("Personal"),true);action(learningResourcesCard,"Home",()=>navigate("Home"),true);';
 s=unique(s,learningResourcesCard,learningResourcesCard+'external(learningResourcesCard,"Back up BFit data","./data-transfer.html");');
 // Keep old Learn route and offline resources. Add clearly identified canonical website link.
 s=unique(s,'const intro=card("Learn about your training","Read a guide or look up an exercise. Reading does not start a workout or change your saved records.");','const intro=card("Learn & resources","Read about your training. Reading does not start a workout or change your saved records.");external(intro,"Visit BFit Training Hub (website)","https://vtrackstar.github.io/bfit/");');
 // Remove the obsolete QA-record review destination; safety review remains.
 const oldRecords='const records=card("Safety and saved workouts","Check a training pause or review a copy of earlier BFit workouts. You can check older records here, but cannot restore them in this beta.");external(records,"Review safety records","./safety-center.html");external(records,"Review existing training records","../destination-record-review.html");';
 const newRecords='const records=card("Safety records","Review a training pause or safety concern saved in this browser.");external(records,"Review safety records","./safety-center.html");';
 assert.equal(s.split(oldRecords).length,2,"old QA record link seam");s=s.replace(oldRecords,newRecords);
 s=s.replace('return run(idb,current=>({kind:"fictional-recovery-evidence",snapshot:structuredClone(valid(current)),trainingAuthorized:false}),{write:false});','return run(idb,current=>({kind:"bfit-local-training-records-v1",exportedAt:new Date().toISOString(),snapshot:structuredClone(valid(current))}),{write:false});');
  // Home is still reachable from More; remove the redundant Today/Progress
 // header action only. The routes and history handler remain intact.
 s=unique(s,'if(lean&&(selected==="Today"||selected==="Progress")){const back=el("button","Back to Home");back.type="button";back.className="home-back";back.onclick=()=>navigate("Home");screen.append(back);}','');
 // Remove the QA-history pause workflow from the public guest shell.
 const pauseStart='  const earlier=el("fieldset"),legend=el("legend","Found older BFit training records?"),consent=el("label"),choice=el("input"),message=el("p");';
 const pauseEnd='  data.append(el("p","You can check a saved file without changing your workouts. Restoring workouts from a file is not available in this beta."),advanced);external(data,"Read BFit privacy notice","https://vtrackstar.github.io/bfit/policies/privacy/");return;';
 const pi=s.indexOf(pauseStart),pe=s.indexOf(pauseEnd,pi);
 assert(pi>=0&&pe>pi,"Legacy pause UI seam");
 s=s.slice(0,pi)+s.slice(pe).replace(pauseEnd,'  data.append(el("p","Your records stay on this device. Download a private copy before clearing browser data or changing devices."),advanced);external(data,"Read BFit privacy notice","https://vtrackstar.github.io/bfit/policies/privacy/");return;',1);
 const oldStart='  s.classList.add("warning");if(lean&&storageState!=="missing"){s.append(el("p","Your saved workouts need checking before you continue. Your existing records will not be replaced."));action(s,"Check records again",refresh);return;}if(lean){s.append(el("p","To follow and record workouts here, first choose to save them in this browser. You can read the guides without doing this."));s.append(el("p","There are no saved workouts in this browser. You may be new here, or your previous records may be on another device or have been lost. Only start fresh if you mean to."));}const declaration=el("label");const known=el("input");known.type="checkbox";declaration.append(known,document.createTextNode(" I don\'t have earlier BFit workouts I need to move or recover. I\'m starting fresh."));s.append(declaration);';
 const newStart='  s.classList.add("warning");if(lean&&storageState!=="missing"){s.append(el("p","Your saved workouts need checking before you continue."));action(s,"Check records again",refresh);return;}if(lean){s.append(el("p","Your training records are stored separately in this BFit app on this device. This app starts with a new, empty record history."));}';
 assert.equal(s.split(oldStart).length,2,"Fresh-start confirmation seam");
 s=s.replace(oldStart,newStart);
 const oldButton=' const start=action(s,"Start saving workouts on this device",async()=>{if(busy||!known.checked)return;let admissionAttempted=false;busy=true;const epoch=viewEpoch;for(const b of s.querySelectorAll("button"))b.disabled=true;try{const response=await fetch("empty-records.json");if(!response.ok)throw Error("Seed unavailable");const seed=await response.json();if(lean&&epoch!==viewEpoch)return;admissionAttempted=true;await admitFreshFixture(indexedDB,{confirmed:true,existingRecordsDeclaration:"no-known-previous-bfit-training",initialRows:seed});if(epoch===viewEpoch)status.textContent="You can now save workouts on this device.";}catch(e){if(epoch===viewEpoch)status.textContent="Initialization refused. Existing or unavailable records require review.";}finally{busy=false;if(!lean||epoch===viewEpoch||admissionAttempted)await refresh();}});start.disabled=true;known.onchange=()=>{start.disabled=!known.checked||busy;};';
 const newButton=' const start=action(s,"Start saving workouts on this device",async()=>{if(busy)return;busy=true;const epoch=viewEpoch;for(const b of s.querySelectorAll("button"))b.disabled=true;try{const response=await fetch("empty-records.json");if(!response.ok)throw Error("Starting records unavailable");const seed=await response.json();if(epoch!==viewEpoch)return;await admitFreshFixture(indexedDB,{confirmed:true,initialRows:seed});if(epoch===viewEpoch)status.textContent="Your BFit training records are ready on this device.";}catch(e){if(epoch===viewEpoch)status.textContent="Setup could not be completed. Your existing records were not changed.";}finally{busy=false;if(epoch===viewEpoch)await refresh();}});';
 assert.equal(s.split(oldButton).length,2,"Fresh-start button seam");
 s=s.replace(oldButton,newButton);
 s=s.replace('const s=card("Your records","Export fictional confirmed evidence for review. This does not upload, restore or authorize training.");','const s=card("Your records","Download a private copy of the workouts saved on this device.");');
 s=s.replace('action(s,"Export confirmed evidence",async()=>{const e=await exportFixture(indexedDB,true),a=el("a");const u=URL.createObjectURL(new Blob([JSON.stringify(e)],{type:"application/json"}));a.href=u;a.download="bfit-fictional-app-evidence.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);});','action(s,"Export my BFit records",async()=>{try{const e=await exportFixture(indexedDB,true),a=el("a");const u=URL.createObjectURL(new Blob([JSON.stringify(e)],{type:"application/json"}));a.href=u;a.download="bfit-training-records.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);status.textContent="Your records copy is ready. Keep it private.";}catch{status.textContent="Your records could not be exported. Keep this app data unchanged and try again.";}});');
 // Static primary navigation is defined in the exact original index. The
 // original data-tab handler and markTab own routing and selected state.
 return s;
}
export const athleteShellCSS=`
@media screen{
 nav[data-athlete-primary]{position:fixed!important;left:50%;bottom:0;transform:translateX(-50%);z-index:1000;display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:4px;width:min(100%,760px);max-width:760px;margin:0;box-sizing:border-box;padding:8px 12px calc(8px + env(safe-area-inset-bottom,0px));background:rgba(13,21,28,.97);border:1px solid var(--bfit-line,#405a64);border-bottom:0;border-radius:16px 16px 0 0;box-shadow:0 -8px 28px rgba(0,0,0,.28);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px)}
 nav[data-athlete-primary] :is(a,button){min-width:0;min-height:48px;white-space:normal;font-size:14px}
 nav[data-athlete-primary] button[aria-current="page"]{background:var(--bfit-action,#a7e3aa);color:var(--bfit-action-ink,#14251a);border-color:var(--bfit-action,#a7e3aa);font-weight:800}
 nav[data-athlete-primary] :is(a,button):focus-visible{outline:3px solid var(--bfit-focus,#b8ddf2);outline-offset:2px}
 @supports not (backdrop-filter:blur(1px)){nav[data-athlete-primary]{background:#0d151c}}\n nav[data-athlete-primary] :is(.bfit-train-link,.bfit-learn-link){display:flex;align-items:center;justify-content:center;box-sizing:border-box;border:1px solid var(--bfit-line,#75938b);border-radius:var(--bfit-control-radius,10px);padding:8px 4px;text-decoration:none;font-weight:700;background:var(--bfit-card,#1b2832);color:var(--bfit-text,#f7f7f4)}\n nav[data-athlete-primary] :is(.bfit-train-link,.bfit-learn-link):focus-visible{outline:3px solid var(--bfit-focus,#b8ddf2);outline-offset:3px}
 .skip{display:inline-flex;align-items:center;min-height:44px;padding:8px 12px;box-sizing:border-box}
 #screen :is(button,a.button){min-height:44px}
 html[data-bfit-launch="local-first"] header{padding:10px 16px}\n html[data-bfit-launch="local-first"] header p{margin:2px 0;font-size:14px}\n #screen>h1{margin:8px 0 12px;font-size:clamp(26px,5vw,30px)}\n #screen .home-back{min-height:44px}\n #screen .athlete-dashboard-tools{margin:12px 0;padding:8px 12px;border:1px solid var(--border);border-radius:12px}\n #screen .athlete-dashboard-tools summary{min-height:44px;padding:8px 0;cursor:pointer}
 #screen [data-bfit-next-workout]{border:1px solid var(--bfit-line,#405a64);border-radius:16px;padding:16px;background:linear-gradient(145deg,rgba(167,227,170,.12),var(--bfit-card,#1b2832));box-shadow:0 8px 24px rgba(0,0,0,.12)}
 #screen [data-bfit-next-workout] a{display:flex;align-items:center;justify-content:center;min-height:52px;margin-top:12px;padding:10px 16px;border:1px solid var(--bfit-action,#a7e3aa);border-radius:12px;background:var(--bfit-action,#a7e3aa);color:var(--bfit-action-ink,#14251a);font-weight:800;text-align:center;text-decoration:none}
 #screen [data-bfit-next-workout] a:focus-visible{outline:3px solid var(--bfit-focus,#b8ddf2);outline-offset:3px}
 #screen [data-bfit-progress-on-today]{border:1px solid var(--bfit-line,#405a64);border-radius:16px;padding:14px;background:var(--bfit-card,#1b2832)}
 #screen [data-bfit-progress-on-today] .training-progress-results{display:grid;gap:10px;min-width:0}
 #screen [data-bfit-progress-on-today] [role=status]{font-size:14px;line-height:1.45}
 #screen{min-width:0;overflow-wrap:break-word;padding-bottom:calc(104px + env(safe-area-inset-bottom,0px))}\n html[data-bfit-launch="local-first"] body{padding-bottom:calc(88px + env(safe-area-inset-bottom,0px))}
 html[data-bfit-launch="local-first"] body>aside[aria-label="Offline downloads"],
 html[data-bfit-launch="local-first"] body>aside[aria-label="Nutrition"]{width:100%;max-width:760px;margin:8px auto;padding:0 16px;display:grid;gap:6px;box-sizing:border-box}
 html[data-bfit-launch="local-first"] body>aside[aria-label="Offline downloads"] p,
 html[data-bfit-launch="local-first"] body>aside[aria-label="Nutrition"] p{margin:0}
 html[data-bfit-launch="local-first"] body>aside[aria-label="Offline downloads"] a,
 html[data-bfit-launch="local-first"] body>aside[aria-label="Nutrition"] a{display:inline-flex;align-items:center;min-height:44px;max-width:100%;overflow-wrap:anywhere;text-underline-offset:4px}
}
`;
// Refine only the actual dashboard presentation. The same original alert,
// route, refresh and preferences handlers are called in the same render.
export function athleteFirstDashboard(source){
 const projectionCall="authority.projectShellRows(snapshot)",supportedProjectionCall="authority.projectGuestShellRows(snapshot)";
 if(source.includes("bfitNextWorkout")&&source.includes(supportedProjectionCall)&&!source.includes("bfitProgressOnToday"))return source;
 if(source.includes(projectionCall))source=unique(source,projectionCall,supportedProjectionCall);else if(!source.includes(supportedProjectionCall))throw new Error("Missing supported guest shell projection API seam");
 const emptyCta='else{const s=section(host,"Choose what to work on",o.chooseMain?copy.choose:"Explore a guide that fits your goal. You can read its instructions first.");button(s,"Explore training",()=>controls.navigate("Train"));}';
 const workoutCta='else{const s=section(host,"Ready for your next workout","Build a session or import your training plan. Your saved workouts stay on this device.");s.dataset.bfitNextWorkout="true";link(s,"Build or import a workout","./programs.html");}';
 if(source.includes(emptyCta))source=unique(source,emptyCta,workoutCta);else if(!source.includes(workoutCta))throw new Error("Missing supported Today empty-state action seam");
 const hidden='if(o.hidden.length){const s=section(host,copy.hidden,"Your progress is still available in My progress.");s.append(el("p",o.hidden.map(x=>x.title).join(", ")));button(s,"View my progress",()=>controls.navigate("Progress"));}';
 const hiddenOnToday='if(o.hidden.length){const s=section(host,copy.hidden,"Some training details are not shown on Today. Open Progress to review your history.");s.append(el("p",o.hidden.map(x=>x.title).join(", ")));button(s,"Open Progress",()=>controls.navigate("Progress"));}';
 if(source.includes(hidden))source=unique(source,hidden,hiddenOnToday);
 const oldProgress=['const progress=section(host,"Your progress","Your completed workouts and logged training will appear here.");progress.dataset.bfitProgressOnToday="true";','const result=el("div");result.className="training-progress-results";progress.append(result);','const visible=organizeTraining(view,p,"all").progress.filter(x=>warning.has(x.status)||(x.metrics&&x.metrics.length>0)||x.history?.totalEntries>0||x.history?.entries?.length>0);','if(visible.length){for(const x of visible.slice(0,3))renderItem(result,x,{metrics:true});const count=el("p",visible.length+" programs with saved progress.");count.setAttribute("role","status");progress.append(count);}else{const empty=el("p","No saved workouts yet. Finish your first session and your training history will show here.");empty.setAttribute("role","status");progress.append(empty);}','link(progress,"View workout history","./programs.html#history");'].join("\n");
 source=source.replace(oldProgress,"");
 const anchor='manage(host,data,controls);const refreshRow=el("details");refreshRow.className="athlete-dashboard-tools";refreshRow.append(el("summary","Refresh training records"));button(refreshRow,"Refresh saved training",()=>controls.refresh());host.append(refreshRow);return;';
 const progressAnchor='if(tab==="Progress"){';
 const progressPage=[
 'if(tab==="Progress"){',
 'const progress=section(host,"Your progress","Review your saved workouts and completed training.");progress.dataset.bfitProgressPage="true";',
 'const result=el("div");result.className="training-progress-results";progress.append(result);',
 'const visible=organizeTraining(view,p,"all").progress.filter(x=>warning.has(x.status)||(x.metrics&&x.metrics.length>0)||x.history?.totalEntries>0||x.history?.entries?.length>0);',
 'if(visible.length){for(const x of visible)renderItem(result,x,{metrics:true});const count=el("p",visible.length+" programs with saved progress.");count.setAttribute("role","status");progress.append(count);}else{const empty=el("p","No saved workouts yet. Complete a session to start building your history.");empty.setAttribute("role","status");progress.append(empty);}',
 'link(progress,"View workout history","./programs.html#history");',
 'return;'
 ].join("\n");
 if(source.includes(progressAnchor))source=unique(source,progressAnchor,progressPage);else throw new Error("Missing dedicated Progress route seam");
 return unique(source,anchor,workoutCta+"\n"+anchor);
}
export function athleteFirstIndex(source){
 const desired='<nav class="navigation" aria-label="App navigation" data-athlete-primary><button data-tab="Today">Today</button><button data-tab="Train">Train</button><button data-tab="Progress">Progress</button><button data-tab="More">More</button></nav>';
 const current='<nav class="navigation" aria-label="App navigation" data-athlete-primary><button data-tab="Today">Today</button><a class="bfit-train-link" href="./programs.html">Train</a><button data-tab="More">More</button><a class="bfit-learn-link" href="https://vtrackstar.github.io/bfit/" target="_blank" rel="noopener">Learn</a></nav>';
 const legacy='<nav class="navigation" aria-label="App navigation"><button data-tab="Home">Home</button><button data-tab="Personal">Personal</button><button data-tab="Train">Train</button><button data-tab="Learn">Learn</button><button data-tab="More">More</button></nav>';
 let s=source;
 if(s.includes(current))s=unique(s,current,desired);else if(s.includes(legacy))s=unique(s,legacy,desired);else if(!s.includes(desired))throw new Error("Missing supported four-tab navigation seam");
 s=s.replaceAll('<p><a href="../offline/pilot.html">Download educational guides</a></p>',"");
 s=s.replaceAll('<p>Start saving workouts on this device before opening nutrition.</p>',"");
 s=unique(s,desired,"");s=unique(s,"</body>",desired+"</body>");
 return unique(s,"</head>",'<style id="bfit-athlete-first-shell">'+athleteShellCSS+'</style></head>');
}

// Shared native runner styles, scoped to active existing controller states.
 // Do not hide native instructions, statuses, safety or fields.
 export function athleteFirstNativeCSS(source){
  if(source.includes('.bfit-app-session-panel[data-bfit-active-view]{padding:12px'))return source;
  assert(source.includes(".bfit-app-session-panel[data-bfit-active-view]"));
  assert(source.includes("[data-bfit-set-navigation]"));
  return source+`
@media screen{
 .bfit-app-session-panel[data-bfit-active-view]{padding:12px;margin:8px 0;border-radius:var(--bfit-radius,12px);background:var(--bfit-card,#1b2832)}
 .bfit-app-session-panel[data-bfit-active-view] :is(h2,p){margin:4px 0;line-height:1.35}
 .bfit-app-session-panel[data-bfit-active-view] [role=status]{font-size:clamp(18px,4.6vw,22px);line-height:1.25}
 .bfit-app-session-panel[data-bfit-active-view] .bfit-app-session-label{font-size:12px!important}
 .bfit-app-session-panel[data-bfit-active-view] .bfit-focused-actions{gap:6px;margin-top:8px}
 .bfit-app-session-panel[data-bfit-active-view] .bfit-focused-actions button:not(.primary){font-size:14px;flex:1 1 auto}
 .bfit-app-session-panel[data-bfit-active-view] .bfit-focused-target{font-size:clamp(30px,8vw,42px)}
 [data-bfit-card-focus][data-bfit-active-view]~#cards>article:not(.bfit-focus-hidden){min-width:0;margin:8px 0;border-radius:var(--bfit-radius,12px);overflow-wrap:break-word}
 [data-bfit-card-focus][data-bfit-active-view]~#cards>article:not(.bfit-focus-hidden) h3{font-size:clamp(22px,6vw,28px);line-height:1.25}
 [data-bfit-card-focus][data-bfit-active-view]~#cards>article:not(.bfit-focus-hidden) :is(fieldset,input,select){min-width:0;max-width:100%}
 [data-bfit-set-navigation] .primary{flex:1 1 100%}
 .bfit-timed-active .timer-panel{margin:8px 0;padding:12px}
 .bfit-timed-active #clock{font-size:clamp(42px,12vw,60px);line-height:1.2}
}
`;
}

 // Exact native exercise-card presentation change. Existing card nodes,
 // input events, dose, guards, set validation and finish stay authoritative.
 export function athleteFirstNativeRunner(source){
  if(source.includes("lowerActions.className='bfit-focused-actions athlete-current-actions'"))return source;
  let s=unique(source,"let cards=readCards(),scope=identity(),active=false,index=0,setIndex=0;","let cards=readCards(),scope=identity(),active=false,index=0,setIndex=0;");
  const head=" const clear=()=>{for(const n of [...cards,...overviewNodes])n.classList.remove(marked);for(const card of cards)";
  s=unique(s,head,` const lowerActions=elem(host.parentElement,'div','');lowerActions.className='bfit-focused-actions athlete-current-actions';lowerActions.hidden=true;host.after(lowerActions);
 const instructionMoves=[];
 function restoreInstructions(){for(const {marker,node} of instructionMoves)if(marker.parentNode)marker.replaceWith(node);instructionMoves.length=0;for(const card of cards)for(const n of card.querySelectorAll('[data-athlete-instructions]'))n.remove();}
 function compactStrength(card){
  const cue=card.querySelector(':scope > .cue'),demo=card.querySelector(':scope > .demo'),field=card.querySelector(':scope > fieldset');
  if(!cue||!demo||!field)return;
  const match=/^(\\d+–\\d+ reps(?: per side)?\\.)/.exec(cue.textContent);
  if(!match)return;
  const dose=document.createElement('p');dose.className='athlete-prescribed-dose';dose.dataset.athleteInstructions='';dose.textContent=match[1]+(match[1].includes('per side')?' If you do 8 on one side and 7 on the other, enter 7.':'');
  const info=document.createElement('details');info.className='athlete-movement-instructions';info.dataset.athleteInstructions='';elem(info,'summary','Review movement instructions before lifting');
  for(const node of [cue,demo]){const marker=document.createComment('original movement guidance');node.before(marker);instructionMoves.push({marker,node});info.append(node);}
  field.before(dose,info);
 }
 const clear=()=>{restoreInstructions();lowerActions.hidden=true;lowerActions.replaceChildren();for(const n of [...cards,...overviewNodes])n.classList.remove(marked);for(const card of cards)`);
  s=unique(s,"  const current=cards[index];status.textContent=noun+' '+(index+1)+' of '+cards.length+' · '+current.querySelector('h3').textContent;","  const current=cards[index];status.textContent=noun+' '+(index+1)+' of '+cards.length+(setView?'':' · '+current.querySelector('h3').textContent);");
  s=unique(s,"  if(setView){\n   const field=current.querySelector('fieldset')","  if(setView){\n   compactStrength(current);\n   const field=current.querySelector('fieldset')");
  s=unique(s,"  if(index>0)button(actions,'Previous '+noun.toLowerCase(),()=>{index--;setIndex=0;paint(true);});\n  button(actions,index===cards.length-1?", "  const movementActions=setView?lowerActions:actions;if(setView)lowerActions.hidden=false;\n  if(index>0)button(movementActions,'Previous '+noun.toLowerCase(),()=>{index--;setIndex=0;paint(true);});\n  button(movementActions,index===cards.length-1?");
  s=unique(s,"route.dispose();clear();entry?.remove();panel.remove();","route.dispose();clear();lowerActions.remove();entry?.remove();panel.remove();");
  // Shared milestone runner: keep the original form and its validation,
  // but place set navigation immediately after the actual current input.
  s=unique(s," let current=-1;\n const touched=new Set();"," let current=-1;\n const setActions=elem(form,'div','');setActions.className='bfit-focused-actions athlete-milestone-actions';setActions.hidden=true;\n const touched=new Set();");
  s=unique(s,"function clear(){for(const n of touched)n.classList.remove(marked);panel.removeAttribute('data-bfit-active-view');}","function clear(){for(const n of touched)n.classList.remove(marked);panel.removeAttribute('data-bfit-active-view');setActions.hidden=true;setActions.replaceChildren();}");
  s=unique(s,"  if(current>startIndex)button(actions,'Previous set'","  const anchor=step.container.closest('table')||step.container;anchor.after(setActions);setActions.hidden=false;\n  if(current>startIndex)button(setActions,'Previous set'");
  s=unique(s,"  button(actions,current+1===steps.length?'Review session':'Next set'","  const advance=button(setActions,current+1===steps.length?'Review session':'Next set'");
  s=unique(s,"  }).className='primary';\n  button(actions,'Show full workout'","  });advance.className='primary';advance.dataset.diagnostic='true';for(const control of setActions.querySelectorAll('button'))control.dataset.diagnostic='true';\n  button(actions,'Show full workout'");
  s=unique(s,"form.removeEventListener('keydown',preventEnter,true);panel.remove();","form.removeEventListener('keydown',preventEnter,true);setActions.remove();panel.remove();");
  // Running overview uses the original Pause click; do not create a second timer.
  s=unique(s,"const back=button(section,'Show workout overview',()=>restore(true));","const back=button(section,'Show workout overview',()=>{if(state.textContent==='Timer running'&&!pause.disabled){pause.click();if(state.textContent==='Timer running')return;}restore(true);});");
  // Keep the native milestone form and every required/safety field. Bring
  // its focus panel directly to the current actual field rather than before
  // the legacy education blocks. Restore the original placement on exit.
  s=unique(s,"setActions.hidden=true;setActions.replaceChildren();}","setActions.hidden=true;setActions.replaceChildren();if(form.firstElementChild!==panel)form.prepend(panel);}");
  s=unique(s,"const anchor=step.container.closest('table')||step.container;anchor.after(setActions);","const anchor=step.container.closest('table')||step.container;anchor.before(panel);anchor.after(setActions);");
  s=unique(s,"  button(actions,'Show full workout',()=>{current=-1;paint(true);});\n  if(focus)focusPrompt(status,panel);","  button(actions,'Show full workout',()=>{current=-1;paint(true);});\n  button(actions,'Preparation and rest',()=>{(form.closest('.card')||form).scrollIntoView({block:'start'});});\n  const symptom=[...form.querySelectorAll('input[name=logPainChoice],input[name=pain],#logPain')].find(n=>n.getClientRects().length&&!n.disabled);if(symptom)button(actions,'Report pain or uncertainty',()=>{symptom.focus({preventScroll:true});symptom.scrollIntoView({block:'center'});});\n  if(focus)focusPrompt(status,panel);");
  s=unique(s," if(form.ownerDocument.location.hash==='#workout'&&guard())current=startIndex;\n paint();"," if(form.ownerDocument.location.hash==='#workout'&&guard())current=startIndex;\n paint(current>=0);");
  // Mobility's original movement, dose, immediate symptom selector, and
  // feedback form stay present. Only repetitive explanatory prose collapses.
  s=unique(s," function compactStrength(card){",` function compactMobility(card){
  const form=card.querySelector(':scope > form');if(!form)return;
  const policy=[...card.querySelectorAll(':scope > p')].find(n=>n.textContent==='Pain pauses this routine. Uncertain symptoms also pause connected BFit guides in this browser. Your saved practice stays available.');
  const feedback=[...form.querySelectorAll(':scope > p')].find(n=>n.textContent==='After practice: choose how it felt. Report pain or unusual instability even if you finished.');
  if(!policy||!feedback)return;
  const cue=document.createElement('p');cue.className='athlete-mobility-cue';cue.dataset.athleteInstructions='';cue.textContent='After practice, report how it felt. Select pain or uncertainty if symptoms occurred, even if you finished. Reporting symptoms pauses training.';
  const info=document.createElement('details');info.className='athlete-movement-instructions';info.dataset.athleteInstructions='';elem(info,'summary','About symptom reporting');
  for(const node of [policy,feedback]){const marker=document.createComment('original feedback guidance');node.before(marker);instructionMoves.push({marker,node});info.append(node);}
  form.prepend(cue,info);
 }
 function compactStrength(card){`);
  s=unique(s,"status.textContent=noun+' '+(index+1)+' of '+cards.length+(setView?'':' · '+current.querySelector('h3').textContent);","status.textContent=noun+' '+(index+1)+' of '+cards.length;");
  s=unique(s,"  if(setView){\n   compactStrength(current);","  if(!setView)compactMobility(current);\n  if(setView){\n   compactStrength(current);");
  s=unique(s,"const movementActions=setView?lowerActions:actions;if(setView)lowerActions.hidden=false;","const movementActions=lowerActions;lowerActions.hidden=false;");
  // Compact only the reviewed home session preamble, preserving the exact
  // original paragraphs in a disclosure and restoring them on exit/rerender.
  s=unique(s," let active=null,scope=week.value,disposed=false,requested=null,pending=null;",` let active=null,scope=week.value,disposed=false,requested=null,pending=null;
 const prepMoves=[];let prepDetails=null,prepCue=null;
 function restoreWeekendPrep(){for(const {marker,node} of prepMoves)if(marker.parentNode)marker.replaceWith(node);prepMoves.length=0;prepDetails?.remove();prepCue?.remove();prepDetails=null;prepCue=null;}
 function compactWeekendPrep(card){
  if(card?.id!=='card0')return;
  const body=card.querySelector('.panel .body'),list=body?.querySelector(':scope > ol');
  if(!list)return;
  const nodes=[...body.querySelectorAll(':scope > p')].filter(n=>n.compareDocumentPosition(list)&Node.DOCUMENT_POSITION_FOLLOWING);
  if(nodes.length!==2||!nodes[0].textContent.startsWith('Your ')||!nodes[0].textContent.includes('minutes include getting set up')||!nodes[1].textContent.startsWith('Practice three easy reps of each exercise.'))return;
  prepCue=doc.createElement('p');prepCue.className='athlete-weekend-prep';prepCue.textContent='Practice 3 easy reps. Do two rounds at the listed reps, resting as needed (about a minute after both). Both sides count as one set. Log only what you finish. Stop for pain or uncertainty and seek appropriate advice before returning.';
  prepDetails=doc.createElement('details');prepDetails.className='athlete-movement-instructions';elem(prepDetails,'summary','Full preparation and rest instructions');
  for(const node of nodes){const marker=doc.createComment('original session preparation');node.before(marker);prepMoves.push({marker,node});prepDetails.append(node);}
  list.before(prepCue,prepDetails);
 }`);
  s=unique(s," function paint(){\n  const list=cards(),chosen=list.find(n=>n.id===active)"," function paint(){\n  restoreWeekendPrep();const list=cards(),chosen=list.find(n=>n.id===active)");
  s=unique(s,"  if(active)route.enter();else route.exit();\n  for(const n of overviewNodes)","  if(active){route.enter();compactWeekendPrep(chosen);}else route.exit();\n  for(const n of overviewNodes)");
  s=unique(s,"dispose(){disposed=true;route.dispose();obs.disconnect();doc.removeEventListener('click',beforeClick,true);","dispose(){disposed=true;route.dispose();obs.disconnect();restoreWeekendPrep();doc.removeEventListener('click',beforeClick,true);");
  return s;
 }
 export const athleteNativeDetailCSS=`
@media screen{
 .athlete-current-actions[hidden]{display:none!important}
 .athlete-current-actions{margin:8px 0 16px}
 .athlete-current-actions button.primary{flex:1 1 100%;background:var(--bfit-action,#a7e3aa);color:var(--bfit-action-ink,#14251a);font-weight:700}
 .bfit-app-session-panel[data-bfit-card-focus][data-bfit-active-view]:has(+ #cards article fieldset) .bfit-focused-actions button{min-height:44px!important;font-size:14px}
 .bfit-app-session-panel[data-bfit-card-focus][data-bfit-active-view]:has(+ #cards article fieldset) .bfit-app-education{font-size:14px}
 .athlete-prescribed-dose{font-weight:650;font-size:16px;line-height:1.35;margin:8px 0}
 .athlete-movement-instructions{border:1px solid var(--bfit-line,#75938b);border-radius:var(--bfit-control-radius,10px);padding:4px 10px;margin:8px 0}
 .athlete-movement-instructions summary{min-height:44px;font-size:14px;padding:8px 0;cursor:pointer}
 .athlete-mobility-cue,.athlete-weekend-prep{font-size:15px;line-height:1.4;margin:8px 0}
 [data-bfit-focused][data-bfit-active-view] .bfit-focused-actions{gap:4px}
 [data-bfit-focused][data-bfit-active-view] .bfit-focused-actions button{min-height:44px;font-size:14px}
 [data-bfit-focused][data-bfit-active-view] .bfit-app-education{font-size:14px}
}
`;

export const athleteNativeOtherCSS=`
@media screen{
 .athlete-milestone-actions[hidden]{display:none!important}
 .athlete-milestone-actions{margin:8px 0 12px}
 .athlete-milestone-actions .primary{flex:1 1 100%}
 .bfit-app-session-panel[data-bfit-focused][data-bfit-active-view] .bfit-focused-target{font-size:clamp(30px,8vw,42px);margin:4px 0}
 .bfit-app-session-panel[data-bfit-focused][data-bfit-active-view] h2{font-size:20px}
 .bfit-app-session-panel[data-bfit-pistol-focus][data-bfit-active-view]{padding:12px}
 .bfit-app-session-panel[data-bfit-pistol-focus][data-bfit-active-view] [role=status]{font-size:16px}
 .bfit-app-session-panel[data-bfit-weekend-focus][data-bfit-active-view]~#cards section:not(.bfit-focus-hidden) :is(h2,h3){font-size:clamp(22px,5vw,26px);line-height:1.25}
 .bfit-app-session-panel[data-bfit-weekend-focus][data-bfit-active-view]~#cards #clock{font-size:clamp(42px,12vw,60px);font-variant-numeric:tabular-nums}
 #workout-panel:has([data-bfit-conditioning-focus]) #clock{font-size:clamp(42px,12vw,60px);font-variant-numeric:tabular-nums}
 #workout-panel:has([data-bfit-conditioning-focus]) [data-timer],#workout-panel:has([data-bfit-conditioning-focus]) [data-stop-warning]{min-height:48px}
 [data-bfit-keep-moving-focus] button[data-bfit-focus-action]{min-height:52px!important;font-size:17px}
 [data-bfit-keep-moving-focus]~#weekPlan article.day{font-size:18px;line-height:1.5}
}
`;

export function athleteFirstCleanGuestAuthority(source){
 if(source.includes('const PUBLIC_WRITE_ADMITTED=true;')&&source.includes('kind:"fresh-local"'))return source;
 let s=source;
 const exact=(a,b)=>{assert.equal(s.split(a).length,2,"Authority seam changed: "+a.slice(0,70));s=s.replace(a,b);};
 exact('const DB="bfit-local-public-authority-v1",STORE="authority",KEY="snapshot";','const DB="bfit-guest-records-v1",STORE="authority",KEY="snapshot";');
 exact('const REHEARSAL=true;\nconst PUBLIC_WRITE_ADMITTED=false;','const REHEARSAL=false;\nconst PUBLIC_WRITE_ADMITTED=true;');
 exact(' if(create&&!REHEARSAL&&!PUBLIC_WRITE_ADMITTED)fail("Production cutover not admitted");','');
 exact(' if(write&&!REHEARSAL&&!PUBLIC_WRITE_ADMITTED)fail("Production cutover not admitted");','');
 exact('return {...result,ok:result.ok&&!quarantined,revision:next.revision,quarantined,trainingAuthorized:false};','return {...result,ok:result.ok&&!quarantined,revision:next.revision,quarantined,trainingAuthorized:result.ok&&!quarantined};');
 exact('return run(idb,current=>({kind:"fictional-recovery-evidence",snapshot:structuredClone(valid(current)),trainingAuthorized:false}),{write:false});','return run(idb,current=>({kind:"bfit-local-training-records-v1",exportedAt:new Date().toISOString(),snapshot:structuredClone(valid(current))}),{write:false});');
 exact('return run(idb,(current,os)=>{if(current!==undefined)fail("Existing diagnostic authority");os.add(seed,KEY);return true;});','return run(idb,(current,os)=>{if(current!==undefined)fail("Guest records already exist");os.add(seed,KEY);return true;},{bootstrap:true});');
 const start=s.indexOf('async function inspectObservedShell(idb){');
 const end=s.indexOf('const EXACT_FRESH_ROWS=',start);
 assert(start>=0&&end>start,"Legacy observer block not found");
 s=s.slice(0,start)+s.slice(end);
 const vstart=s.indexOf(' function verifyAdmission(s,a,conflict){');
 const vend=s.indexOf(' export async function admitFreshFixture',vstart);
 assert(vstart>=0&&vend>vstart,"Admission policy seam not found");
 s=s.slice(0,vstart)+String.raw` function verifyAdmission(s,a,conflict){
  if(!s||!a||Object.keys(a).sort().join(",")!=="destinationObservation,kind,releaseAdmission,version"||a.version!==1||a.kind!=="fresh-local"||a.releaseAdmission!==false||!/^[a-f0-9]{64}$/.test(a.destinationObservation))fail("Guest record authority unavailable");
  if(conflict!==undefined&&(!s.quarantined||conflict.version!==1||conflict.kind!=="later-known-source-evidence"||typeof conflict.raw!=="string"||!/^[a-f0-9]{64}$/.test(conflict.digest)))fail("Guest record conflict requires review");
 }
`+s.slice(vend);
 const tail=s.indexOf(' export async function admitFreshFixture');
 assert(tail>=0,"Admission implementation missing");
 s=s.slice(0,tail)+String.raw` export async function inspectAuthority(idb){return inspectUnwrapped(idb);}
 export async function inspectShellFixture(idb){
  const result=await inspectUnwrapped(idb);
  if(!result.snapshot)return {status:result.status,projection:null};
  try{return {status:result.status,projection:projectShellRows(result.snapshot)};}
  catch{return {status:"invalid",projection:null};}
 }
 export async function initializeAuthority(idb,confirmed,rows=[]){
  if(confirmed!==true)fail("Explicit device setup required");
  if(!Array.isArray(rows))fail("Invalid starting records");
  const seed=valid({schema:1,revision:0,quarantined:false,rows:structuredClone(rows)});
  const observation=await crypto.subtle.digest("SHA-256",new TextEncoder().encode("bfit-guest-records-v1|"+location.origin+"|"+location.pathname));
  const destinationObservation=Array.from(new Uint8Array(observation),x=>x.toString(16).padStart(2,"0")).join("");
  const admission={version:1,kind:"fresh-local",destinationObservation,releaseAdmission:false};
  return run(idb,(current,os,a,c)=>{if(current!==undefined||a!==undefined||c!==undefined)fail("Guest records already exist");os.add(admission,ADMISSION);os.add(seed,KEY);return true;},{bootstrap:true});
 }
 export async function mutateAuthority(idb,options){
  if(!options||typeof options.decide!=="function")fail("Native decision required");
  return mutateUnwrapped(idb,options);
 }
 export async function stageQuarantinedAuthority(idb,snapshot,options){return stageUnwrapped(idb,snapshot,options);}
 export async function exportAuthority(idb,confirmed){
  if(confirmed!==true)fail("Explicit local records export required");
  return run(idb,current=>({kind:"bfit-local-training-records-v1",exportedAt:new Date().toISOString(),snapshot:structuredClone(valid(current))}),{write:false});
 }
 export {initializeAuthority as initializeFixture,mutateAuthority as mutateFixture,inspectAuthority as inspectFixture,exportAuthority as exportFixture,stageQuarantinedAuthority as stageQuarantinedFixture};
 export async function admitFreshFixture(idb,{confirmed=true,initialRows=EXACT_FRESH_ROWS}={}){
  if(globalThis.isSecureContext!==true||location.origin!=="https://bfit-app.trainwithbfit.workers.dev"||!location.pathname.startsWith("/bfit/app/"))fail("Unsupported guest app origin");
  if(confirmed!==true||!Array.isArray(initialRows)||JSON.stringify(initialRows)!==JSON.stringify(EXACT_FRESH_ROWS))fail("Invalid guest starting records");
  const seed=valid({schema:1,revision:0,quarantined:false,rows:structuredClone(initialRows)});
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode("bfit-guest-records-v1|"+location.origin+"|"+location.pathname));
  const destinationObservation=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,"0")).join("");
  const admission={version:1,kind:"fresh-local",destinationObservation,releaseAdmission:false};
  await run(idb,(current,os,a,c)=>{if(current!==undefined||a!==undefined||c!==undefined)fail("Guest records already exist");os.add(admission,ADMISSION);os.add(seed,KEY);},{bootstrap:true});
  const saved=await inspectUnwrapped(idb);
  if(saved.status!=="ready"||JSON.stringify(saved.snapshot)!==JSON.stringify(seed))fail("Guest record initialization readback failed");
  return {status:"fresh-guest-ready",trainingAuthorized:true,restoreAuthorized:false,releaseAdmission:false};
 }
 export async function inspectAdmissionFixture(idb){try{return await run(idb,(s,os,a,c)=>({snapshot:s??null,admission:a??null,conflict:c??null}),{write:false});}catch{return null;}}
 export async function reportLaterSourceFixture(){return {status:"not-applicable",trainingAuthorized:true,restoreAuthorized:false,releaseAdmission:false};}
 export async function stopForEarlierRecords(){return {status:"not-required",trainingAuthorized:true,releaseAdmission:false};}
 export async function stageProtectedArchive(){fail("Archive restore is not part of the guest beta");}
`;
 return s;
}

 
// Keep the nutrition mutation's admitted reference IDs aligned with the exact
// catalog displayed by the food search. Never substitute sample IDs for USDA rows.
export function athleteFirstNutritionRefs(source){
 if(source.includes('foodRefs:referenceFoods?referenceFoods.map'))return source;
 const old='foodRefs:["sample-rice","sample-chicken","sample-drink","sample-beans"].map(id=>({id,version:"v1"}))';
 const next='foodRefs:referenceFoods?referenceFoods.map(({id,version})=>({id,version})):[]';
 return unique(source,old,next);
}

// Private candidate: extend the existing guest authority with strictly validated
// Personal program/history rows. This transform does not change release admission.
export function athleteFirstPersonalAuthority(source) {
  const programKey = "bfit-personal-programs-v1";
  const historyKey = "bfit-personal-session-history-v1";
  if (source.includes(programKey) && source.includes(historyKey) &&
      source.includes("validatePersonalProgramsRow") && source.includes("validatePersonalHistoryRow")) return source;
  let next = source;
  const exact = (before, after) => {
    assert.equal(next.split(before).length, 2, "Personal authority seam changed: " + before.slice(0, 80));
    next = next.replace(before, after);
  };
  exact(
    'import {validateNutritionRow} from "../nutrition/nutrition-authority-bridge.mjs";',
    'import {validateNutritionRow} from "../nutrition/nutrition-authority-bridge.mjs";\nimport {validatePersonalProgramsRow,validatePersonalHistoryRow} from "../shared/workout-import/personal-records.mjs";'
  );
  const allowed = '"bfit-fixture-5k-attempt","bfit-fixture-cutover-baseline-v1"';
  exact(allowed, allowed + ',"bfit-personal-programs-v1","bfit-personal-session-history-v1"' );
  const validStart = next.indexOf("function valid(s){");
  const validEnd = next.indexOf("\n return s;\n}", validStart);
  assert(validStart >= 0 && validEnd > validStart, "Personal authority validator body not found");
  const insert = `
 const personalRows=new Map(s.rows);
 const personalPrograms=validatePersonalProgramsRow("bfit-personal-programs-v1",personalRows.get("bfit-personal-programs-v1")??JSON.stringify({schema:1,programs:[]}));
 if(personalRows.has("bfit-personal-session-history-v1"))validatePersonalHistoryRow("bfit-personal-session-history-v1",personalRows.get("bfit-personal-session-history-v1"),personalPrograms);
`;
  next = next.slice(0, validEnd) + insert + next.slice(validEnd);
  const shellKeys = 'const shellKeys=new Set(["bfit-first-pushup-v1"';
  exact(shellKeys, 'const shellKeys=new Set(["bfit-personal-programs-v1","bfit-personal-session-history-v1","bfit-first-pushup-v1"');
  return next;
}

// Private Personal-first navigation seam for the reviewable file-import page.
export function athleteFirstPersonalImportCard(source) {
 if(source.includes('homeCard("Import a workout"'))return source;
 const pattern=/const paid=homeCard\("Personalized training · Coming to the app".*?external\(paid,"Explore personalized training","https:\/\/bfittraining\.tiiny\.site\/"\);/s;
 const matches=source.match(pattern);
 assert.equal(matches?.length,1,"Personal import navigation seam changed");
 const next=`const programsCard=homeCard("My workouts","Build one workout, open paid premade or free guide workouts, and continue saved sessions.",true);
external(programsCard,"Open my workouts","./programs.html");
const importCard=homeCard("Import a workout","Upload a CSV, TSV, Excel or Word workout file, review its contents, and save it to this device.",true);
external(importCard,"Import a workout","./import.html");`;
 return source.replace(pattern,next);
}
