"""App-only session presentation slice, derived from exact qualified Personal training package."""
import hashlib,json,pathlib,sys,zipfile
parent=pathlib.Path(sys.argv[1]);out=pathlib.Path(sys.argv[2]);assert not out.exists()
sha=lambda b:hashlib.sha256(b).hexdigest()
dump=lambda o:(json.dumps(o,sort_keys=True,indent=2)+"\n").encode()
compact=lambda o:json.dumps(o,separators=(",",":"),ensure_ascii=False).encode()
m=json.loads((parent/"manifest.json").read_bytes());zpath=parent/"PRIVATE-ONLY-netlify-project.zip"
assert sha(zpath.read_bytes())==m["projectArchiveSHA256"]=="71bb568dde8713e93634fb37e788f3adefedf120427042954a2168b2559b2fe3"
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
focus="shared/focused-workout.mjs";css="shared/focused-workout.css"
mob="guides/build-your-mobility/index.html";weekend="guides/weekend-warrior/index.html"
# Retain actual native setup, safety, storage status, and movement cues.
# Put the selected-workout entry after the original setup form (not in it).
patch(focus,"noun:'Movement',overviewNodes,viewRoute:true}","noun:'Movement',overviewNodes,viewRoute:true,programSetup:reviewed?setupSection:null}")
# Generated action belongs to the controller lifecycle, and does not persist.
patch(focus,"return {dispose(){observer.disconnect();route.dispose();clear();panel.remove();},state:()=>({active,index})};","return {dispose(){observer.disconnect();route.dispose();clear();entry?.remove();panel.remove();},state:()=>({active,index})};")

# Only native-reviewed presentation nodes; restore on overview/back.
# Explicit entry text clarifies that opening the chosen session is not logging it.
patch(focus,"'Choose your next workout or open a session below.'","'Choose your next workout or select a session below.'")
# Use actual native session buttons, not a new timer/record engine.
# The installed transactional routine performs native onclick asynchronously.
# Retain only the explicit requested card ID while the native transaction is
# pending; enter the presentation only after the native open state and
# confirmed, non-inert page are observed. No native callback or writer change.
patch(focus,"let active=null,scope=week.value,disposed=false,requested=null;","let active=null,scope=week.value,disposed=false,requested=null,pending=null;")
patch(focus,"chosen.querySelector('.body')?.hidden;","chosen.querySelector('.panel')?.hidden;")
patch(focus," function beforeClick(e){if(e.target.closest('#start'))requested=cards().find(n=>'Open '+n.querySelector('h2 button').textContent===start.textContent)?.id??null;}",''' const main=host.closest('main');
 const ready=()=>!main?.inert&&!start.disabled&&doc.querySelector('#bfit-routine-transaction-status')?.textContent==='Records checked and saved on this device.';
 function beforeClick(e){
  if(!ready())return;
  const card=e.target.closest('#cards > section'),toggle=card?.querySelector('h2 button');
  if(e.target.closest('#start'))requested=cards().find(n=>'Open '+n.querySelector('h2 button').textContent===start.textContent)?.id??null;
  else if(toggle?.contains(e.target))requested=toggle.getAttribute('aria-expanded')==='true'?null:card.id;
  else return;
  pending={id:requested,week:week.value};requested=null;
 }
 function acknowledge(){
  if(!pending||!ready())return;
  const req=pending;pending=null;
  const selected=cards().find(n=>n.id===req.id&&n.querySelector('h2 button').getAttribute('aria-expanded')==='true'&&!n.querySelector('.panel').hidden);
  active=req.week===week.value&&selected?selected.id:null;scope=week.value;paint();if(active)focusPrompt(status,panel);
 }''')
patch(focus,"  const wasStart=e.target.closest('#start'),card=e.target.closest('#cards > section');\n  if(!wasStart&&!card?.querySelector('h2 button')?.contains(e.target))return;\n  const opened=cards().filter(n=>n.querySelector('h2 button').getAttribute('aria-expanded')==='true'&&!n.querySelector('.body')?.hidden);\n  // Only use native open state; do not programmatically close other cards or affect safety accounting.\n  const selected=card&&opened.includes(card)?card:wasStart?opened.find(n=>n.id===requested):null;requested=null;\n  active=selected?.id??null;scope=week.value;paint();if(active)focusPrompt(status,panel);","  acknowledge();")
patch(focus,"let last=cards();const obs=new MutationObserver(()=>{const next=cards();if(start.disabled||week.value!==scope||next.length!==last.length||next.some((n,i)=>n!==last[i])){active=null;scope=week.value;last=next;paint();}});","let last=cards();const obs=new MutationObserver(()=>{const next=cards();if(start.disabled||week.value!==scope||next.length!==last.length||next.some((n,i)=>n!==last[i])){active=null;scope=week.value;last=next;paint();}if(pending&&start.disabled){pending=null;}acknowledge();});")
patch(focus,"obs.observe(host,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','disabled']});obs.observe(start,{attributes:true,attributeFilter:['disabled']});","obs.observe(host,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','disabled','aria-expanded']});obs.observe(start,{attributes:true,attributeFilter:['disabled']});if(main)obs.observe(main,{attributes:true,attributeFilter:['inert']});")

