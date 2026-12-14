"""Create a private app-only Personal entry successor. No deployment or new training authority."""
import hashlib,json,pathlib,re,sys,zipfile
parent=pathlib.Path(sys.argv[1]);out=pathlib.Path(sys.argv[2])
assert not out.exists()
sha=lambda b:hashlib.sha256(b).hexdigest()
dump=lambda o:(json.dumps(o,sort_keys=True,indent=2)+"\n").encode()
compact=lambda o:json.dumps(o,separators=(",",":"),ensure_ascii=False).encode()
m=json.loads((parent/"manifest.json").read_bytes())
zpath=parent/"PRIVATE-ONLY-netlify-project.zip"
assert sha(zpath.read_bytes())==m["projectArchiveSHA256"]=="3097584d912089a5b694199dd192cdfc3f1e1589370d03d6eb864c1aa3f1f202"
assert m["deploy"] is False and m["releaseAdmission"] is False
with zipfile.ZipFile(zpath) as z:
 names=z.namelist()
 assert len(names)==len(set(names)) and all(not p.startswith("/") and ".." not in p.split("/") and "\\" not in p for p in names)
 files={p:z.read(p) for p in names}
def inventory(f):
 return [{"path":p,"bytes":len(b),"sha256":sha(b)} for p,b in sorted(f.items())]
assert inventory(files)==m["projectFiles"]
original=dict(files);base="assets/bfit/app/"
def patch(path,a,b):
 key=base+path;s=files[key].decode()
 assert s.count(a)==1,(path,a)
 files[key]=s.replace(a,b,1).encode()
