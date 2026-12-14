"""Presentation-only second Personal slice, derived from the exact qualified Personal artifact."""
import hashlib,json,pathlib,sys,zipfile
parent=pathlib.Path(sys.argv[1]);out=pathlib.Path(sys.argv[2]);assert not out.exists()
sha=lambda b:hashlib.sha256(b).hexdigest()
dump=lambda o:(json.dumps(o,sort_keys=True,indent=2)+"\n").encode()
compact=lambda o:json.dumps(o,separators=(",",":"),ensure_ascii=False).encode()
m=json.loads((parent/"manifest.json").read_bytes());zpath=parent/"PRIVATE-ONLY-netlify-project.zip"
assert sha(zpath.read_bytes())==m["projectArchiveSHA256"]=="bbae6f70fe0d66f1faba8d5b7d92d70e2aaf8c16cb34715763b479a8ce68bc90"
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
shell="app/shell.mjs";dashboard="app/training-dashboard.mjs";focus="shared/focused-workout.mjs";css="shared/focused-workout.css"
# The source registry supplies the route; no independent schedule/readiness calculation.
# Review/hold/unstarted states intentionally keep original routes. No auto start.
helper='''export function personalTrainingEntry(item,primaryAction){
 if(primaryAction!=="open-guide"||item?.status!=="saved-training")return null;
 const route={
 "first-push-up":["milestones/first-push-up/index.html#setup","milestones/first-push-up/index.html#workout","Open workout"],
 "first-pull-up":["milestones/first-pull-up/index.html#setup","milestones/first-pull-up/index.html#workout","Open workout"],
 "first-pistol-squat":["milestones/first-pistol-squat/index.html#workout","milestones/first-pistol-squat/index.html#workout","Open workout"],
 "first-5k":["milestones/first-5k/index.html","milestones/first-5k/index.html#workout","Open running workout"],
 "build-glutes":["guides/build-your-glutes/index.html","guides/build-your-glutes/index.html#bfit-start-workout","Start or continue workout"],
 "build-mobility":["guides/build-your-mobility/index.html","guides/build-your-mobility/index.html#bfit-start-workout","Start or continue workout"],
 "build-conditioning":["guides/build-your-conditioning/index.html","guides/build-your-conditioning/index.html#workout","Open today's workout"],
 "weekend-warrior":["guides/weekend-warrior/index.html","guides/weekend-warrior/index.html#cards","Choose today's session"],
 "keep-moving":["guides/50-plus/activities/index.html","guides/50-plus/activities/index.html","Choose your activity"]
 }[item.id];
 return route&&route[0]===item.path?{path:"../"+route[1],label:route[2]}:null;
}
'''
patch(dashboard,'export function homeTraining(data){return organizeTraining(data.view,data.prefs.value||emptyFocus());}',helper+'export function homeTraining(data){return organizeTraining(data.view,data.prefs.value||emptyFocus());}')
patch(dashboard,'if(o.primaryAction==="open-guide"&&o.main.status==="saved-training"&&["build-glutes","build-mobility"].includes(o.main.id))link(s,"Start or continue workout","../"+o.main.path+"#bfit-start-workout");else link(s,"Open "+o.main.title,"../"+o.main.path);','const entry=personalTrainingEntry(o.main,o.primaryAction);if(entry)link(s,entry.label,entry.path);else link(s,"Review "+o.main.title,"../"+o.main.path);')
patch(shell,'if(o.primaryAction==="open-guide"&&item.status==="saved-training"&&["build-glutes","build-mobility"].includes(item.id))external(q,"Start or continue workout","../"+item.path+"#bfit-start-workout");\n  else action(q,"Open today\'s training",()=>navigate("Today"));','const entry=dashboard.mod.personalTrainingEntry(item,o.primaryAction);if(entry)external(q,entry.label,entry.path);\n  else action(q,"Open today\'s training",()=>navigate("Today"));')
# A native push/pull workout opened in the app uses its qualified one-set view
# automatically once the original form and guard exist. No auto click or save.
patch(focus,' paint();\n const preventPrematureSubmit=', ''' if(form.ownerDocument.location.hash==='#workout'&&guard())current=startIndex;
 paint();
 const preventPrematureSubmit=''')
