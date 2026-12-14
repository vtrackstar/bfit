"""Build a local-only successor from the verified protected reference. Never deploy."""
import hashlib,json,pathlib,sys,shutil,zipfile,re
source=pathlib.Path(sys.argv[1]); dest=pathlib.Path(sys.argv[2])
assert source.is_dir() and not dest.exists()
sha=lambda b:hashlib.sha256(b).hexdigest()
dump=lambda o:(json.dumps(o,sort_keys=True,indent=2)+"\n").encode()
compact=lambda o:json.dumps(o,separators=(",",":"),ensure_ascii=False).encode()
files={p.relative_to(source).as_posix():p.read_bytes() for p in source.rglob("*") if p.is_file()}
assert files and all(".." not in p.split("/") and "\\" not in p for p in files)
orig=dict(files);prefix="assets/bfit/app/"
worker=prefix+"install-worker.js";inventory=prefix+"app/package-inventory.json"
info=prefix+"install/download-info.json"
first,rest=files[worker].split(b"\n",1);assert first.startswith(b"const COHORT=") and first.endswith(b";")
old=json.loads(first[len(b"const COHORT="):-1]);assert len(old["entries"])==118
assert sha(compact(old["entries"]))==old["id"]
for e in old["entries"]:
 b=files[prefix+e["path"]];assert sha(b)==e["sha256"] and len(b)==e["bytes"]
routes=["milestones/first-push-up/index.html","milestones/first-pull-up/index.html","milestones/first-pistol-squat/index.html","milestones/first-5k/index.html","guides/build-your-glutes/index.html","guides/build-your-mobility/index.html","guides/build-your-conditioning/index.html","guides/weekend-warrior/index.html","guides/50-plus/plan/index.html"]
module="shared/focused-workout.mjs";css="shared/focused-workout.css";entry="shared/focused-workout-entry.mjs"
root=pathlib.Path("technical/focused-workout-research")
assert not any(prefix+x in files for x in [module,css,entry])
files[prefix+module]=(root/"focused-workout.mjs").read_bytes()
files[prefix+css]=(root/"focused-workout.css").read_bytes()
files[prefix+entry]=b'import {installFocusedEntry} from "./focused-workout.mjs";\ninstallFocusedEntry();\n'
reviewed={e["path"] for e in old["entries"]}
assert set(routes)<=reviewed
for route in routes:
 path=prefix+route;b=files[path];assert b.count(b"</head>")==1 and b.count(b"</body>")==1
 rel="../"*route.count("/")+"shared/"
 files[path]=b.replace(b"</head>",('<link rel="stylesheet" href="'+rel+'focused-workout.css"></head>').encode()).replace(b"</body>",('<script type="module" src="'+rel+'focused-workout-entry.mjs"></script></body>').encode())
def record(path):
 b=files[prefix+path];return {"path":path,"bytes":len(b),"sha256":sha(b)}
# Preserve the original worker's exact verified-download and raw HTML transport implementation.
entries=[record(p) for p in sorted(reviewed|{module,css,entry})]
assert len(entries)==121 and sum(e["bytes"] for e in entries)<5_000_000
new={"id":sha(compact(entries)),"entries":entries}
assert new["id"]!=old["id"] and info[len(prefix):] not in reviewed
files[worker]=b"const COHORT="+compact(new)+b";\n"+rest
files[info]=dump({"files":len(entries),"bytes":sum(e["bytes"] for e in entries),"releaseAdmission":False})
for e in entries:
 if e["path"].endswith(".html"):
  alias=prefix+"install/raw/"+e["sha256"]+".bin"
  b=files[prefix+e["path"]];assert alias not in files or files[alias]==b;files[alias]=b
inv=json.loads(orig[inventory]);assert inv["releaseAdmission"] is False
original_paths=[e["path"] for e in inv["entries"]];assert len(set(original_paths))==len(original_paths)
for e in inv["entries"]:
 b=orig[prefix+e["path"]];assert sha(b)==e["sha256"] and len(b)==e["bytes"]
inv["entries"]=[record(p) for p in sorted(set(original_paths)|{module,css,entry})]
inv["stats"]={"files":len(inv["entries"]),"bytes":sum(e["bytes"] for e in inv["entries"])}
files[inventory]=dump(inv)
allowed={prefix+p for p in routes+[module,css,entry,"install-worker.js","install/download-info.json","app/package-inventory.json"]}
changed={p for p in orig if files[p]!=orig[p]}
assert changed<=allowed and {prefix+p for p in routes}<=changed
assert all(p in allowed or p.startswith(prefix+"install/raw/") for p in files.keys()-orig.keys())
assert all(files[p]==b for p,b in orig.items() if p not in allowed)
# No provider configuration or canonical workout/runtime JS changes.
for p,b in files.items():
 f=dest/p;f.parent.mkdir(parents=True,exist_ok=True);f.write_bytes(b)
report={"scope":"isolated focused workout presentation derivative","releaseAdmission":False,"deploy":False,"parentCohort":old["id"],"candidateCohort":new["id"],"cohortFiles":len(entries),"cohortBytes":sum(e["bytes"] for e in entries),"changed":sorted(changed),"added":sorted(files.keys()-orig.keys()),"projectFiles":[{"path":p,"bytes":len(b),"sha256":sha(b)} for p,b in sorted(files.items())]}
(dest.parent/"focused-review.json").write_bytes(dump(report))
print("BFIT_FOCUSED_PACKAGE_BUILD_PASS",new["id"],len(entries),report["cohortBytes"])
