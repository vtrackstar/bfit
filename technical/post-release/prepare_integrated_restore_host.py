"""Stage only exact, qualified integrated guest assets for local Worker review."""
import ast,hashlib,json,pathlib,shutil,sys
from build_integrated_restore_review import verify
mode=sys.argv[1];assert mode in ("normal","recovery")
pins={"normal":("0e0f2291fdeb234b6e46ddb487737f01b29189709bd39d276667e4d19a3d12e6","7112ccb68a7245b6491886d58ba3c9ccfbcc5e3621d7a831a5441094181b655b",236,181,4494114),"recovery":("d9c840124d49f40dfe7a6d1ef3b59d15965e7a3661275bce28ae0b610d4d7fb5","63179be56b00265d198f28e8819a664442f075e007ad392cf09b093913ae6efb",234,179,4460841)}
seal,cohort_id,count,offline,offline_bytes=pins[mode]
roots=[pathlib.Path("qualified-"+engine) for engine in ("chromium","webkit")]
for root,engine in zip(roots,("chromium","webkit")):
 candidate=root/("integrated-"+mode)
 manifest,cohort,_=verify(candidate,seal,count,offline)
 assert cohort["id"]==cohort_id and sum(e["bytes"] for e in cohort["entries"])==offline_bytes
 receipt=json.loads((root/("integrated-"+mode+"-receipt.txt")).read_text().split("BFIT_INTEGRATED_RESTORE_REVIEW ",1)[1])
 assert receipt["candidateSeal"]==seal and receipt["cohort"]==cohort_id and receipt["deploy"] is False and receipt["releaseAdmission"] is False
 browser=json.loads((root/"artifacts/integrated-restore-browser"/(engine+".json")).read_text())
 assert browser["passed"] is True and browser["expectedSeal"]==pins["normal"][0]
 assert browser["approvalUI"]["recordsRestored"]==7 and browser["approvalUI"]["reloadPreserved"] is True
 assert browser["firstUseRestore"]["actualOnboarding"] is True and browser["firstUseRestore"]["downloadedCheckpoint"] is True and browser["firstUseRestore"]["admissionPreserved"] is True
 ux=json.loads((root/"artifacts/integrated-ux"/engine/"report.json").read_text())
 assert ux["seal"]==pins["normal"][0] and ux["engine"]==engine and len(ux["checks"])==52 and ux["findings"]==[] and ux["errors"]==[]
 assert {(v["screen"],v["width"]) for v in ux["checks"]}=={(screen,width) for screen in ("today","train","progress-Basics","progress-Training","progress-Nutrition","more","import","workouts","nutrition","library","download","backup","restore") for width in (320,390,768,1440)}
 evidence=json.loads((root/"artifacts/integrated-restore-offline"/engine/"offline-restore-report.json").read_text())
 assert evidence["offline"] and evidence["sourcePreserved"] and evidence["sidecarsPreserved"] and evidence["workoutVisible"] and evidence["nutritionVisible"] and evidence["releaseAdmission"] is False
src=pathlib.Path("technical/combined-qualification/prepare-personal-import-host.py").read_bytes()
blob=hashlib.sha1(b"blob "+str(len(src)).encode()+b"\0"+src).hexdigest()
assert blob in ("add93e0f68e0be2f0ddbecabc1295ecea0bf058a","05adf5ff5bfb7e131a7f6eeae977a1bf07be58bf")
tree=ast.parse(src.decode())
def literal(name):
 found=[node.value for node in tree.body if isinstance(node,ast.Assign) and any(isinstance(t,ast.Name) and t.id==name for t in node.targets)]
 assert len(found)==1
 return ast.literal_eval(found[0])
headers,worker=literal("headers"),literal("worker_source")
assert "frame-ancestors 'none'" in headers["Content-Security-Policy"]
assert "Account and connected services are not available" in worker
out=pathlib.Path("local-beta-host");assert not out.exists()
candidate=roots[0]/("integrated-"+mode)
shutil.copytree(candidate,out/"assets/bfit/app")
(out/"assets/_headers").write_text("/bfit/app/*\n"+"".join("  "+k+": "+v+"\n" for k,v in headers.items())+"\n/bfit/app/install-worker.js\n  Service-Worker-Allowed: /bfit/app/\n")
(out/"worker.mjs").write_text(worker)
config={"name":"bfit-integrated-local-review","main":"worker.mjs","compatibility_date":"2026-12-08","workers_dev":True,"preview_urls":False,"assets":{"directory":"./assets","binding":"ASSETS","html_handling":"none","not_found_handling":"none","run_worker_first":["/bfit/api/*","/bfit/app/*"]}}
(out/"wrangler.jsonc").write_text(json.dumps(config,indent=2)+"\n")
stage=pathlib.Path("athlete-first-package");shutil.copytree(candidate,stage/"candidate")
(stage/"review.json").write_text(json.dumps({"stats":manifest["stats"],"cohort":cohort}))
receipt={"kind":"integrated-local-review-only","mode":mode,"qualificationRun":51138084816,"candidateSeal":seal,"cohort":cohort_id,"files":count,"offlineFiles":offline,"releaseAdmission":False,"deploy":False,"physicalDeviceAcceptance":False}
(out/"host-layout-review.json").write_text(json.dumps(receipt,indent=2)+"\n")
print("BFIT_INTEGRATED_HOST_LAYOUT "+json.dumps(receipt))
