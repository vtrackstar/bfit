// Preview-only website entry pages. No database, script, alternate controller,
// redirect of live pages, or migration activation. Preserve website education separately.
const guides=Object.freeze({
 "first-push-up":"Your First Push-Up",
 "first-pull-up":"Your First Pull-Up",
 "first-pistol-squat":"Your First Pistol Squat",
 "first-5k":"Your First 5K"
});
export function renderWebsiteEntry(guide,{productionCandidate=false}={}){
 if(!Object.hasOwn(guides,guide))throw Error("Unsupported guide");
 const title=guides[guide],target=(productionCandidate?"/bfit/app/":"/app-assembled/")+"milestones/"+guide+"/index.html";
 if(productionCandidate)return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+' | BFit</title><main><h1>'+title+'</h1><p>Training records are under review. Keep existing browser data and do not clear your history.</p><p><a href="/bfit/app/index.html">Check training records</a></p><p><a href="'+target+'">Open shared guide</a></p><p><a href="/bfit/">Back to Training Hub</a></p></main></html>';
 return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+' — website entry rehearsal</title><main><h1>'+title+'</h1><p>Fictional website handoff rehearsal. The website and app open the same training controller, not separate copies.</p><a href="'+target+'">Open shared training</a><p><a href="/app-assembled/app/index.html#learn">Browse app reading resources</a></p></main></html>';
}
export function websiteEntryPaths(){return Object.keys(guides).map(k=>"/website-entry-preview/milestones/"+k+"/index.html");}
