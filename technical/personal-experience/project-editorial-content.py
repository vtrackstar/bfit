"""Project exact reviewed editorial content onto the retained native package.
No deployment authority; existing historical reading releases, controllers'
execution logic, record schemas, and cache paths are preserved.
"""
import difflib, hashlib, json, pathlib, re, subprocess, sys, zipfile
P=pathlib.Path
BASE="87580e8f0712785f66c06127c0f77773b17d90ee"
EDIT="afcb6395bc576e3bfc3638d76dc0f5a7cab3a566"
LIB="e9d14bf901ac6220dab1393199ed340cf5331d95"
ARCHIVE="d3298d0eb2443ba6af9c1136c374431320a233eec8b50661c6c92f154a6bc228"
PARENT="6fcf1f0f29cf44d93b3bc063afc847eb825acb42d4ecbdcbb6daf088d1167150"
PREFIX="_temp/bfit-connected-personal/normal/"
INV="app/package-inventory.json"
def digest(b):return hashlib.sha256(b).hexdigest()
def compact(x):return json.dumps(x,ensure_ascii=False,separators=(",",":")).encode()
def pretty(x):return json.dumps(x,ensure_ascii=False,indent=2).encode()
def git(*args):return subprocess.check_output(["git",*args])
def tokens(s):return re.findall(r"<[^<>\n]*>|[^<>\n]+|\n|[<>]",s)
def once(s,a,b):
    assert s.count(a)==1,("unique package seam",a[:180],s.count(a))
    return s.replace(a,b,1)
def section(s,id):
    m=list(re.finditer(r'<section id="'+re.escape(id)+r'">[\s\S]*?</section>',s));assert len(m)==1,(id,len(m));return m[0].group()