# The original native Glutes card stores weight/unit once and two actual rep
# inputs. Keep the input nodes and handlers; collapse one rep label at a time.
# Never hide safety, effort, substitutions, completion, or native status.
patch(focus,'function mountExerciseCards({host,readCards,identity,guard,eligible=()=>true,title=', 'function mountExerciseCards({host,readCards,identity,guard,eligible=()=>true,setView=false,title=')
patch(focus,'let cards=readCards(),scope=identity(),active=false,index=0;','let cards=readCards(),scope=identity(),active=false,index=0,setIndex=0;')
patch(focus,"const clear=()=>{for(const n of [...cards,...overviewNodes])n.classList.remove(marked);panel.removeAttribute('data-bfit-active-view');};",'''const clear=()=>{for(const n of [...cards,...overviewNodes])n.classList.remove(marked);for(const card of cards){for(const n of card.querySelectorAll('[data-bfit-set-hidden]')){n.classList.remove(marked);n.removeAttribute('data-bfit-set-hidden');}for(const n of card.querySelectorAll('[data-bfit-set-navigation]'))n.remove();}panel.removeAttribute('data-bfit-active-view');};''')
patch(focus,"active=true;index=ready[0];route.enter();paint(true);","active=true;index=ready[0];setIndex=0;route.enter();paint(true);")
patch(focus,"  if(index>0)button(actions,'Previous '+noun.toLowerCase(),()=>{index--;paint(true);});",'''  if(setView){
   const field=current.querySelector('fieldset'),nums=[...current.querySelectorAll('fieldset input[type=number]')],repLabels=nums.slice(1).map(n=>n.closest('label'));
   if(field&&nums.length===3&&repLabels.every((n,i)=>n&&n.textContent.trim()==='Set '+(i+1)+' reps')&&nums.every(n=>!n.disabled)){
    setIndex=Math.max(0,Math.min(setIndex,repLabels.length-1));
    for(const [i,n] of repLabels.entries())if(i!==setIndex){n.dataset.bfitSetHidden='true';n.classList.add(marked);}
    const nav=elem(field,'div','');nav.dataset.bfitSetNavigation='true';nav.className='bfit-focused-actions';
    const setStatus=elem(nav,'p','Set '+(setIndex+1)+' of '+repLabels.length);setStatus.tabIndex=-1;setStatus.setAttribute('role','status');
    if(setIndex>0)button(nav,'Previous set',()=>{setIndex--;paint();current.querySelector('[data-bfit-set-navigation] [role=status]')?.focus();});
    if(setIndex+1<repLabels.length)button(nav,'Next set',()=>{if(!guard()||!nums[setIndex+1].reportValidity())return;setIndex++;paint();current.querySelector('[data-bfit-set-navigation] [role=status]')?.focus();}).className='primary';
    button(nav,'Show both sets',()=>{for(const n of repLabels){n.classList.remove(marked);n.removeAttribute('data-bfit-set-hidden');}nav.remove();nums[setIndex+1].focus();});
   }
  }
  if(index>0)button(actions,'Previous '+noun.toLowerCase(),()=>{index--;setIndex=0;paint(true);});''')
patch(focus,"if(!guard())return;index++;paint(true);","if(!guard())return;index++;setIndex=0;paint(true);")
patch(focus,"if(reset){clear();active=false;index=0;scope=id;}","if(reset){clear();active=false;index=0;setIndex=0;scope=id;}")
patch(focus,"{host,readCards,identity,guard,title:'Build Your Glutes',","{host,readCards,identity,guard,setView:true,title:'Build Your Glutes',")
# Increase visible current input size without replacing native elements.
files[base+css]+=b"\n[data-bfit-set-navigation]{margin-top:.75rem;align-items:center;flex-wrap:wrap}[data-bfit-set-navigation] [role=status]{flex-basis:100%;font-weight:700;margin:.25rem 0}[data-bfit-active-view]~#cards article:not(.bfit-focus-hidden) fieldset input[type=number]{font-size:1.2rem;min-height:44px}\n"
worker=base+"install-worker.js";idx=base+"app/package-inventory.json";info=base+"install/download-info.json"
head,body=original[worker].split(b"\n",1);old=json.loads(head[len(b"const COHORT="):-1]);assert old["id"]=="5361f095f0302153bf7e06e4cfd7f220faade04716edabe353da2147d03876aa"
def record(p):
 b=files[base+p];return {"path":p,"bytes":len(b),"sha256":sha(b)}
for e in old["entries"]:
 b=original[base+e["path"]];assert sha(b)==e["sha256"] and len(b)==e["bytes"]
entries=[record(e["path"]) for e in old["entries"]];cohort={"id":sha(compact(entries)),"entries":entries};assert len(entries)==121 and cohort["id"]!=old["id"]
files[worker]=b"const COHORT="+compact(cohort)+b";\n"+body
files[info]=dump({"files":len(entries),"bytes":sum(e["bytes"] for e in entries),"releaseAdmission":False})
for e in entries:
 if e["path"].endswith(".html"):assert files[base+"install/raw/"+e["sha256"]+".bin"]==files[base+e["path"]]
spec=json.loads(original[idx]);assert spec["releaseAdmission"] is False
for e in spec["entries"]:
 b=original[base+e["path"]];assert sha(b)==e["sha256"] and len(b)==e["bytes"]
spec["entries"]=[record(e["path"]) for e in spec["entries"]];spec["stats"]={"files":len(spec["entries"]),"bytes":sum(e["bytes"] for e in spec["entries"])};files[idx]=dump(spec)
changed={p for p in original if files[p]!=original[p]}
assert changed=={base+p for p in [shell,dashboard,focus,css,"install-worker.js","install/download-info.json","app/package-inventory.json"]}
assert set(files)==set(original)
out.mkdir(parents=True)
for p,b in files.items():
 dst=out/"project"/p;dst.parent.mkdir(parents=True,exist_ok=True);dst.write_bytes(b)
zpath=out/"PRIVATE-ONLY-netlify-project.zip"
with zipfile.ZipFile(zpath,"w",compression=zipfile.ZIP_DEFLATED) as z:
 for p,b in sorted(files.items()):
  zi=zipfile.ZipInfo(p,(1980,1,1,0,0,0));zi.compress_type=zipfile.ZIP_DEFLATED;z.writestr(zi,b)
m.update(parentProjectArchiveSHA256=m["projectArchiveSHA256"],projectArchiveSHA256=sha(zpath.read_bytes()),projectFiles=inventory(files),hostedVerified=False,personalTrainingReview={"cohort":cohort["id"],"files":len(entries),"changed":sorted(changed),"rolesEnabled":["personal"],"releaseAdmission":False})
(out/"manifest.json").write_bytes(dump(m))
print("BFIT_PERSONAL_TRAINING_PACKAGE_PASS",m["projectArchiveSHA256"],cohort["id"],len(entries))
