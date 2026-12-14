// Private presentation transform of the exact sealed guest shell.
// No record writer, role grant, migration, service-worker or hosted deployment.
import assert from "node:assert/strict";
const unique=(source,anchor,replacement)=>{assert.equal(source.split(anchor).length,2,"Unexpected shell seam: "+anchor);return source.replace(anchor,()=>replacement);};
export function athleteFirstShell(source){
 const routes='const tabs=["Home","Personal","Today","Train","Progress","Learn","More"];';
 // Preserve all original routes and old hashes. Only the primary navigation changes.
 let s=unique(source,routes,routes);
 // The original renderer owns all navigation actions. Decoration filters the
 // actual navigation, not the route registry or safety/record state.
 const anchor='if(selected==="Learn"){';
 assert.equal(s.split(anchor).length,2,"Learn route seam");
 s=unique(s,anchor,'if(selected==="Learn"){');
 const more='if(lean&&selected==="More"){';
 s=unique(s,more,more+`const resources=card("Learn & resources","Read the BFit website or use your saved educational guides.");action(resources,"Open learning resources",()=>navigate("Learn"));action(resources,"Personal overview",()=>navigate("Personal"),true);action(resources,"Home",()=>navigate("Home"),true);`);
 // Keep old Learn route and offline resources. Add clearly identified canonical website link.
 s=unique(s,'const intro=card("Learn about your training","Read a guide or look up an exercise. Reading does not start a workout or change your saved records.");','const intro=card("Learn & resources","Read about your training. Reading does not start a workout or change your saved records.");external(intro,"Visit BFit Training Hub (website)","https://vtrackstar.github.io/bfit/");');
 // Home is still reachable from More; remove the redundant Today/Progress
 // header action only. The routes and history handler remain intact.
 s=unique(s,'if(lean&&(selected==="Today"||selected==="Progress")){const back=el("button","Back to Home");back.type="button";back.className="home-back";back.onclick=()=>navigate("Home");screen.append(back);}','');
 // Static primary navigation is defined in the exact original index. The
 // original data-tab handler and markTab own routing and selected state.
 return s;
}
export const athleteShellCSS=`
@media screen{
 nav[data-athlete-primary]{display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:4px;width:100%;max-width:760px;margin-inline:auto;box-sizing:border-box}
 nav[data-athlete-primary] :is(a,button){min-width:0;min-height:48px;white-space:normal;font-size:14px}
 #screen :is(button,a.button){min-height:44px}
 html[data-bfit-launch="local-first"] header{padding:10px 16px}\n html[data-bfit-launch="local-first"] header p{margin:2px 0;font-size:14px}\n #screen>h1{margin:8px 0 12px;font-size:clamp(26px,5vw,30px)}\n #screen .home-back{min-height:44px}\n #screen .athlete-dashboard-tools{margin:12px 0;padding:8px 12px;border:1px solid var(--border);border-radius:12px}\n #screen .athlete-dashboard-tools summary{min-height:44px;padding:8px 0;cursor:pointer}
 #screen{min-width:0;overflow-wrap:break-word}
}
`;
// Refine only the actual dashboard presentation. The same original alert,
// route, refresh and preferences handlers are called in the same render.
export function athleteFirstDashboard(source){
 const refresh='if(tab==="Today"||tab==="Progress")button(host,"Refresh saved training",()=>controls.refresh());';
 let out=unique(source,refresh,'if(tab==="Progress")button(host,"Refresh saved training",()=>controls.refresh());');
 const manage='  manage(host,data,controls);return;';
 assert.equal(out.split(manage).length,2,"Exact Today management seam");
 out=unique(out,manage,'  manage(host,data,controls);const refreshRow=el("details");refreshRow.className="athlete-dashboard-tools";refreshRow.append(el("summary","Refresh training records"));button(refreshRow,"Refresh saved training",()=>controls.refresh());host.append(refreshRow);return;');
 return out;
}
export function athleteFirstIndex(source){
 const old='<nav class="navigation" aria-label="App navigation"><button data-tab="Home">Home</button><button data-tab="Personal">Personal</button><button data-tab="Train">Train</button><button data-tab="Learn">Learn</button><button data-tab="More">More</button></nav>';
 const next='<nav class="navigation" aria-label="App navigation" data-athlete-primary><button data-tab="Today">Today</button><button data-tab="Train">Train</button><button data-tab="Progress">Progress</button><button data-tab="More">More</button></nav>';
 return unique(unique(source,old,next),"</head>",'<style id="bfit-athlete-first-shell">'+athleteShellCSS+'</style></head>');
}

 // Shared native runner styles, scoped to active existing controller states.
 // Do not hide native instructions, statuses, safety or fields.
 export function athleteFirstNativeCSS(source){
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
