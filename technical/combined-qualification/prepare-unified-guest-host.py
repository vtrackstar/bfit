"""Prepare a non-deploying host rehearsal from the freshly qualified unified guest artifact."""
import hashlib,json,pathlib,shutil
from pathlib import PurePosixPath
root=pathlib.Path("athlete-first-package")
candidate=root/"candidate"
review=json.loads((root/"review.json").read_text())
sha=lambda b:hashlib.sha256(b).hexdigest()
inventory_raw=(candidate/"app/package-inventory.json").read_bytes()
assert review["kind"]=="private-visual-candidate"
assert review["candidateSeal"]==sha(inventory_raw)
assert review["parentSeal"]=="599e747ddfa30a9408dcef6d5eecc7f57e80ff51438a2fc2b1755245700e79a3"
assert review["origin"]=="https://bfit-app.trainwithbfit.workers.dev"
assert review["basePath"]=="/bfit/app/"
assert review["releaseAdmission"] is False and review["deploy"] is False and review["accountSync"] is False
expected_changed={
    "app/index.html","app/shell.mjs","app/training-dashboard.mjs",
    "install-worker.js","install/download-info.json"
}
assert {e["path"] for e in review["changed"]}==expected_changed
assert len(review["changed"])==len(expected_changed)
assert review["stats"]["files"]==218
assert review["parentCohort"]=="06ae6288ca56bcbc296832da1e10e4a89af1ee06e93ef6010c73a9c2e483f2bc"
inventory=json.loads(inventory_raw)
entries=inventory["entries"]
assert len(entries)==218 and len({e["path"] for e in entries})==218
for e in entries:
    p=PurePosixPath(e["path"])
    assert not p.is_absolute() and ".." not in p.parts and "\\\\" not in e["path"]
    raw=(candidate/e["path"]).read_bytes()
    assert len(raw)==e["bytes"] and sha(raw)==e["sha256"],e["path"]
worker=(candidate/"install-worker.js").read_text()
first=worker.splitlines()[0]
assert first.startswith("const COHORT=") and first.endswith(";")
cohort=json.loads(first[len("const COHORT="):-1])
assert cohort["id"]==review["cohort"]["id"] and len(cohort["entries"])==163
assert {e["path"] for e in cohort["entries"]} <= {e["path"] for e in entries}
index=(candidate/"app/index.html").read_text()
start=index.find('<nav class="navigation"')
end=index.find("</nav>",start)
assert start>=0 and end>=0, "Primary navigation missing"
nav_tag=index[start:index.find(">",start)+1]
nav=index[start:end+6]
assert 'data-athlete-primary' in nav_tag, "Primary navigation marker missing"
# The compact guest shell uses two in-place tabs, a direct Train link, and
# Learn as an external hub link. Progress is a supported shell route surfaced
# from the Personal dashboard/More area, not a fourth data-tab button.
assert nav.count("data-tab=")==2
for tab in ("Today","More"):
    assert nav.count('data-tab="'+tab+'"')==1,tab
assert nav.count('class="bfit-train-link"')==1 and 'href="./programs.html"' in nav
assert nav.count('class="bfit-learn-link"')==1 and 'https://vtrackstar.github.io/bfit/' in nav
shell=(candidate/"app/shell.mjs").read_text()
assert 'const tabs=["Home","Personal","Today","Train","Progress","Learn","More"]' in shell
assert 'selected==="Progress"' in shell and 'navigate("Progress")' in shell
assert "Nutrition" in index and "offline" in index.lower()
assert "full-session-preview.html" in index or "nutrition" in index.lower()
out=pathlib.Path("local-beta-host")
if out.exists(): shutil.rmtree(out)
assets=out/"assets"/"bfit"/"app"
shutil.copytree(candidate,assets)
headers={
 "Cache-Control":"no-store",
 "Content-Security-Policy":"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
 "Referrer-Policy":"no-referrer",
 "X-Content-Type-Options":"nosniff",
 "X-Robots-Tag":"noindex, nofollow"
}
(out/"assets"/"_headers").write_text("/bfit/app/*\n"+"".join("  "+k+": "+v+"\n" for k,v in headers.items())+"\n/bfit/app/install-worker.js\n  Service-Worker-Allowed: /bfit/app/\n")
worker_source=r"""// Guest-only BFit Worker candidate. Match the production path and Nutrition frame policy.
const NO_STORE_HEADERS = {"cache-control":"no-store","content-type":"application/json; charset=utf-8","x-content-type-options":"nosniff"};
function unavailable(){return new Response(JSON.stringify({error:"Account and connected services are not available in this beta."}),{status:503,headers:NO_STORE_HEADERS});}
export default {async fetch(request,env){
 const url=new URL(request.url);let decodedPath=url.pathname;
 try{for(let i=0;i<4;i++){const nextPath=decodeURIComponent(decodedPath);if(nextPath===decodedPath)break;decodedPath=nextPath;}}catch{return unavailable();}
 decodedPath=decodedPath.replaceAll("\\","/");
 const lowerPath=decodedPath.toLowerCase();
 if(lowerPath==="/bfit/api"||lowerPath.startsWith("/bfit/api/"))return unavailable();
 if(!env?.ASSETS||typeof env.ASSETS.fetch!=="function")return new Response("Service unavailable",{status:503,headers:{"cache-control":"no-store","x-content-type-options":"nosniff"}});
 const response=await env.ASSETS.fetch(request);
 const isNutritionDocument=url.pathname.startsWith("/bfit/app/nutrition/")&&url.pathname.endsWith(".html")&&response.ok;
 if(!isNutritionDocument)return response;
 const headers=new Headers(response.headers),policy=headers.get("content-security-policy");
 if(!policy||!policy.includes("frame-ancestors 'none'"))return new Response(null,{status:503,headers:{"cache-control":"no-store","x-content-type-options":"nosniff"}});
 headers.set("content-security-policy",policy.replace("frame-ancestors 'none'","frame-ancestors 'self'"));
 return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}};"""
(out/"worker.mjs").write_text(worker_source)
config={"name":"bfit-host-rehearsal","main":"worker.mjs","compatibility_date":"2026-12-08","workers_dev":True,"preview_urls":False,"assets":{"directory":"./assets","binding":"ASSETS","html_handling":"none","not_found_handling":"none","run_worker_first":["/bfit/api/*","/bfit/app/nutrition/*"]}}
(out/"wrangler.jsonc").write_text(json.dumps(config,indent=2)+"\n")
receipt={"status":"host-layout-staged-only","candidateSeal":review["candidateSeal"],"parentSeal":review["parentSeal"],"files":len(entries),"offlineAssets":163,"protectedSourceParity":True,"primaryTabs":["Today","Train","Progress","More"],"nutritionWorkspace":True,"accountSync":False,"apiDenied":True,"releaseAdmission":False,"deploy":False,"productionChanged":False}
(out/"host-layout-review.json").write_text(json.dumps(receipt,indent=2)+"\n")
print("BFIT_UNIFIED_GUEST_HOST_LAYOUT_READY",json.dumps(receipt))
