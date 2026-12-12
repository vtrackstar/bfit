"""Generate a deployable local-only beta layout from the resealed and tested candidate."""
import json,pathlib,hashlib,shutil
root=pathlib.Path("combined-nutrition-current-candidate");out=pathlib.Path("local-beta-host")
meta=json.loads((root/"review.json").read_text());assert meta["localBetaAdmission"] and not meta["releaseAdmission"] and not meta["nutritionCloudSync"]
raw=(root/"candidate"/"app/package-inventory.json").read_bytes();assert hashlib.sha256(raw).hexdigest()==meta["candidateSeal"]
entries=json.loads(raw)["entries"];assert len(entries)==173
assets=out/"assets"/"bfit"/"app"
shutil.copytree(root/"candidate",assets)
for e in entries:
    b=(assets/e["path"]).read_bytes();assert len(b)==e["bytes"] and hashlib.sha256(b).hexdigest()==e["sha256"]
h=meta["headers"];assert h["Cache-Control"]=="no-store" and h["X-Robots-Tag"]=="noindex, nofollow"
assert "frame-ancestors 'none'" in h["Content-Security-Policy"]
for k,v in h.items():assert "\r" not in v and "\n" not in v
(out/"assets"/"_headers").write_text("/bfit/app/*\n"+"".join("  "+k+": "+v+"\n" for k,v in h.items())+"\n/bfit/app/install-worker.js\n  Service-Worker-Allowed: /bfit/app/\n")
# Worker replaces rather than appends CSP on same-origin nutrition frames.
# All API traffic is denied; no provider secrets are used by this local beta.
worker="""export default {async fetch(req,env){const p=new URL(req.url).pathname;
if(p.startsWith("/bfit/api/"))return new Response(null,{status:503,headers:{"cache-control":"no-store"}});
const r=await env.ASSETS.fetch(req);
if(p.startsWith("/bfit/app/nutrition/")&&p.endsWith(".html")&&r.ok){const h=new Headers(r.headers);const c=h.get("content-security-policy");if(!c||!c.includes("frame-ancestors 'none'"))return new Response(null,{status:503});h.set("content-security-policy",c.replace("frame-ancestors 'none'","frame-ancestors 'self'"));return new Response(r.body,{status:r.status,headers:h});}
return r;}};"""
(out/"worker.mjs").write_text(worker)
config={"name":"bfit-app","main":"worker.mjs","compatibility_date":"2026-12-08","workers_dev":True,"preview_urls":False,"assets":{"directory":"./assets","binding":"ASSETS","html_handling":"none","not_found_handling":"none","run_worker_first":["/bfit/api/*","/bfit/app/nutrition/*"]}}
(out/"wrangler.jsonc").write_text(json.dumps(config,indent=2)+"\n")
print("BFIT_LOCAL_BETA_HOST_READY",meta["candidateSeal"])