# App-only compact introductions. Preserve rules, exact tested prefixes and
# required cues. The canonical long-form website pages are untouched.
patch(mob,"You can start here without reading the Mobility Guide first. If you're curious about why these exercises work, the guide is available whenever you need it.","You can start here without reading the Mobility Guide first. Read the full guide for more detail.")
patch(weekend,'<aside class="box" aria-label="Original self-directed routine">','<aside class="box" aria-label="Original self-directed routine" data-bfit-program-commercial>')
patch(weekend,"I built this four-week plan for people who can fit 15–20 minutes at home on workdays and one gym visit on a day off. Use your log to decide when to add a rep or try a heavier weight. New here? Choose your days below, then open the first home workout. Start with 15 minutes if you are unsure. For example, you could train at home on Tuesday and Thursday and visit the gym on Saturday. Choose different days if they fit your schedule better.","I built this four-week plan for two 15–20-minute home sessions and one gym visit each week. Choose your days, then open your first home workout. Start with 15 minutes if unsure. Use your log to decide when to add a rep or try a heavier weight. <a href=\"https://vtrackstar.github.io/bfit/guides/weekend-warrior/\" target=\"_blank\" rel=\"noopener noreferrer\">Read the full guide · Website</a>.")
# Active views only: scope rules by exact native IDs, never hide safety or
# native timer/finish/record controls. Do not hide the mobility movement cue.
files[base+css]+=b"""
main:has(> #training-setup):has(> #manual-safety) > header > [data-bfit-program-commercial]{display:none}
main:has(> [data-bfit-weekend-focus][data-bfit-active-view]):has(> #manual-safety) > header,
main:has(> [data-bfit-weekend-focus][data-bfit-active-view]):has(> #manual-safety) > .bfit-common-menu,
main:has(> [data-bfit-weekend-focus][data-bfit-active-view]):has(> #manual-safety) > .bfit-starting-path,
main:has(> #workout > [data-bfit-card-focus][data-bfit-active-view]):has(> section.safety) > .bfit-starting-path{display:none}
main:has(> #workout > #cards) .bfit-program-start:not([hidden]){display:block;width:100%;min-height:48px;margin-top:1rem}
"""
worker=base+"install-worker.js";idx=base+"app/package-inventory.json";info=base+"install/download-info.json"
head,body=original[worker].split(b"\n",1);old=json.loads(head[len(b"const COHORT="):-1]);assert old["id"]=="49a5b1b3ff54256dd3557c51f862fcbc7ae6ae8d5744c67c6717351ca1ee4a78"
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
assert changed=={base+p for p in [mob,weekend,focus,css,"install-worker.js","install/download-info.json","app/package-inventory.json"]}
assert all(p.startswith(base+"install/raw/") for p in files.keys()-original.keys())
out.mkdir(parents=True)
for p,b in files.items():
 dst=out/"project"/p;dst.parent.mkdir(parents=True,exist_ok=True);dst.write_bytes(b)
zpath=out/"PRIVATE-ONLY-netlify-project.zip"
with zipfile.ZipFile(zpath,"w",compression=zipfile.ZIP_DEFLATED) as z:
 for p,b in sorted(files.items()):
  zi=zipfile.ZipInfo(p,(1980,1,1,0,0,0));zi.compress_type=zipfile.ZIP_DEFLATED;z.writestr(zi,b)
m.update(parentProjectArchiveSHA256=m["projectArchiveSHA256"],projectArchiveSHA256=sha(zpath.read_bytes()),projectFiles=inventory(files),hostedVerified=False,personalProgramFamilyReview={"cohort":cohort["id"],"files":len(entries),"changed":sorted(changed),"rolesEnabled":["personal"],"releaseAdmission":False})
(out/"manifest.json").write_bytes(dump(m))
print("BFIT_PERSONAL_PROGRAM_FAMILY_PACKAGE_PASS",m["projectArchiveSHA256"],cohort["id"],len(entries))
