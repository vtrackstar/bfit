"""Build a non-deploying Cloudflare host layout from the exact qualified athlete-first guest package."""
import hashlib,json,pathlib,shutil,zipfile
from pathlib import PurePosixPath
root=pathlib.Path("athlete-first-package")
candidate=root/"candidate"
review=json.loads((root/"review.json").read_text())
inventory_raw=(candidate/"app/package-inventory.json").read_bytes()
sha=lambda b:hashlib.sha256(b).hexdigest()
assert review["kind"]=="private-visual-candidate"
assert review["candidateSeal"]==sha(inventory_raw)=="17c2f00ee50fa0b8c692de0e6485f92e33d71df8769b2e2f8a7f7ae9bdc2f908"
assert review["parentSeal"]=="dc71fc51a28b023bb58866e816bd565dfa6b00c368c4406202168b2fe6819054"
assert review["origin"]=="https://bfit-app.trainwithbfit.workers.dev"
assert review["releaseAdmission"] is False and review["deploy"] is False
assert review["accountSync"] is False
inventory=json.loads(inventory_raw)
entries=inventory["entries"]
assert len(entries)==176 and len({e["path"] for e in entries})==176
for e in entries:
    p=PurePosixPath(e["path"])
    assert not p.is_absolute() and ".." not in p.parts and "\\" not in e["path"]
    raw=(candidate/e["path"]).read_bytes()
    assert len(raw)==e["bytes"] and sha(raw)==e["sha256"],e["path"]
worker=(candidate/"install-worker.js").read_text()
first=worker.splitlines()[0]
assert first.startswith("const COHORT=") and first.endswith(";")
cohort=json.loads(first[len("const COHORT="):-1])
assert cohort["id"]==review["cohort"]["id"] and len(cohort["entries"])==121
assert {e["path"] for e in cohort["entries"]} <= {e["path"] for e in entries}
out=pathlib.Path("local-beta-host")
if out.exists(): shutil.rmtree(out)
assets=out/"assets"/"bfit"/"app"
shutil.copytree(candidate,assets)
# One-app navigation: surface the existing local nutrition workspace as a primary destination.
import subprocess
subprocess.run(["node","technical/combined-qualification/unify-guest-app-navigation.mjs",str(out/"assets")],check=True)
headers={
 "Cache-Control":"no-store",
 "Content-Security-Policy":"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
 "Referrer-Policy":"no-referrer",
 "X-Content-Type-Options":"nosniff",
 "X-Robots-Tag":"noindex, nofollow"
}
(out/"assets"/"_headers").write_text("/bfit/app/*\n"+"".join("  "+k+": "+v+"\n" for k,v in headers.items())+"\n/bfit/app/install-worker.js\n  Service-Worker-Allowed: /bfit/app/\n")
worker_source="""export default {async fetch(req,env){const p=new URL(req.url).pathname;
if(p.startsWith("/bfit/api/"))return new Response(null,{status:503,headers:{"cache-control":"no-store"}});
const r=await env.ASSETS.fetch(req);
if(p.startsWith("/bfit/app/nutrition/")&&p.endsWith(".html")&&r.ok){const h=new Headers(r.headers);const c=h.get("content-security-policy");if(!c||!c.includes("frame-ancestors 'none'"))return new Response(null,{status:503});h.set("content-security-policy",c.replace("frame-ancestors 'none'","frame-ancestors 'self'"));return new Response(r.body,{status:r.status,headers:h});}
return r;}};"""
(out/"worker.mjs").write_text(worker_source)
config={"name":"bfit-app","main":"worker.mjs","compatibility_date":"2026-12-08","workers_dev":True,"preview_urls":False,"assets":{"directory":"./assets","binding":"ASSETS","html_handling":"none","not_found_handling":"none","run_worker_first":["/bfit/api/*","/bfit/app/nutrition/*"]}}
(out/"wrangler.jsonc").write_text(json.dumps(config,indent=2)+"\n")
receipt={"status":"host-layout-staged-only","candidateSeal":review["candidateSeal"],"parentSeal":review["parentSeal"],"files":len(entries),"offlineAssets":121,"accountSync":False,"apiDenied":True,"releaseAdmission":False,"deploy":False,"productionChanged":False}
(out/"host-layout-review.json").write_text(json.dumps(receipt,indent=2)+"\n")
print("BFIT_ATHLETE_FIRST_HOST_LAYOUT_READY",json.dumps(receipt))
