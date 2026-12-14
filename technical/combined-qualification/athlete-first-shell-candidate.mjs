// Private presentation transform of the exact sealed guest shell.
// No record writer, role grant, migration, service-worker or hosted deployment.
import assert from "node:assert/strict";
const unique=(source,anchor,replacement)=>{assert.equal(source.split(anchor).length,2,"Unexpected shell seam: "+anchor);return source.replace(anchor,()=>replacement);};
export function athleteFirstShell(source){
 const routes='const tabs=["Home","Personal","Today","Train","Progress","Learn","More"];';
 // Preserve all original routes and old hashes. Only the primary navigation changes.
 let s=unique(source,routes,routes+'\nconst athletePrimary=["Today","Train","Progress","More"];');
 // The original renderer owns all navigation actions. Decoration filters the
 // actual navigation, not the route registry or safety/record state.
 const anchor='if(selected==="Learn"){';
 assert.equal(s.split(anchor).length,2,"Learn route seam");
 s=unique(s,anchor,'if(selected==="Learn"){');
 const more='if(lean&&selected==="More"){';
 s=unique(s,more,more+`const resources=card("Learn & resources","Read the BFit website or use your saved educational guides.");action(resources,"Open learning resources",()=>navigate("Learn"));action(resources,"Personal overview",()=>navigate("Personal"),true);action(resources,"Home",()=>navigate("Home"),true);`);
 // Keep old Learn route and offline resources. Add clearly identified canonical website link.
 s=unique(s,'const intro=card("Learn about your training","Read a guide or look up an exercise. Reading does not start a workout or change your saved records.");','const intro=card("Learn & resources","Read about your training. Reading does not start a workout or change your saved records.");external(intro,"Visit BFit Training Hub (website)","https://vtrackstar.github.io/bfit/");');
 // Real shell may create the navigation during refresh; observe DOM changes
 // without replacing listeners or creating an independent router.
 s+=`
function applyAthletePrimary(){
 if(!lean)return;
 const nav=document.querySelector('nav[aria-label="App navigation"]');
 if(!nav)return;
 const controls=[...nav.querySelectorAll('button,a')];
 for(const control of controls){
  const label=control.textContent.trim();
  if(tabs.includes(label)){
   const hide=!athletePrimary.includes(label);
   if(control.hasAttribute("data-athlete-secondary")!==hide)control.toggleAttribute("data-athlete-secondary",hide);
  }
 }
 nav.dataset.athletePrimary="";
}
const athleteNavObserver=new MutationObserver(applyAthletePrimary);
athleteNavObserver.observe(document.body,{childList:true,subtree:true});
applyAthletePrimary();
`;
 return s;
}
export const athleteShellCSS=`
@media screen{
 nav[data-athlete-primary] [data-athlete-secondary]{display:none!important}
 nav[data-athlete-primary]{display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:4px;max-width:100%;box-sizing:border-box}
 nav[data-athlete-primary] :is(a,button){min-width:0;min-height:48px;white-space:normal;font-size:14px}
 #screen :is(button,a.button){min-height:44px}
 #screen .home-back{min-height:44px}
 #screen{min-width:0;overflow-wrap:break-word}
}
`;
export function athleteFirstIndex(source){return unique(source,"</head>",'<style id="bfit-athlete-first-shell">'+athleteShellCSS+'</style></head>');}
