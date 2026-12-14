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
