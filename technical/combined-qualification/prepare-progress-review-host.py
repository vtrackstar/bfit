"""Prepare exact qualified Progress/recovery bytes for LOCAL host review only.
Reuse the previously reviewed guest Worker and headers, not a new hosting architecture.
No production target, provider credentials, network deployment or release admission.
"""
import ast, hashlib, json, pathlib, shutil, sys

mode=sys.argv[1] if len(sys.argv)==2 else None
assert mode in ("normal","recovery")
root=pathlib.Path("qualified-archive")
candidate=root/"candidate"
review=json.loads((root/"review.json").read_text())
qualification=json.loads((root/"qualification.json").read_text())
sha=lambda b:hashlib.sha256(b).hexdigest()
blob=lambda b:hashlib.sha1(b"blob "+str(len(b)).encode()+b"\0"+b).hexdigest()
pins={
 "normal":("unified-progress","74b33d2cd38e3f9ee36b6285a5384969090dcb1a90053131a7ea3b51b0553e0b","894188e6168aa9ba03ae8a85eee416fb2882f332099941991569c664c2bfa77f",231,176,4457276),
 "recovery":("confirmation-compatible-recovery","d46e688eb090688490269a2986357a492367fc2348a9c29b025442a58e43719d","1254b55876eba22657312cc431b6a49c80b003ddab0ed45c443e738b73a418b2",229,174,4424003)
}
kind,seal,cohort_id,count,offline_count,offline_bytes=pins[mode]
assert qualification["kind"]=="qualified-review-only"
assert qualification["sourceRevision"]=="fe9b523c108e9df1d70737c0d78846756763d9f5"
assert qualification["workflowRun"]=="50957984298"
assert qualification["sourcePins"]=={"importerArtifact":17497679127,"importerRun":50942757519,"library":"06da5254eacea7701d1b8325780926bcc27af8b0","catalogBlob":"4ac54481977a8b3c6e5089bf75e179d5f7cb82d6","nutrition":"9e0f5160f1c7d8ec52d11ca7a893c9e615f02e1e"}
assert qualification["physicalDeviceAcceptance"] is False
for k in ("releaseAdmission","deploy"):
 assert qualification[k] is False and review[k] is False
for engine in ("chromium","webkit"):
 b=qualification["browsers"][engine]
 assert b=={"coreChecks":13,"offlineFailures":0,"pageErrors":0,"upgrade":True,"compatibleRecovery":True}
assert qualification[mode]=={"seal":seal,"cohort":cohort_id,"assets":count,"offlineAssets":offline_count,"offlineBytes":offline_bytes}
assert review["kind"]==kind and review["candidateSeal"]==seal and review["accountSync"] is False
raw=(candidate/"app/package-inventory.json").read_bytes()
assert sha(raw)==seal
inventory=json.loads(raw);assert inventory["releaseAdmission"] is False
entries=inventory["entries"];by_path={e["path"]:e for e in entries}
assert len(entries)==len(by_path)==count==review["stats"]["files"]
actual=set()
for f in candidate.rglob("*"):
 assert not f.is_symlink()
 if f.is_file():actual.add(f.relative_to(candidate).as_posix())
assert actual==set(by_path)|{"app/package-inventory.json"}
for e in entries:
 p=pathlib.PurePosixPath(e["path"])
 assert not p.is_absolute() and ".." not in p.parts and "\\" not in e["path"]
 b=(candidate/p).read_bytes();assert len(b)==e["bytes"] and sha(b)==e["sha256"],p
first=(candidate/"install-worker.js").read_text().splitlines()[0]
assert first.startswith("const COHORT=") and first.endswith(";")
cohort=json.loads(first[13:-1])
assert cohort["id"]==cohort_id==review["cohort"]["id"]
assert cohort["entries"]==review["cohort"]["entries"] and len(cohort["entries"])==offline_count
assert sum(e["bytes"] for e in cohort["entries"])==offline_bytes
for e in cohort["entries"]:assert e==by_path[e["path"]]
# Extract only literal, already-reviewed deployment-neutral Worker and headers.
# Do not execute the old production preparer or alter its admission flags.
source=pathlib.Path("technical/combined-qualification/prepare-personal-import-host.py").read_bytes()
assert blob(source) in ("add93e0f68e0be2f0ddbecabc1295ecea0bf058a","05adf5ff5bfb7e131a7f6eeae977a1bf07be58bf"), "Unreviewed host source"
tree=ast.parse(source.decode())
def literal(name):
 found=[node.value for node in tree.body if isinstance(node,ast.Assign) and any(isinstance(t,ast.Name) and t.id==name for t in node.targets)]
 assert len(found)==1,name
 return ast.literal_eval(found[0])
headers=literal("headers")
worker_source=literal("worker_source")
assert "frame-ancestors 'none'" in headers["Content-Security-Policy"]
assert "Account and connected services are not available" in worker_source
out=pathlib.Path("local-beta-host");assert not out.exists()
assets=out/"assets"/"bfit"/"app";shutil.copytree(candidate,assets)
(out/"assets"/"_headers").write_text("/bfit/app/*\n"+"".join("  "+k+": "+v+"\n" for k,v in headers.items())+"\n/bfit/app/install-worker.js\n  Service-Worker-Allowed: /bfit/app/\n")
(out/"worker.mjs").write_text(worker_source)
config={"name":"bfit-progress-local-review","main":"worker.mjs","compatibility_date":"2026-12-08","workers_dev":True,"preview_urls":False,"assets":{"directory":"./assets","binding":"ASSETS","html_handling":"none","not_found_handling":"none","run_worker_first":["/bfit/api/*","/bfit/app/*"]}}
(out/"wrangler.jsonc").write_text(json.dumps(config,indent=2)+"\n")
# The existing exact-byte local host checker consumes this path.
stage=pathlib.Path("athlete-first-package");assert not stage.exists()
shutil.copytree(root,stage)
receipt={"kind":"local-host-review-only","mode":mode,"sourceRevision":qualification["sourceRevision"],"workflowRun":qualification["workflowRun"],"candidateSeal":seal,"cohort":cohort_id,"files":count,"offlineAssets":offline_count,"offlineBytes":offline_bytes,"releaseAdmission":False,"deploy":False,"productionChanged":False}
(out/"host-layout-review.json").write_text(json.dumps(receipt,indent=2)+"\n")
print("BFIT_PROGRESS_LOCAL_HOST_LAYOUT "+json.dumps(receipt))
