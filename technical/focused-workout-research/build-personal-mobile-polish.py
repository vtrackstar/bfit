"""App-only session presentation slice, derived from exact qualified Personal training package."""
import hashlib,json,pathlib,sys,zipfile
parent=pathlib.Path(sys.argv[1]);out=pathlib.Path(sys.argv[2]);assert not out.exists()
sha=lambda b:hashlib.sha256(b).hexdigest()
dump=lambda o:(json.dumps(o,sort_keys=True,indent=2)+"\n").encode()
compact=lambda o:json.dumps(o,separators=(",",":"),ensure_ascii=False).encode()
m=json.loads((parent/"manifest.json").read_bytes());zpath=parent/"PRIVATE-ONLY-netlify-project.zip"
assert sha(zpath.read_bytes())==m["projectArchiveSHA256"]=="02734ae2dea8666cf01309bf9ff8b4ba9e80bbcf4c3bafd2aab247b3a06fab6b"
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
html="app/index.html";shell="app/shell.mjs"
# Keep all reviewed data/safety branches and native links. Reorder only the
# optional help and mode switch so the first useful action comes first.
patch(shell,'screen.append(intro);action(intro,"Switch mode",()=>navigate("Home"),true);','screen.append(intro);')
patch(shell,'help.append(steps,el("p","No account is needed. Workouts are saved in this browser, not online. Keep a copy of your saved records from More."));screen.append(help);','help.append(steps,el("p","No account is needed. Workouts are saved in this browser, not online. Keep a copy of your saved records from More."));')
patch(shell,' const today=homeCard("Today",',' group.append(help);action(help,"Switch mode",()=>navigate("Home"),true);\n const today=homeCard("Today",')
# Switch mode must remain independently visible, not inside a closed disclosure.
patch(shell,'group.append(help);action(help,"Switch mode",()=>navigate("Home"),true);','const helpWrap=el("div");helpWrap.className="personal-help";helpWrap.append(help);action(helpWrap,"Switch mode",()=>navigate("Home"),true);group.append(helpWrap);')
patch(shell,'["Follow your routine","Open your guide and follow its workout instructions at a comfortable starting level."]','["Follow your routine","Open your workout and follow the instructions at a comfortable starting level."]')
patch(shell,'Wait for the guide to confirm your save before leaving.','Wait for the app to confirm your save before leaving.')
# Canonical role colors and corner sizes; only compact app shell, not guides.
patch(html,'</head>','''<style id="bfit-mobile-first-closeout">
html[data-bfit-launch="local-first"] #screen h1,html[data-bfit-launch="local-first"] #screen h2{color:#b8ddf2}
html[data-bfit-launch="local-first"] #screen section{border-radius:12px}
html[data-bfit-launch="local-first"] #screen :is(button,.action){border-radius:10px}
.personal-help{grid-column:1/-1;display:grid;gap:.5rem}
.personal-help .home-help{margin:0}
@media(max-width:360px) and (min-height:481px){
html[data-bfit-launch="local-first"] header{padding:10px 16px}
html[data-bfit-launch="local-first"] header p{margin:.25rem 0}
html[data-bfit-launch="local-first"] #screen h1{margin:.5rem 0}
html[data-bfit-launch="local-first"] .navigation{position:sticky;bottom:0;flex-wrap:nowrap}
html[data-bfit-launch="local-first"] .navigation button{font-size:12px;min-width:0;min-height:44px;overflow-wrap:normal;padding:6px 2px}
}
</style></head>''')
worker=base+"install-worker.js";idx=base+"app/package-inventory.json";info=base+"install/download-info.json"
head,body=original[worker].split(b"\n",1);old=json.loads(head[len(b"const COHORT="):-1]);assert old["id"]=="baeac942459af933332cef7263772ae8d3ef358ff04ab75cdfd1265a796529eb"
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
assert changed=={base+p for p in [html,shell,"install-worker.js","install/download-info.json","app/package-inventory.json"]}
assert all(p.startswith(base+"install/raw/") for p in files.keys()-original.keys())
out.mkdir(parents=True)
for p,b in files.items():
 dst=out/"project"/p;dst.parent.mkdir(parents=True,exist_ok=True);dst.write_bytes(b)
zpath=out/"PRIVATE-ONLY-netlify-project.zip"
with zipfile.ZipFile(zpath,"w",compression=zipfile.ZIP_DEFLATED) as z:
 for p,b in sorted(files.items()):
  zi=zipfile.ZipInfo(p,(1980,1,1,0,0,0));zi.compress_type=zipfile.ZIP_DEFLATED;z.writestr(zi,b)
m.update(parentProjectArchiveSHA256=m["projectArchiveSHA256"],projectArchiveSHA256=sha(zpath.read_bytes()),projectFiles=inventory(files),hostedVerified=False,personalMobilePolishReview={"cohort":cohort["id"],"files":len(entries),"changed":sorted(changed),"rolesEnabled":["personal"],"releaseAdmission":False})
(out/"manifest.json").write_bytes(dump(m))
print("BFIT_PERSONAL_MOBILE_POLISH_PACKAGE_PASS",m["projectArchiveSHA256"],cohort["id"],len(entries))
