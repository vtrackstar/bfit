"""Prepare a local-only Worker rehearsal from the exact private Personal import artifact."""
import hashlib, json, pathlib, shutil
from pathlib import PurePosixPath

archive = pathlib.Path("candidate-archive")
candidate = archive / "candidate"
review = json.loads((archive / "review.json").read_text())
assert review["kind"] == "private-personal-import-candidate"
assert review["releaseAdmission"] is False
assert review["deploy"] is False
assert review["accountSync"] is False
assert review["paidEntitlements"] is False
assert review["origin"] == "https://bfit-app.trainwithbfit.workers.dev"
assert review["basePath"] == "/bfit/app/"

inventory_raw = (candidate / "app/package-inventory.json").read_bytes()
inventory = json.loads(inventory_raw)
digest = lambda raw: hashlib.sha256(raw).hexdigest()
assert review["candidateSeal"] == digest(inventory_raw)
entries = inventory["entries"]
assert len(entries) >= 176
assert len({entry["path"] for entry in entries}) == len(entries)

for entry in entries:
    rel = PurePosixPath(entry["path"])
    assert not rel.is_absolute() and ".." not in rel.parts and "\\" not in entry["path"]
    path = (candidate / pathlib.Path(*rel.parts)).resolve()
    assert path.is_relative_to(candidate.resolve())
    raw = path.read_bytes()
    assert len(raw) == entry["bytes"] and digest(raw) == entry["sha256"], entry["path"]

required = {
    "app/index.html",
    "app/import.html", "app/import.mjs",
    "app/programs.html", "app/programs.mjs",
    "app/data-transfer.html", "app/data-transfer.mjs",
    "shared/personal-migration/encrypted-portable-migration.mjs",
    "shared/personal-migration/portable-migration.mjs",
}
paths = {entry["path"] for entry in entries}
assert required <= paths, f"missing private Personal routes: {sorted(required - paths)}"

out = pathlib.Path("local-personal-import-host")
if out.exists():
    shutil.rmtree(out)
assets = out / "assets" / "bfit" / "app"
shutil.copytree(candidate, assets)

headers = {
    "Cache-Control": "no-store",
    "Content-Security-Policy": "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "X-Robots-Tag": "noindex, nofollow",
}
(out / "assets" / "_headers").write_text(
    "/bfit/app/*\n" + "".join(f"  {key}: {value}\n" for key, value in headers.items()) +
    "\n/bfit/app/install-worker.js\n  Service-Worker-Allowed: /bfit/app/\n"
)

worker = r"""// Guest-only BFit Worker candidate for local host rehearsal. Never deploy this file.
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
(out / "worker.mjs").write_text(worker)
config = {
    "name": "bfit-personal-import-host-rehearsal",
    "main": "worker.mjs",
    "compatibility_date": "2026-12-08",
    "workers_dev": True,
    "preview_urls": False,
    "assets": {
        "directory": "./assets",
        "binding": "ASSETS",
        "html_handling": "none",
        "not_found_handling": "none",
        "run_worker_first": ["/bfit/api/*", "/bfit/app/nutrition/*"],
    },
}
(out / "wrangler.jsonc").write_text(json.dumps(config, indent=2) + "\n")
receipt = {
    "status": "local-host-staged-only",
    "candidateSeal": review["candidateSeal"],
    "parentSeal": review["parentSeal"],
    "files": len(entries),
    "requiredPersonalRoutes": sorted(required),
    "releaseAdmission": False,
    "deploy": False,
    "accountSync": False,
    "paidEntitlements": False,
    "productionChanged": False,
}
(out / "host-layout-review.json").write_text(json.dumps(receipt, indent=2) + "\n")
print("BFIT_PERSONAL_IMPORT_HOST_LAYOUT_READY", json.dumps(receipt))