shell="app/shell.mjs";dashboard="app/training-dashboard.mjs";html="app/index.html";focus="shared/focused-workout.mjs"
patch(shell,'const tabs=["Home","Today","Train","Progress","Learn","More"];','const tabs=["Home","Personal","Today","Train","Progress","Learn","More"];')
patch(shell,'function drawHome(){','''function drawHome(){
 screen.replaceChildren();markTab();
 const intro=el("div");intro.className="home-intro";
 intro.append(el("h1","Welcome to BFit"),el("p","Choose how you use BFit."));screen.append(intro);
 const group=el("div");group.className="home-cards";screen.append(group);
 const personal=el("section");personal.className="home-feature";personal.append(el("h2","Personal"),el("p","Free programs, workouts, nutrition and progress."));group.append(personal);
 action(personal,"Enter Personal",()=>navigate("Personal"));
 for(const [title,description] of [["Client","Your coach's personalized program and check-ins."],["Athlete","Assigned training and performance."],["Coach","Programming and athlete reviews."],["Team","Group training and attendance."]]){
  const q=el("section");q.append(el("h2",title),el("p",description),el("p","Not available yet"));group.append(q);
 }
}
function drawPersonal(){''')
patch(shell,'intro.append(el("h1",hasTraining?"Welcome back to BFit":"Welcome to BFit"),el("p","Find your starting point, build your routine and make progress at your own pace."));screen.append(intro);','intro.append(el("h1","Personal"),el("p","Your training, nutrition and progress."));screen.append(intro);action(intro,"Switch mode",()=>navigate("Home"),true);')
patch(shell,'else if(hasTraining||dashboard?.data.prefs.value?.main){const q=homeCard("Continue your training","Review the next step in your main program or another guide.",true);const item=dashboard&&dashboard.mod.homeTraining(dashboard.data).main;if(item)q.append(el("p","Main program: "+item.title));action(q,"Open today\'s training",()=>navigate("Today"));}', '''else if(hasTraining||dashboard?.data.prefs.value?.main){
 const q=homeCard("Your next workout","",true),o=dashboard&&dashboard.mod.homeTraining(dashboard.data),item=o?.main;
 if(item){q.append(el("p",item.title));
  if(o.primaryAction==="open-guide"&&item.status==="saved-training"&&["build-glutes","build-mobility"].includes(item.id))external(q,"Start or continue workout","../"+item.path+"#bfit-start-workout");
  else action(q,"Open today's training",()=>navigate("Today"));
 }else action(q,"Open today's training",()=>navigate("Today"));
}''')
patch(shell,'else{const q=homeCard("Not sure where to start?","I\'ll help you find training that fits your goals, experience and schedule.",true);external(q,"Find my starting point","https://vtrackstar.github.io/bfit/start/");q.append(el("p","Opens the Training Hub. You can also explore training or learn right here."));}', '''else{const q=homeCard("Choose your first program","Pick a free program and get ready to train.",true);action(q,"Explore free programs",()=>navigate("Train"));external(q,"Help choosing a program · Website","https://vtrackstar.github.io/bfit/start/");}''')
patch(shell,'const learn=homeCard("Learn","Understand what you\'re doing and why.");action(learn,"Explore learning guides",()=>navigate("Learn"),true);','const nutrition=homeCard("Nutrition","Log food and habits.");external(nutrition,"Open nutrition","../nutrition/full-session-preview.html");const learn=homeCard("Learn","Read the original educational guides.");action(learn,"Free resource library",()=>navigate("Learn"),true);')
patch(shell,'function draw(){if(lean&&selected==="Home"){drawHome();return;}','function draw(){if(lean&&selected==="Home"){drawHome();return;}if(lean&&selected==="Personal"){drawPersonal();return;}')
patch(shell,'a.href="../"+r.path;s.append(a);}return;}','a.href=lean?"https://vtrackstar.github.io/bfit/"+r.path:"../"+r.path;if(lean){a.target="_blank";a.rel="noopener noreferrer";a.textContent+=" · Website";}s.append(a);if(lean){const saved=el("a","Open saved reading copy");saved.href="../"+r.path;saved.className="action secondary-action";s.append(saved);}}return;}')
# Keep the legacy personal storage/safety/admission logic. Role selection is navigation only.
patch(html,'<button data-tab="Home">Home</button><button data-tab="Train">Train</button>','<button data-tab="Home">Home</button><button data-tab="Personal">Personal</button><button data-tab="Train">Train</button>')
patch(html,'Public beta · Train and save your progress','Train and track your progress')
patch(dashboard,'link(s,"Open "+o.main.title,"../"+o.main.path);','''if(o.primaryAction==="open-guide"&&o.main.status==="saved-training"&&["build-glutes","build-mobility"].includes(o.main.id))link(s,"Start or continue workout","../"+o.main.path+"#bfit-start-workout");else link(s,"Open "+o.main.title,"../"+o.main.path);''')
# Explicit app start intent is view-only. Never call a native start, save or timer handler.
patch(focus,'const route=makeActiveViewRoute({panel,enabled:viewRoute,fallback:host.closest(\'#workout\')?\'#workout\':\'#title\',onExit:()=>{active=false;paint();}});', '''const intent=panel.ownerDocument.location.hash==='#bfit-start-workout';
 if(intent)panel.ownerDocument.defaultView.history.replaceState(panel.ownerDocument.defaultView.history.state,'',host.closest('#workout')?'#workout':'#title');
 const route=makeActiveViewRoute({panel,enabled:viewRoute,fallback:host.closest('#workout')?'#workout':'#title',onExit:()=>{active=false;paint();}});''')
patch(focus," paint();\n return {dispose(){observer.disconnect();route.dispose();clear();panel.remove();},state:()=>({active,index})};",''' if(intent&&viewRoute&&guard()&&available().length){active=true;index=available()[0];route.enter();paint(true);}else paint();
 return {dispose(){observer.disconnect();route.dispose();clear();panel.remove();},state:()=>({active,index})};''')
# Contextual website links only on packaged training pages. Preserve essential safety and native controls.
routes=["milestones/first-push-up/index.html","milestones/first-pull-up/index.html","milestones/first-pistol-squat/index.html","milestones/first-5k/index.html","guides/build-your-glutes/index.html","guides/build-your-mobility/index.html","guides/build-your-conditioning/index.html","guides/weekend-warrior/index.html","guides/50-plus/plan/index.html"]
for path in routes:
 key=base+path;b=files[key].decode()
 canonical=re.findall(r'<link rel="canonical" href="(https://vtrackstar\.github\.io/bfit/[^"]+)">',b)
 assert len(canonical)==1
 # Place alongside the focused panel; external reading is not required to complete a session.
 assert b.count("</head>")==1
 b=b.replace("</head>",'<meta name="bfit-education-url" content="'+canonical[0]+'"><style>.bfit-app-education{display:inline-flex;align-items:center;min-height:44px;max-width:100%;overflow-wrap:anywhere;margin-top:.5rem}</style></head>')
 files[key]=b.encode()
