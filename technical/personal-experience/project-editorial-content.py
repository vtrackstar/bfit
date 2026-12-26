"""Project reviewed editorial source changes onto the exact retained connected app.
Only current top-level content is edited, never historical reading releases,
native authority/controllers, storage, or admission. Fail on unmapped changes.
"""
import difflib, hashlib, json, pathlib, re, subprocess, sys, zipfile
P = pathlib.Path
BASE = "87580e8f0712785f66c06127c0f77773b17d90ee"
EDIT = "afcb6395bc576e3bfc3638d76dc0f5a7cab3a566"
ARCHIVE = "d3298d0eb2443ba6af9c1136c374431320a233eec8b50661c6c92f154a6bc228"
PARENT = "6fcf1f0f29cf44d93b3bc063afc847eb825acb42d4ecbdcbb6daf088d1167150"
PREFIX = "_temp/bfit-connected-personal/normal/"
INV = "app/package-inventory.json"
def digest(x): return hashlib.sha256(x).hexdigest()
def compact(x): return json.dumps(x,ensure_ascii=False,separators=(",",":")).encode()
def pretty(x): return json.dumps(x,ensure_ascii=False,indent=2).encode()
def git(*args): return subprocess.check_output(["git",*args])
def tokens(s):
    return re.findall(r"<[^<>\n]*>|[^<>\n]+|\n|[<>]",s)
def changes(a,b):
    aa,bb=tokens(a),tokens(b)
    assert "".join(aa)==a and "".join(bb)==b
    result=[]
    for op,i,j,k,l in difflib.SequenceMatcher(None,aa,bb,autojunk=False).get_opcodes():
        if op=="equal": continue
        old,new="".join(aa[i:j]),"".join(bb[k:l])
        # Context for insertions or common short seams, without changing it.
        left,right=i,j
        while not old or a.count(old)!=1:
            if left>0:
                left-=1;old=aa[left]+old;new=aa[left]+new
            if right<len(aa) and (not old or a.count(old)!=1):
                old+=aa[right];new+=aa[right];right+=1
            if left==0 and right==len(aa): break
        assert old and a.count(old)==1
        result.append((old,new))
    check=a
    for old,new in result:
        assert check.count(old)==1,("overlapping source edits",old[:100])
        check=check.replace(old,new,1)
    assert check==b,"source delta must reconstruct exact reviewed file"
    return result
def row(path,files):
    b=files[path];return {"path":path,"bytes":len(b),"sha256":digest(b)}
def project(src,dst):
    raw=src.read_bytes();assert digest(raw)==ARCHIVE
    with zipfile.ZipFile(src) as z:
        assert len(set(z.namelist()))==len(z.namelist())
        files={n[len(PREFIX):]:z.read(n) for n in z.namelist() if n.startswith(PREFIX) and not n.endswith("/")}
    oldraw=files.pop(INV);assert digest(oldraw)==PARENT
    manifest=json.loads(oldraw);assert manifest["releaseAdmission"] is False
    assert len(files)==len(manifest["entries"])==296
    assert all(row(e["path"],files)==e for e in manifest["entries"])
    original=files.copy()
    source_paths=git("diff","--name-only",BASE,EDIT,"--","guides/","milestones/","resources/").decode().splitlines()
    report={"parentSeal":PARENT,"sourceBase":BASE,"sourceRevision":EDIT,"applied":[],"webOnly":[],"unmapped":[],"releaseAdmission":False,"deploy":False}
    for path in source_paths:
        if path not in files:
            # These are website reading/lesson routes, or alternate website controllers;
            # do not add a second native workout engine.
            report["webOnly"].append(path);continue
        before=git("show",BASE+":"+path).decode()
        after=git("show",EDIT+":"+path).decode()
        packaged=files[path].decode()
        count=0;already=0;missing=[]
        for old,new in changes(before,after):
            if packaged.count(old)==1:
                packaged=packaged.replace(old,new,1);count+=1
            elif new and packaged.count(new)==1:
                already+=1
            else:
                missing.append({"old":old[:500],"new":new[:500],"matches":packaged.count(old)})
        if missing: report["unmapped"].append({"path":path,"edits":missing})
        files[path]=packaged.encode()
        report["applied"].append({"path":path,"changes":count,"already":already,"sourceBlob":git("rev-parse",EDIT+":"+path).decode().strip(),"previousSha256":digest(original[path]),"sha256":digest(files[path])})
    dst.mkdir(parents=True,exist_ok=False)
    (dst/"projection.json").write_bytes(pretty(report))
    if report["unmapped"]:
        print(json.dumps(report,ensure_ascii=False,indent=2))
        raise SystemExit("Unmapped source edits; no successor package produced")
    # Retain exact historical reading copies and all native execution modules.
    changed=[p for p in original if original[p]!=files[p]]
    assert set(changed)<=set(source_paths)
    worker=files["install-worker.js"].decode();first,rest=worker.split("\n",1)
    assert first.startswith("const COHORT=") and first.endswith(";")
    old_cohort=json.loads(first[13:-1]);assert digest(compact(old_cohort["entries"]))==old_cohort["id"]
    assert all(row(e["path"],original)==e for e in old_cohort["entries"])
    entries=[row(e["path"],files) for e in old_cohort["entries"]]
    cohort={"id":digest(compact(entries)),"entries":entries}
    size=sum(e["bytes"] for e in entries);assert size<=5_000_000
    files["install-worker.js"]=b"const COHORT="+compact(cohort)+b";\n"+rest.encode()
    files["install/download-info.json"]=compact({"files":len(entries),"bytes":size,"releaseAdmission":False})
    allrows=[row(p,files) for p in sorted(files)]
    inv=pretty({**manifest,"stats":{"files":len(allrows),"bytes":sum(e["bytes"] for e in allrows)},"entries":allrows,"releaseAdmission":False})
    for path,body in {**files,INV:inv}.items():
        f=dst/"normal"/path;f.parent.mkdir(parents=True,exist_ok=True);f.write_bytes(body)
    review={**report,"kind":"connected-editorial-content-successor","candidateSeal":digest(inv),"cohort":cohort["id"],"files":len(allrows),"offlineFiles":len(entries),"offlineBytes":size,"changed":changed}
    (dst/"review.json").write_bytes(pretty(review))
    print(json.dumps(review,ensure_ascii=False,indent=2))
if __name__=="__main__":
    project(P(sys.argv[1]),P(sys.argv[2]))