ROUTES={
 "milestones/first-push-up/index.html":"milestones/first-push-up/native-transaction-controller.js",
 "milestones/first-pull-up/index.html":"milestones/first-pull-up/native-transaction-controller.js",
 "guides/conditioning/preview.mjs":"guides/conditioning/transactional-preview.mjs",
}
VARIANTS={
 ("guides/50-plus/plan/index.html","Stop for pain, dizziness or uncertainty. Recent or repeated falls or unexplained dizziness require professional guidance before new exercise."):("If you've had recent falls, repeated falls, or unexplained dizziness, speak to a clinician before trying standing exercises or a new routine.","If a movement hurts or you experience dizziness or unclear symptoms, stop and consult a qualified healthcare professional before returning to affected exercise. Recent or repeated falls or unexplained dizziness require professional guidance before new exercise."),
 ("guides/build-your-conditioning/index.html","Build stamina with a familiar activity and a plan that adapts to your recovery."):("Choose an activity you already know, such as walking or cycling. Find a starting workout at an effort you can manage, then learn how to repeat or adjust it based on what you complete and how you recover.",None),
 ("guides/build-your-mobility/index.html","Practice comfortable movement and control in a short routine."):("Choose a short routine for your whole body or a movement you want to practice. I'll help you find exercises that suit you and show you how to repeat them.",None),
 ("guides/build-your-glutes/index.html","Two leg days per week. Build your glutes over eight weeks."):("8 weeks · Two leg days per week, with at least one rest day between them.","An eight-week routine with two leg workouts each week to practice exercises that train your glutes. Leave at least one rest day between leg workouts."),
 ("milestones/first-pull-up/index.html","Build toward your first pull-up using assistance you can control."):("Build toward one pull-up from a dead hang. A dead hang is the starting position: hang still from the bar with your arms straight and your feet off the ground. I’ll help you choose enough assistance to practice, then reduce that help as you get stronger.","Learn how to perform a pull-up from a dead hang. A dead hang is the starting position: hang still from the bar with your arms straight and your feet off the ground. Practice with enough assistance to complete controlled repetitions. Gradually reduce the help as you get stronger."),
}
def project_text(path,before,after,packaged):
    sections=[]
    if path=="guides/foundation/example-week.html":
        for id in ("learn","strength-decisions"):
            old,new=section(before,id),section(after,id);cur=section(packaged,id)
            assert not re.search(r"<(?:script|form|input|button)\b",new,re.I)
            packaged=once(packaged,cur,new);before=once(before,old,f"<editorial-section-{id}/>");after=once(after,new,f"<editorial-section-{id}/>");sections.append(id)
    aa,bb=tokens(before),tokens(after)
    assert "".join(aa)==before and "".join(bb)==after
    ops=difflib.SequenceMatcher(None,aa,bb,autojunk=False).get_opcodes();applied=0;white=0;variants=[];missing=[]
    for idx,(op,i,j,k,l) in enumerate(ops):
        if op=="equal":continue
        old,new="".join(aa[i:j]),"".join(bb[k:l])
        if not old.strip() and not new.strip():white+=1;continue
        if path=="guides/conditioning/preview.mjs":continue
        variant=VARIANTS.get((path,old))
        if variant:
            v,w=variant;packaged=once(packaged,v,new if w is None else w);applied+=1;variants.append(old);continue
        if old and before.count(old)==1 and packaged.count(old)==1:
            packaged=once(packaged,old,new);applied+=1;continue
        left=ops[idx-1] if idx and ops[idx-1][0]=="equal" else None
        right=ops[idx+1] if idx+1<len(ops) and ops[idx+1][0]=="equal" else None
        found=False
        for total in range(1,13):
            for lc in range(total+1):
                rc=total-lc
                if lc>(left[2]-left[1] if left else 0) or rc>(right[2]-right[1] if right else 0):continue
                pre="".join(aa[i-lc:i]);post="".join(aa[j:j+rc]);a=pre+old+post;b=pre+new+post
                if a and before.count(a)==1 and packaged.count(a)==1:
                    packaged=once(packaged,a,b);applied+=1;found=True;break
            if found:break
        if not found:missing.append({"op":op,"old":old,"new":new})
    if path=="guides/conditioning/preview.mjs":
        for old,new in [("Workout saved. Check recovery the following day.","Workout saved. Complete your recovery check the following day before reviewing the next workout."),("Recovery report saved. Review your next training step.","Recovery report saved. Review the next step suggested by the guide.")]:
            assert before.count(old)==1 and after.count(new)==1
            packaged=once(packaged,old,new);applied+=1
    return packaged,{"edits":applied,"sections":sections,"nativeVariants":len(variants),"formatOnly":white,"missing":missing}