# Add a contextual link to every attached focus panel, even if its original action renderer repaints.
patch(focus,'const result=match[1](doc);if(result){controller=result;anchor=doc.querySelector(selectors);}};', '''const result=match[1](doc);if(result){controller=result;anchor=doc.querySelector(selectors);const education=doc.querySelector('meta[name="bfit-education-url"]')?.content;
   if(anchor&&education){const u=new URL(education);if(u.origin==='https://vtrackstar.github.io'&&u.pathname.startsWith('/bfit/')){const a=doc.createElement('a');a.className='bfit-app-education';a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Learn more · Website (opens separately)';anchor.append(a);}}}};''')
# Rebuild exact cohort and inventory; unchanged worker logic and all account/runtime/native recorder bytes.
worker=base+"install-worker.js";idx=base+"app/package-inventory.json";info=base+"install/download-info.json"
head,body=original[worker].split(b"\n",1)
old=json.loads(head[len(b"const COHORT="):-1]);assert old["id"]=="7fae8108a0957df32ded5ec0b783e1bfe0b2cddc663cd14c5682e5a59ad13de0"
def record(p):
 b=files[base+p];return {"path":p,"bytes":len(b),"sha256":sha(b)}
for e in old["entries"]:
 b=original[base+e["path"]];assert sha(b)==e["sha256"] and len(b)==e["bytes"]
entries=[record(e["path"]) for e in old["entries"]]
cohort={"id":sha(compact(entries)),"entries":entries}
assert len(entries)==121 and cohort["id"]!=old["id"]
files[worker]=b"const COHORT="+compact(cohort)+b";\n"+body
files[info]=dump({"files":len(entries),"bytes":sum(e["bytes"] for e in entries),"releaseAdmission":False})
for e in entries:
 if e["path"].endswith(".html"):files[base+"install/raw/"+e["sha256"]+".bin"]=files[base+e["path"]]
spec=json.loads(original[idx]);assert spec["releaseAdmission"] is False
for e in spec["entries"]:
 b=original[base+e["path"]];assert sha(b)==e["sha256"] and len(b)==e["bytes"]
spec["entries"]=[record(e["path"]) for e in spec["entries"]]
spec["stats"]={"files":len(spec["entries"]),"bytes":sum(e["bytes"] for e in spec["entries"])}
files[idx]=dump(spec)
changed={p for p in original if files[p]!=original[p]}
allowed={base+p for p in [shell,dashboard,html,focus,*routes,"install-worker.js","install/download-info.json","app/package-inventory.json"]}
assert changed<=allowed and all(p.startswith(base+"install/raw/") for p in files.keys()-original.keys())
assert files[base+"install/download.mjs"]==original[base+"install/download.mjs"]
assert all(files[p]==b for p,b in original.items() if p not in allowed)
out.mkdir(parents=True)
for p,b in files.items():
 dst=out/"project"/p;dst.parent.mkdir(parents=True,exist_ok=True);dst.write_bytes(b)
zpath=out/"PRIVATE-ONLY-netlify-project.zip"
with zipfile.ZipFile(zpath,"w",compression=zipfile.ZIP_DEFLATED) as z:
 for p,b in sorted(files.items()):
  zi=zipfile.ZipInfo(p,(1980,1,1,0,0,0));zi.compress_type=zipfile.ZIP_DEFLATED;z.writestr(zi,b)
m.update(parentProjectArchiveSHA256=m["projectArchiveSHA256"],projectArchiveSHA256=sha(zpath.read_bytes()),projectFiles=inventory(files),hostedVerified=False,personalHomeReview={"cohort":cohort["id"],"files":len(entries),"changed":sorted(changed),"rolesEnabled":["personal"],"releaseAdmission":False})
(out/"manifest.json").write_bytes(dump(m))
print("BFIT_PERSONAL_HOME_PACKAGE_PASS",m["projectArchiveSHA256"],cohort["id"],len(entries))
