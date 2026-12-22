"""Prepare a verified Worker host layout for rehearsal or an approved production release."""
import hashlib
import json
import pathlib
import shutil
from pathlib import PurePosixPath

root = pathlib.Path("athlete-first-package")
candidate = root / "candidate"
review = json.loads((root / "review.json").read_text())
target = __import__("os").environ.get("BFIT_HOST_TARGET", "rehearsal")
assert target in ("rehearsal", "production")
host_origin = review["stagingOrigin"] if target == "rehearsal" else review["origin"]
digest = lambda raw: hashlib.sha256(raw).hexdigest()

inventory_raw = (candidate / "app/package-inventory.json").read_bytes()
library_rehearsal = review["kind"] == "private-exercise-library-candidate"
assert review["kind"] == "private-personal-import-candidate" or library_rehearsal
assert review["candidateSeal"] == digest(inventory_raw)
if library_rehearsal:
    # Exact independently qualified library candidate; strictly local rehearsal.
    # Do not admit a library-only artifact via the importer production workflow.
    assert target == "rehearsal"
    assert review["baselineReviewRequired"] is True
    assert review["parentSeal"] == "0e0f2291fdeb234b6e46ddb487737f01b29189709bd39d276667e4d19a3d12e6"
    # Independently compare candidate against the sealed parent captured in this CI job.
    parent = pathlib.Path(__import__("os").environ["RUNNER_TEMP"]) / "bfit-library-verified-parent"
    parent_raw = (parent / "app/package-inventory.json").read_bytes()
    assert digest(parent_raw) == review["parentSeal"]
    parent_rows = {e["path"]: e for e in json.loads(parent_raw)["entries"]}
    assert len(parent_rows) == 236
    for name, row in parent_rows.items():
        body = (parent / name).read_bytes()
        assert len(body) == row["bytes"] and digest(body) == row["sha256"]
else:
    assert review["parentSeal"] == "599e747ddfa30a9408dcef6d5eecc7f57e80ff51438a2fc2b1755245700e79a3"
assert review["origin"] == "https://bfit-app.trainwithbfit.workers.dev"
assert review["stagingOrigin"] == "https://bfit-host-rehearsal.trainwithbfit.workers.dev"
assert review["allowedOrigins"] == ["https://bfit-app.trainwithbfit.workers.dev", "https://bfit-host-rehearsal.trainwithbfit.workers.dev"]
assert review["basePath"] == "/bfit/app/"
if target == "rehearsal":
    assert review["releaseAdmission"] is False
    assert review["deploy"] is False
else:
    assert review["releaseAdmission"] is True
    assert review["deploy"] is True
    approval = review.get("productionApproval", {})
    assert approval.get("confirmation") == "DEPLOY-BFIT-GUEST-BETA"
    # Closed-beta deployment precedes physical-device CBT; acceptance is intentionally post-deployment.
    assert approval.get("acceptanceStage") == "closed-beta-cbt-after-deployment"
    assert approval.get("runId") and approval.get("actor")
assert review["accountSync"] is False
assert review["paidEntitlements"] is False

inventory = json.loads(inventory_raw)
entries = inventory["entries"]
by_path = {entry["path"]: entry for entry in entries}
assert len(entries) == review["stats"]["files"] == len(by_path)
assert review["stats"]["bytes"] == sum(entry["bytes"] for entry in entries)
for entry in entries:
    path = PurePosixPath(entry["path"])
    assert not path.is_absolute() and ".." not in path.parts and "\\" not in entry["path"]
    raw = (candidate / entry["path"]).read_bytes()
    assert len(raw) == entry["bytes"] and digest(raw) == entry["sha256"], entry["path"]

changed = {entry["path"] for entry in review["changed"]}
required_changed = {
    "app/shell.mjs", "app/import.html", "app/import.mjs", "app/programs.html", "app/programs.mjs",
    "shared/workout-import/personal-records.mjs",
    "install-worker.js", "install/download-info.json"
}
if library_rehearsal:
    exact_changed = {"exercise-library/app.js", "exercise-library/index.html", "install-worker.js", "install/download-info.json"}
    assert set(by_path) == set(parent_rows)
    assert changed == exact_changed == {p for p in by_path if by_path[p] != parent_rows[p]}
    assert len(entries) == 236
else:
    assert required_changed <= changed, sorted(required_changed - changed)

