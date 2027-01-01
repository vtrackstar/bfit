// Canonical public website header generator. Do not edit generated snapshots.
// Relative links are calculated from the published page, not the template path;
// this preserves GitHub Pages subpath, local preview and downloaded-guide behavior.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const read=p=>fs.readFileSync(p,'utf8');
const design=JSON.parse(read('assets/bfit-design-manifest.json'));
const css=read('assets/bfit-ecosystem-navigation.css'),js=read('shared/bfit-ecosystem-navigation.js');
const sections=[['Home','index.html'],['Get Started','start/index.html'],['Learn','learn/index.html'],['Train','app-guide/index.html'],['Services','services/index.html'],['About','index.html#coaching']];
const names={'foundation':'Foundation Training','athleticism':'Athleticism','gamer-fit':'Gamer Fit','run-strong':'Run Strong','conditioning':'Conditioning Training','mobility':'Mobility','50-plus':'Keep Moving: 50+','weekend-warrior':'Weekend Warrior','build-your-glutes':'Build Your Glutes','build-your-conditioning':'Your First Conditioning Workout','build-your-mobility':'Your First Mobility Routine','understanding-macros':'Understanding Macros','first-push-up':'Your First Push-Up','first-pull-up':'Your First Pull-Up','first-pistol-squat':'Your First Pistol Squat','first-5k':'Your First 5K'};
const hub={'index.html':['Home','Home'],'start/index.html':['Get Started','Get Started'],'learn/index.html':['Learn','Learn'],'app-guide/index.html':['Train','BFIT Personal'],'services/index.html':['Services','Personalized Services'],'coaching/index.html':['Services','Individual Coaching']};
const paths=[...new Set([...Object.keys(design),'learn/index.html','services/index.html'])];
const template='scripts/templates/bfit-personal-guide.html';
const esc=s=>s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
function href(from,target){
 const [p,fragment]=target.split('#');let r=path.posix.relative(path.posix.dirname(from),p);
 if(p.endsWith('index.html'))r=r.slice(0,-10)||'./';
 if(from==='index.html'&&target==='index.html#coaching')return '#coaching';
 return r+(fragment?'#'+fragment:'');
}
function describe(p){
 if(hub[p])return {section:hub[p][0],label:hub[p][1],key:'hub',deep:p==='coaching/index.html'};
 if(p==='exercise-library/index.html')return {section:'Learn',label:'Exercise Library',key:'library',deep:true};
 const [,key,leaf]=p.split('/');let name=names[key];assert.ok(name,'Unregistered guide '+p);
 const sub=p.includes('/50-plus/')&&p.split('/').length===4?({'activities':'Activities','plan':'My plan','progress':'My progress'}[leaf]):null;
 return {section:'Learn',label:sub?name+' / '+sub:name,key,deep:true,parent:sub?['guides/50-plus/index.html',name]:null,sub};
}
function markup(p){
 const d=describe(p),location=d.section===d.label?d.label:d.section+' / '+d.label;
 const links=sections.map(([label,target])=>'<a href="'+esc(href(p,target))+'"'+(label===d.section?' aria-current="'+(d.deep?'location':'page')+'"':'')+'>'+label+'</a>').join('');
 const brandClass='bfit-ecosystem-brand'+(!d.deep&&p!=='index.html'?' bfit-common-hub':'');
 const bar='<div class="bfit-ecosystem-header" data-section="'+d.section+'"><div class="bfit-ecosystem-inner"><div class="bfit-ecosystem-identity"><a class="'+brandClass+'" href="'+href(p,'index.html')+'">BFit Training Hub</a><p class="bfit-ecosystem-location">'+esc(location)+'</p></div><button class="bfit-ecosystem-toggle" type="button" aria-controls="bfit-ecosystem-links" aria-expanded="false"><span aria-hidden="true">☰</span> Menu</button><nav id="bfit-ecosystem-links" class="site-nav-links bfit-ecosystem-links" aria-label="Training Hub navigation">'+links+'</nav></div></div>';
 // Breadcrumbs express hierarchy, not browsing history. Existing local return
 // and chapter controls stay intact, including their actual history behavior.
 const crumbs=d.deep?'<div class="bfit-ecosystem-breadcrumb" role="navigation" aria-label="Breadcrumb"><a href="'+href(p,'index.html')+'">Home</a><span aria-hidden="true">›</span><a href="'+href(p,sections.find(x=>x[0]===d.section)[1])+'">'+d.section+'</a><span aria-hidden="true">›</span>'+(d.parent?'<a href="'+href(p,d.parent[0])+'">'+esc(d.parent[1])+'</a><span aria-hidden="true">›</span>':'')+'<span aria-current="page">'+esc(d.sub||d.label)+'</span></div>':'';
 return '<!-- BFIT ECOSYSTEM NAV START -->'+bar+crumbs+'<script id="bfit-ecosystem-nav-controller">'+js+'</script><!-- BFIT ECOSYSTEM NAV END -->';
}
export function renderHubNavigation(html,p){
 const d=describe(p);
 const style='<style id="bfit-ecosystem-navigation">'+css+'</style>';
 const existing=/<style id="bfit-ecosystem-navigation">[\s\S]*?<\/style>/;
 if(existing.test(html))html=html.replace(existing,()=>style);else html=html.replace(/<\/head>/i,()=>style+'</head>');
 const snapshot=/<!-- BFIT ECOSYSTEM NAV START -->[\s\S]*?<!-- BFIT ECOSYSTEM NAV END -->/;
 if(snapshot.test(html))return html.replace(snapshot,()=>markup(p));
 // Remove only superseded global navigation. Service-specific and guide-local
 // controls are not replaced; the existing milestone shortcut remains local.
 if(['index.html','start/index.html','learn/index.html','app-guide/index.html'].includes(p)){
  const old=/<nav\b[^>]*aria-label="Training Hub navigation"[^>]*>[\s\S]*?<\/nav>/;
  assert.ok(old.test(html),'Old Hub nav missing: '+p);html=html.replace(old,'');
 }else if(p==='services/index.html'){
  const old=/<nav class="nav" aria-label="Personalized services navigation">[\s\S]*?<\/nav>/;
  assert.ok(old.test(html),'Old Services nav missing');html=html.replace(old,'<nav class="nav" aria-label="Free milestone shortcut"><a class="bubble" href="../learn/#your-first">Your First milestones</a></nav>');
 }
 // Keep skip links first. A body-level sticky wrapper avoids constraining
 // the header to a guide panel with its own scrolling or focus state.
 const body=/<body\b[^>]*>(\s*<a\b[^>]*href="#[^"]+"[^>]*>[\s\S]*?<\/a>)?/i;
 assert.ok(body.test(html),'No body: '+p);
 return html.replace(body,(match,skip='')=>match.slice(0,match.length-skip.length).replace(/>$/,' data-bfit-ecosystem-page="'+d.key+'">')+skip+markup(p));
}
// Other generators may import the same renderer without rewriting unrelated pages.
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
for(const file of [...paths,template]){
 const p=file===template?'app-guide/index.html':file,old=read(file),next=renderHubNavigation(old,p);
 if(process.argv.includes('--check'))assert.equal(old,next,'Stale navigation snapshot: '+file);
 else if(old!==next)fs.writeFileSync(file,next);
}
console.log('PASS ecosystem navigation snapshots: '+paths.length+' public pages plus Personal guide template');

}
