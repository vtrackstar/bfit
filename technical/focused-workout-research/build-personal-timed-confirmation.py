"""App-only session presentation slice, derived from exact qualified Personal training package."""
import hashlib,json,pathlib,sys,zipfile
parent=pathlib.Path(sys.argv[1]);out=pathlib.Path(sys.argv[2]);assert not out.exists()
sha=lambda b:hashlib.sha256(b).hexdigest()
dump=lambda o:(json.dumps(o,sort_keys=True,indent=2)+"\n").encode()
compact=lambda o:json.dumps(o,separators=(",",":"),ensure_ascii=False).encode()
m=json.loads((parent/"manifest.json").read_bytes());zpath=parent/"PRIVATE-ONLY-netlify-project.zip"
assert sha(zpath.read_bytes())==m["projectArchiveSHA256"]=="868db06bb1051bad61c9af5bbd9890b0d671db8c891d12be1b845645f66a9be6"
assert m["deploy"] is False and m["releaseAdmission"] is False
with zipfile.ZipFile(zpath) as z:
 names=z.namelist();assert len(names)==len(set(names)) and all(not p.startswith("/") and ".." not in p.split("/") and "\\" not in p for p in names)
 files={p:z.read(p) for p in names}
def inventory(f):
 return [{"path":p,"bytes":len(b),"sha256":sha(b)} for p,b in sorted(f.items())]
assert inventory(files)==m["projectFiles"]
original=dict(files);base="assets/bfit/app/"
def patch(path,a,b):
 key=base+path;s=files[key].decode()
 assert s.count(a)==1,(path,a)
 files[key]=s.replace(a,b,1).encode()
focus="shared/focused-workout.mjs"
# The native 5K timer starts only after a durable transaction acknowledgement.
# Observe the existing confirmed state text, never run a second timer or
# dispatch a start, pause, finish, or save. Honor explicit overview dismissal.
patch(focus," let focused=false;\n function restore(explicit=false)"," let focused=false,requested=false;\n function restore(explicit=false)")
patch(focus,"function restore(explicit=false){if(!focused)return;","function restore(explicit=false){requested=false;if(!focused)return;")
patch(focus,"  if(focused||section.hidden||!start.disabled||pause.disabled||state.textContent!=='Timer running')return;\n  focused=true;","  if(!requested||focused||section.hidden||!start.disabled||pause.disabled||state.textContent!=='Timer running')return;\n  requested=false;focused=true;")
patch(focus," start.addEventListener('click',focus);\n const observer=new MutationObserver(()=>{if(section.hidden)restore();});observer.observe(section,{attributes:true,attributeFilter:['hidden']});"," const requestFocus=()=>{if(!start.disabled&&!section.hidden)requested=true;};\n start.addEventListener('click',requestFocus,true);start.addEventListener('click',focus);\n const observer=new MutationObserver(()=>{if(section.hidden)restore();else focus();});observer.observe(section,{attributes:true,attributeFilter:['hidden']});observer.observe(state,{childList:true,subtree:true,characterData:true});observer.observe(start,{attributes:true,attributeFilter:['disabled']});observer.observe(pause,{attributes:true,attributeFilter:['disabled']});")
patch(focus,"observer.disconnect();start.removeEventListener('click',focus);previewMark.remove();","observer.disconnect();start.removeEventListener('click',requestFocus,true);start.removeEventListener('click',focus);previewMark.remove();")
worker=base+"install-worker.js";idx=base+"app/package-inventory.json";info=base+"install/download-info.json"
head,body=original[worker].split(b"\n",1);old=json.loads(head[len(b"const COHORT="):-1]);assert old["id"]=="65ae1407fcc475ab1076f99b201cd8bce16d2a3ae376e22eb443c9d01b14a0c3"
def record(p):
 b=files[base+p];return {"path":p,"bytes":len(b),"sha256":sha(b)}
for e in old["entries"]:
 b=original[base+e["path"]];assert sha(b)==e["sha256"] and len(b)==e["bytes"]
entries=[record(e["path"]) for e in old["entries"]];cohort={"id":sha(compact(entries)),"entries":entries};assert len(entries)==121 and cohort["id"]!=old["id"]
files[worker]=b"const COHORT="+compact(cohort)+b";\n"+body
files[info]=dump({"files":len(entries),"bytes":sum(e["bytes"] for e in entries),"releaseAdmission":False})
for e in entries:
 if e["path"].endswith(".html"):files[base+"install/raw/"+e["sha256"]+".bin"]=files[base+e["path"]]
spec=json.loads(original[idx]);assert spec["releaseAdmission"] is False
for e in spec["entries"]:
 b=original[base+e["path"]];assert sha(b)==e["sha256"] and len(b)==e["bytes"]
spec["entries"]=[record(e["path"]) for e in spec["entries"]];spec["stats"]={"files":len(spec["entries"]),"bytes":sum(e["bytes"] for e in spec["entries"])};files[idx]=dump(spec)
changed={p for p in original if files[p]!=original[p]}
assert changed=={base+p for p in [focus,"install-worker.js","install/download-info.json","app/package-inventory.json"]}
assert all(p.startswith(base+"install/raw/") for p in files.keys()-original.keys())
out.mkdir(parents=True)
for p,b in files.items():
 dst=out/"project"/p;dst.parent.mkdir(parents=True,exist_ok=True);dst.write_bytes(b)
zpath=out/"PRIVATE-ONLY-netlify-project.zip"
with zipfile.ZipFile(zpath,"w",compression=zipfile.ZIP_DEFLATED) as z:
 for p,b in sorted(files.items()):
  zi=zipfile.ZipInfo(p,(1980,1,1,0,0,0));zi.compress_type=zipfile.ZIP_DEFLATED;z.writestr(zi,b)
m.update(parentProjectArchiveSHA256=m["projectArchiveSHA256"],projectArchiveSHA256=sha(zpath.read_bytes()),projectFiles=inventory(files),hostedVerified=False,personalTimedConfirmationReview={"cohort":cohort["id"],"files":len(entries),"changed":sorted(changed),"rolesEnabled":["personal"],"releaseAdmission":False})
(out/"manifest.json").write_bytes(dump(m))
print("BFIT_PERSONAL_TIMED_CONFIRMATION_PACKAGE_PASS",m["projectArchiveSHA256"],cohort["id"],len(entries))