worker = (candidate / "install-worker.js").read_text()
first = worker.splitlines()[0]
assert first.startswith("const COHORT=") and first.endswith(";")
cohort = json.loads(first[len("const COHORT="):-1])
assert cohort["id"] == review["cohort"]["id"]
assert cohort["entries"] == review["cohort"]["entries"]
assert len(cohort["entries"]) == len(review["cohort"]["entries"])
offline_paths = {entry["path"] for entry in cohort["entries"]}
required_offline = {
    "app/import.html", "app/import.mjs", "app/programs.html", "app/programs.mjs",
    "runtime/guest-record-authority.mjs",
    "shared/workout-import/guest-authority-snapshot-validator.mjs",
    "shared/workout-import/personal-records.mjs",
    "app/native-recovery-review.mjs", "app/routine-record-review.mjs", "shared/safety-ledger.js"
}
if library_rehearsal:
    required_offline |= {
        "exercise-library/index.html", "exercise-library/catalog.json", "exercise-library/app.js",
        "exercise-library/catalog-feed.js", "exercise-library/feed-config.js", "exercise-library/glossary.js",
        "shared/guide-navigation.js"
    }
    assert len(offline_paths) == 181
    assert sum(entry["bytes"] for entry in cohort["entries"]) <= 5000000
assert required_offline <= offline_paths, sorted(required_offline - offline_paths)
for entry in cohort["entries"]:
    assert entry["path"] in by_path
    assert entry["bytes"] == by_path[entry["path"]]["bytes"]
    assert entry["sha256"] == by_path[entry["path"]]["sha256"]

index = (candidate / "app/index.html").read_text()
start = index.find('<nav class="navigation"')
end = index.find("</nav>", start)
assert start >= 0 and end >= 0, "Primary navigation missing"
nav_tag = index[start:index.find(">", start) + 1]
nav = index[start:end + 6]
assert "data-athlete-primary" in nav_tag
assert nav.count("data-tab=") == 4
for tab in ("Today", "Train", "Progress", "More"):
    assert nav.count('data-tab="' + tab + '"') == 1
assert not any('data-tab="' + tab + '"' in nav for tab in ("Home", "Personal", "Learn"))
assert "Nutrition" in index and "offline" in index.lower()
assert "guest-record-authority.mjs" in (candidate / "app/import.mjs").read_text()
assert "../shared/workout-import/guest-authority-snapshot-validator.mjs" in (candidate / "runtime/guest-record-authority.mjs").read_text()

out = pathlib.Path("local-beta-host")
if out.exists():
    shutil.rmtree(out)
assets = out / "assets" / "bfit" / "app"
shutil.copytree(candidate, assets)
headers = {
    "Cache-Control": "no-store",
    "Content-Security-Policy": "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "X-Robots-Tag": "noindex, nofollow"
}
(out / "assets" / "_headers").write_text(
    "/bfit/app/*\n" + "".join("  " + key + ": " + value + "\n" for key, value in headers.items()) +
    "\n/bfit/app/install-worker.js\n  Service-Worker-Allowed: /bfit/app/\n"
)
worker_source = r"""// Guest-only BFit Worker host. No account API or paid-entitlement routes.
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
 const responseHeaders=new Headers(response.headers),policy=responseHeaders.get("content-security-policy");
 if(!policy||!policy.includes("frame-ancestors 'none'"))return new Response(null,{status:503,headers:{"cache-control":"no-store","x-content-type-options":"nosniff"}});
 responseHeaders.set("content-security-policy",policy.replace("frame-ancestors 'none'","frame-ancestors 'self'"));
 return new Response(response.body,{status:response.status,statusText:response.statusText,headers:responseHeaders});
}};"""
(out / "worker.mjs").write_text(worker_source)
config = {
    "name": "bfit-host-rehearsal" if target == "rehearsal" else "bfit-app",
    "account_id": "02a8df9eec3319ed55c6da346580efcf",
    "main": "worker.mjs",
    "compatibility_date": "2026-12-08",
    "workers_dev": True,
    "preview_urls": False,
    "assets": {
        "directory": "./assets",
        "binding": "ASSETS",
        "html_handling": "none",
        "not_found_handling": "none",
        "run_worker_first": ["/bfit/api/*", "/bfit/app/*"]
    }
}
(out / "wrangler.jsonc").write_text(json.dumps(config, indent=2) + "\n")
receipt = {
    "status": "host-layout-staged-only" if target == "rehearsal" else "production-layout-prepared",
    "target": target,
    "hostOrigin": host_origin,
    "stagingOrigin": review["stagingOrigin"],
    "candidateSeal": review["candidateSeal"],
    "parentSeal": review["parentSeal"],
    "files": len(entries),
    "offlineAssets": len(cohort["entries"]),
    "productionOwnedAuthority": True,
    "accountSync": False,
    "apiDenied": True,
    "releaseAdmission": review["releaseAdmission"],
    "deploy": review["deploy"],
    "productionChanged": False
}
(out / "host-layout-review.json").write_text(json.dumps(receipt, indent=2) + "\n")
print("BFIT_PERSONAL_IMPORT_HOST_LAYOUT_READY", json.dumps(receipt))
