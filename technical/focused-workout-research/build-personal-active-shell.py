"""App-only session presentation slice, derived from exact qualified Personal training package."""
import hashlib,json,pathlib,sys,zipfile
parent=pathlib.Path(sys.argv[1]);out=pathlib.Path(sys.argv[2]);assert not out.exists()
sha=lambda b:hashlib.sha256(b).hexdigest()
dump=lambda o:(json.dumps(o,sort_keys=True,indent=2)+"\n").encode()
compact=lambda o:json.dumps(o,separators=(",",":"),ensure_ascii=False).encode()
m=json.loads((parent/"manifest.json").read_bytes());zpath=parent/"PRIVATE-ONLY-netlify-project.zip"
assert sha(zpath.read_bytes())==m["projectArchiveSHA256"]=="1a4b69720b80f822e2e44fbbfa842cec711712086228510fb020cc633697c916"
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
# A stable app-only navigation bar, independent of the native renderer.
# Do not add a leave link during an active native timer or unsaved workout.
# Education links already open separately and keep the original app context.
patch(focus,"const result=match[1](doc);if(result){controller=result;anchor=doc.querySelector(selectors);const education=",'''const result=match[1](doc);if(result){controller=result;anchor=doc.querySelector(selectors);
   if(anchor){anchor.classList.add('bfit-app-session-panel');const badge=doc.createElement('p');badge.className='bfit-app-session-label';badge.textContent='PERSONAL · TRAINING';anchor.prepend(badge);}
   const education=''')
# Only dedicated active forms/cards, never wholesale hide native safety or status.
# Put generated navigation below the active native input, not above it.
patch(focus,"const current=cards[index];status.textContent=noun+' '+(index+1)+' of '+cards.length+' · '+current.querySelector('h3').textContent;",'''const current=cards[index];status.textContent=noun+' '+(index+1)+' of '+cards.length+' · '+current.querySelector('h3').textContent;
  panel.style.setProperty('--bfit-session-progress',((index+1)/cards.length*100)+'%');''')
patch(focus,"panel.dataset.bfitActiveView='true';for(const n of overviewNodes)hide(n,true);",'''panel.dataset.bfitActiveView='true';panel.style.setProperty('--bfit-session-progress',((current+1)/steps.length*100)+'%');for(const n of overviewNodes)hide(n,true);''')
# Education links must not hide the native summary label of a details disclosure.
patch(focus,"anchor.append(a);}}}};",'''anchor.append(a);}}}};
'''.strip()) if False else None
# A return link is visible on the guide overview and never embedded in the
# focused form. Explicit warning preserves user agency without implying draft save.
# Insert on reviewed app-only pages (not on original public website).
routes=["milestones/first-push-up/index.html","milestones/first-pull-up/index.html","milestones/first-pistol-squat/index.html","milestones/first-5k/index.html","guides/build-your-glutes/index.html","guides/build-your-mobility/index.html","guides/build-your-conditioning/index.html","guides/weekend-warrior/index.html","guides/50-plus/plan/index.html"]
for path in routes:
 key=base+path;s=files[key].decode()
 assert s.count("</body>")==1
 relative="../"*path.count("/")+"app/index.html#personal"
 # Open app home separately; active timer / form is not navigated away.
 # Visible on all native screens, including setup and safety-held states.
 link='<nav class="bfit-app-return" aria-label="Personal training navigation"><a href="'+relative+'" target="_blank" rel="noopener">Personal home (opens separately)</a></nav>'
 assert "<body" in s
 start=s.index(">",s.index("<body"))+1
 files[key]=(s[:start]+link+s[start:]).encode()
files[base+css]+=b"""
/* Common app-only session presentation. No selectors hide native safety or actual fields. */
.bfit-app-return{display:flex;justify-content:flex-start;max-width:100%;padding:.5rem 1rem}
.bfit-app-return a{display:inline-flex;align-items:center;min-height:44px;font-weight:650;overflow-wrap:anywhere}
.bfit-app-session-label{font-size:.75rem!important;letter-spacing:.08em;font-weight:700;color:var(--bfit-heading,currentColor);margin:0 0 .5rem!important}
.bfit-app-session-panel.bfit-focused-panel{border:1px solid var(--bfit-line,#75938b);padding:1rem;min-width:0}
.bfit-app-session-panel[data-bfit-active-view]::before{content:'';display:block;width:100%;height:5px;border-radius:8px;margin-bottom:.8rem;background:linear-gradient(to right,var(--bfit-action,#a7e3aa) var(--bfit-session-progress,0%),var(--bfit-line,#75938b) var(--bfit-session-progress,0%))}
.bfit-app-session-panel[data-bfit-active-view] h2{font-size:1.25rem;margin-bottom:.35rem}
.bfit-app-session-panel[data-bfit-active-view] [role=status]{font-size:1.1rem;font-weight:650}
.bfit-app-session-panel .bfit-focused-actions button.primary{flex:1 1 100%;min-height:48px!important}
.bfit-app-session-panel .bfit-focused-actions button{flex:1 1 auto}
@media(prefers-reduced-motion:reduce){.bfit-app-session-panel{scroll-behavior:auto}}
"""
worker=base+"install-worker.js";idx=base+"app/package-inventory.json";info=base+"install/download-info.json"
head,body=original[worker].split(b"\n",1);old=json.loads(head[len(b"const COHORT="):-1]);assert old["id"]=="a19dfae50798142333ec4694aeb9542c34bab09220e5a965a5e7ee6681fb453a"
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
assert changed=={base+p for p in [focus,css,*routes,"install-worker.js","install/download-info.json","app/package-inventory.json"]}
assert all(p.startswith(base+"install/raw/") for p in files.keys()-original.keys())
out.mkdir(parents=True)
for p,b in files.items():
 dst=out/"project"/p;dst.parent.mkdir(parents=True,exist_ok=True);dst.write_bytes(b)
zpath=out/"PRIVATE-ONLY-netlify-project.zip"
with zipfile.ZipFile(zpath,"w",compression=zipfile.ZIP_DEFLATED) as z:
 for p,b in sorted(files.items()):
  zi=zipfile.ZipInfo(p,(1980,1,1,0,0,0));zi.compress_type=zipfile.ZIP_DEFLATED;z.writestr(zi,b)
m.update(parentProjectArchiveSHA256=m["projectArchiveSHA256"],projectArchiveSHA256=sha(zpath.read_bytes()),projectFiles=inventory(files),hostedVerified=False,personalActiveShellReview={"cohort":cohort["id"],"files":len(entries),"changed":sorted(changed),"rolesEnabled":["personal"],"releaseAdmission":False})
(out/"manifest.json").write_bytes(dump(m))
print("BFIT_PERSONAL_ACTIVE_SHELL_PASS",m["projectArchiveSHA256"],cohort["id"],len(entries))
