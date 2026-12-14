"""App-only session presentation slice, derived from exact qualified Personal training package."""
import hashlib,json,pathlib,sys,zipfile
parent=pathlib.Path(sys.argv[1]);out=pathlib.Path(sys.argv[2]);assert not out.exists()
sha=lambda b:hashlib.sha256(b).hexdigest()
dump=lambda o:(json.dumps(o,sort_keys=True,indent=2)+"\n").encode()
compact=lambda o:json.dumps(o,separators=(",",":"),ensure_ascii=False).encode()
m=json.loads((parent/"manifest.json").read_bytes());zpath=parent/"PRIVATE-ONLY-netlify-project.zip"
assert sha(zpath.read_bytes())==m["projectArchiveSHA256"]=="262c60542ee0e6fd1c4126b769f9e1ff19bc626064d9c4f325b8f9e37155b496"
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
html="guides/build-your-glutes/index.html";focus="shared/focused-workout.mjs";css="shared/focused-workout.css"
# Keep the original program overview, first-workout setup, and all native inputs.
# In the app package only, replace the marketing introduction with a short
# description and an explicit link to the full public educational guide.
patch(html,'<aside class="box" aria-label="Original self-directed routine">','<aside class="box" aria-label="Original self-directed routine" data-bfit-program-commercial>')
# Exact reviewed original lead, no training rule changes.
key=base+html;original_html=files[key].decode()
import re
lead=re.compile(r'<p>I built this eight-week plan for women who want to grow their glutes,.*?</p>',re.S)
assert len(lead.findall(original_html))==1
files[key]=lead.sub('<p>8 weeks · Two leg days per week, with at least one rest day between them. Choose a week and workout below. First visit? Read the first-workout instructions before choosing a weight. <a href="https://vtrackstar.github.io/bfit/guides/build-your-glutes/" target="_blank" rel="noopener noreferrer">Read the full guide · Website</a></p>',original_html,count=1).encode()
# The compact overview uses the original native week/day picker and
# first-workout instructions. No hidden mandatory safety gates.
patch(focus,"{host,readCards,identity,guard,setView:true,title:'Build Your Glutes',overviewNodes:reviewed?overviewNodes:[],viewRoute:reviewed}",'''{host,readCards,identity,guard,setView:true,title:'Build Your Glutes',overviewNodes:reviewed?overviewNodes:[],viewRoute:reviewed,programSetup:reviewed?doc.querySelector('#training-setup'):null}''')
patch(focus,"setView=false,title='Workout',noun='Exercise',overviewNodes=[],viewRoute=false","setView=false,title='Workout',noun='Exercise',overviewNodes=[],viewRoute=false,programSetup=null")
patch(focus,"const available=()=>cards.map((card,i)=>eligible(card)?i:-1).filter(i=>i>=0);",'''const available=()=>cards.map((card,i)=>eligible(card)?i:-1).filter(i=>i>=0);
 const entry=programSetup?button(programSetup,'Start selected workout',()=>{if(!guard())return;const ready=available();if(!ready.length)return;active=true;index=ready[0];setIndex=0;route.enter();paint(true);}):null;
 if(entry){entry.className='primary bfit-program-start';entry.dataset.bfitProgramStart='true';}''')
patch(focus,"  clear();actions.replaceChildren();\n  if(!guard()||!cards.length)","  clear();actions.replaceChildren();if(entry){entry.disabled=!guard()||!available().length;entry.hidden=active&&index<cards.length;}\n  if(!guard()||!cards.length)")
# Intent hash only requests the view, not native completion. If a guard fails
# retain and scroll to setup / existing safety rather than top of guide.

# Scoped to the Glutes app-only page. Keep native symptoms and outcome,
# first-workout safety, actual fields, and finish visible. No CSS on website.
files[base+css]+=b"""
/* Program selection and active workout are distinct presentation states. */
main:has(> #training-setup):has(> #cards):has(> #gluteSafety) > header > [data-bfit-program-commercial]{display:none}
main:has(> #training-setup):has(> #cards):has(> #gluteSafety) > .bfit-starting-path{display:none}
main:has(> #training-setup):has(> #cards):has(> #gluteSafety) .bfit-program-start:not([hidden]){display:block;width:100%;min-height:48px;margin-top:1rem}
main:has(> [data-bfit-card-focus][data-bfit-active-view]):has(> #gluteSafety) > header,
main:has(> [data-bfit-card-focus][data-bfit-active-view]):has(> #gluteSafety) > .bfit-common-menu{display:none}
main:has(> [data-bfit-card-focus][data-bfit-active-view]):has(> #gluteSafety) > [data-bfit-card-focus]{scroll-margin-top:1rem}
"""
worker=base+"install-worker.js";idx=base+"app/package-inventory.json";info=base+"install/download-info.json"
head,body=original[worker].split(b"\n",1);old=json.loads(head[len(b"const COHORT="):-1]);assert old["id"]=="c51386b62e03fe5d5cb52faebd20546d674257db9a72da617ae19fdf66d5e6b1"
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
assert changed=={base+p for p in [html,focus,css,"install-worker.js","install/download-info.json","app/package-inventory.json"]}
assert all(p.startswith(base+"install/raw/") for p in files.keys()-original.keys())
out.mkdir(parents=True)
for p,b in files.items():
 dst=out/"project"/p;dst.parent.mkdir(parents=True,exist_ok=True);dst.write_bytes(b)
zpath=out/"PRIVATE-ONLY-netlify-project.zip"
with zipfile.ZipFile(zpath,"w",compression=zipfile.ZIP_DEFLATED) as z:
 for p,b in sorted(files.items()):
  zi=zipfile.ZipInfo(p,(1980,1,1,0,0,0));zi.compress_type=zipfile.ZIP_DEFLATED;z.writestr(zi,b)
m.update(parentProjectArchiveSHA256=m["projectArchiveSHA256"],projectArchiveSHA256=sha(zpath.read_bytes()),projectFiles=inventory(files),hostedVerified=False,personalProgramStartReview={"cohort":cohort["id"],"files":len(entries),"changed":sorted(changed),"rolesEnabled":["personal"],"releaseAdmission":False})
(out/"manifest.json").write_bytes(dump(m))
print("BFIT_PERSONAL_PROGRAM_START_PACKAGE_PASS",m["projectArchiveSHA256"],cohort["id"],len(entries))