def row(p,d):return {"path":p,"bytes":len(d[p]),"sha256":digest(d[p])}
def main(src,out):
    assert digest(src.read_bytes())==ARCHIVE
    with zipfile.ZipFile(src) as z:
        assert len(set(z.namelist()))==len(z.namelist())
        files={n[len(PREFIX):]:z.read(n) for n in z.namelist() if n.startswith(PREFIX) and not n.endswith("/")}
    raw=files.pop(INV);assert digest(raw)==PARENT
    m=json.loads(raw);prior=files.copy();results=[];web=[]
    assert m["releaseAdmission"] is False and len(files)==len(m["entries"])==296
    assert all(row(e["path"],prior)==e for e in m["entries"])
    assert all(re.fullmatch(r"[A-Za-z0-9_./-]+",p) and all(x not in ("",".","..") for x in p.split("/")) for p in files)
    paths=git("diff","--name-only",BASE,EDIT,"--","guides/","milestones/","resources/").decode().splitlines()
    for path in paths:
        target=ROUTES.get(path,path)
        if target not in files:web.append(path);continue
        before=git("show",BASE+":"+path).decode();after=git("show",EDIT+":"+path).decode()
        old=files[target].decode();new,report=project_text(path,before,after,old)
        if target.endswith(".html"):
            scripts=lambda s:re.findall(r"<script\b[^>]*>[\s\S]*?</script>",s)
            assert scripts(old)==scripts(new),("inline script changed",target)
        files[target]=new.encode();results.append({"source":path,"target":target,**report})
    assert all(not r["missing"] for r in results),results
    assert len(results)==22 and sum(r["edits"] for r in results)==139 and sum(len(r["sections"]) for r in results)==2
    # The exact local projection was independently built from retained source
    # bytes. Check its seal before applying the independent library delta.
    def seal(files):
        rows=[row(p,files) for p in sorted(files)]
        return pretty({**m,"stats":{"files":len(rows),"bytes":sum(e["bytes"] for e in rows)},"entries":rows,"releaseAdmission":False})
    worker=prior["install-worker.js"].decode();first,rest=worker.split("\n",1);oldc=json.loads(first[13:-1])
    assert digest(compact(oldc["entries"]))==oldc["id"];assert all(row(e["path"],prior)==e for e in oldc["entries"])
    def refresh():
        entries=[row(e["path"],files) for e in oldc["entries"]];c={"id":digest(compact(entries)),"entries":entries}
        size=sum(e["bytes"] for e in entries);assert size<=5_000_000
        files["install-worker.js"]=b"const COHORT="+compact(c)+b";\n"+rest.encode()
        files["install/download-info.json"]=compact({"files":len(entries),"bytes":size,"releaseAdmission":False})
        return c,size,seal(files)
    c,size,inv=refresh()
    assert digest(inv)=="7dc43805cf9e6a5d184a4f0e30b36e82a03be32a1e434855a2863833b683848e","guide projection differs from exact local build"
    # Library changes are editorial fields only, not IDs, exercises or
    # programming. Keep the app's HTML wrapper and both JSON copies aligned.
    cat="exercise-library/catalog.json";page="exercise-library/index.html"
    old=git("show",BASE+":"+cat);new=git("show",LIB+":"+cat)
    assert files[cat]==old
    old_obj,new_obj=json.loads(old),json.loads(new)
    assert len(old_obj["entries"])==len(new_obj["entries"])==264
    restored=json.loads(new);library_changes=[]
    for a,b,r in zip(old_obj["entries"],new_obj["entries"],restored["entries"]):
        assert a["id"]==b["id"]==r["id"]
        for key in set(a)|set(b):
            if a.get(key)!=b.get(key):
                assert key in ("purpose","safety","cues")
                library_changes.append({"id":a["id"],"field":key});r[key]=a[key]
    assert restored==old_obj and len(library_changes)==45
    regex=rb'(<script type="application/json" id="catalog">)([\s\S]*?)(</script>)'
    match=list(re.finditer(regex,files[page]));assert len(match)==1 and json.loads(match[0][2])==old_obj
    site=git("show",LIB+":"+page);m2=list(re.finditer(regex,site));assert len(m2)==1 and json.loads(m2[0][2])==new_obj
    files[cat]=new
    files[page]=files[page][:match[0].start(2)]+m2[0][2]+files[page][match[0].end(2):]
    assert json.loads(re.search(regex,files[page])[2])==json.loads(files[cat])
    c,size,inv=refresh()
    changed=[p for p in files if files[p]!=prior[p]]
    assert set(changed)=={r["target"] for r in results}|{cat,page,"install-worker.js","install/download-info.json"}
    assert all(prior[p]==files[p] for p in files if p.startswith("offline/releases/"))
    out.mkdir(parents=True,exist_ok=False)
    for path,b in {**files,INV:inv}.items():
        p=out/"normal"/path;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(b)
    receipt={"kind":"connected-editorial-content-successor","parentSeal":PARENT,"sourceBase":BASE,"sourceRevision":EDIT,"libraryRevision":LIB,"candidateSeal":digest(inv),"cohort":c["id"],"files":len(files),"offlineFiles":len(c["entries"]),"offlineBytes":size,"changed":changed,"projection":results,"webOnly":web,"libraryChanges":library_changes,"releaseAdmission":False,"deploy":False}
    (out/"review.json").write_bytes(pretty(receipt));print(json.dumps(receipt,ensure_ascii=False,indent=2))
if __name__=="__main__":main(P(sys.argv[1]),P(sys.argv[2]))
