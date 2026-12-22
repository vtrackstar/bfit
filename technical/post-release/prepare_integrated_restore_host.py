"""Stage only exact, qualified integrated guest assets for local Worker review."""
import ast,hashlib,json,pathlib,shutil,sys
from build_integrated_restore_review import verify
mode=sys.argv[1];assert mode in ("normal","recovery")
pins={"normal":("0e31164d824c3ec4ef60f3fe09f091675c676558b1b85a93468cf453249fbddd","2d6f8bbf1728f3b887fcf8a7adfbf7615de52b271f74fe51a0dd34528a6dbf21",236,181,4493885),"recovery":("cec6d57493e196e676ebb8c6eb134f61dde2904a559bfee33f1ab39e6288be57","0a62b4450ba03cc9cfbb887177e5586cc0c2259808e14ce4c3c39810fb338c2b",234,179,4460612)}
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
receipt={"kind":"integrated-local-review-only","mode":mode,"qualificationRun":51134036915,"candidateSeal":seal,"cohort":cohort_id,"files":count,"offlineFiles":offline,"releaseAdmission":False,"deploy":False,"physicalDeviceAcceptance":False}
(out/"host-layout-review.json").write_text(json.dumps(receipt,indent=2)+"\n")
print("BFIT_INTEGRATED_HOST_LAYOUT "+json.dumps(receipt))
