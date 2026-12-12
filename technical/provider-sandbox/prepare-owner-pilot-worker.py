"""Create a version-upload-only layout from the exact live guest inventory."""
import hashlib,json,pathlib,shutil,urllib.request
from concurrent.futures import ThreadPoolExecutor
root=pathlib.Path("owner-pilot-host-stage");assert not root.exists()
source=pathlib.Path("combined-guest-release2-source")
dest=root/"assets"/"bfit"/"app"
shutil.copytree(source,dest)
base="https://bfit-app.trainwithbfit.workers.dev/bfit/app/"
def headers(path):
    with urllib.request.urlopen(urllib.request.Request(base+path,headers={"User-Agent":"BFit-combined-source-reconciliation/1.0","Cache-Control":"no-cache"}),timeout=20) as r:
        assert r.status==200 and r.geturl()==base+path
        return {k.lower():v for k,v in r.headers.items()}
keys=("cache-control","content-security-policy","x-content-type-options","referrer-policy","x-robots-tag","permissions-policy","x-frame-options","cross-origin-opener-policy","cross-origin-resource-policy","cross-origin-embedder-policy")
h=headers("app/index.html")
assert h["cache-control"]=="no-store" and "noindex" in h["x-robots-tag"]
assert "frame-ancestors" in h["content-security-policy"]
worker=headers("install-worker.js")
assert worker.get("service-worker-allowed")=="/bfit/app/"
for key in keys:
    assert h.get(key)==worker.get(key),("unexpected header divergence",key)
def safe(s):
    assert "\n" not in s and "\r" not in s
    return s
text="/bfit/app/*\n"+"".join("  "+k+": "+safe(h[k])+"\n" for k in keys if k in h)+"\n/bfit/app/install-worker.js\n  Service-Worker-Allowed: /bfit/app/\n"
(root/"assets"/"_headers").write_text(text)
for name in ("customer-owner-pilot-host.mjs","customer-owner-pilot-proxy.mjs"):
    shutil.copyfile(pathlib.Path("technical/provider-sandbox")/name,root/name)
config={"name":"bfit-app","main":"customer-owner-pilot-host.mjs","compatibility_date":"2026-12-08","workers_dev":True,"preview_urls":False,"assets":{"directory":"./assets","binding":"ASSETS","html_handling":"none","not_found_handling":"none","run_worker_first":["/bfit/api/*","/bfit/app/app/account.html"]},"vars":{"BFIT_OWNER_PILOT_PROXY":"disabled","BFIT_OWNER_PILOT_ENROLLMENT":"disabled"}}
(root/"wrangler.jsonc").write_text(json.dumps(config,indent=2)+"\n")
assert len([p for p in dest.rglob("*") if p.is_file()])==174
print("BFIT_OWNER_PILOT_LAYOUT_READY; existing_guest_files=174; proxy_disabled=true; enrollment_disabled=true")
