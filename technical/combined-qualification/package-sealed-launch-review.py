"""Package exact already-qualified diagnostic candidate and guest rollback bytes.
Build-only, no deployment. Neither archive admits customer writes or is a new
customer release. Source files are never modified or exposed to a network.
"""
import hashlib,json,os,re,stat,sys,zipfile
from pathlib import Path
GUEST="b2a083d0b52b1794d534d1e40021d163b26bf464d6e8736e0f13c435d20fa564"
COMBINED="74072149ab33a5290ced7b23834b796a17386c7519c06eea9c6c5d2fc4d6d7e3"
MANIFEST="app/package-inventory.json"
DENIED={"technical","private","secrets","credentials","node_modules",".git"}
def sha(b):return hashlib.sha256(b).hexdigest()
def need(ok,reason):
    if not ok:raise ValueError(reason)
def verified(root,expected):
    root=Path(root)
    need(root.is_dir() and not root.is_symlink(),"source directory")
    raw=(root/MANIFEST).read_bytes()
    need(sha(raw)==expected,"unqualified source seal")
    m=json.loads(raw);entries=m["entries"];files={}
    for e in entries:
        p=e["path"];parts=p.split("/")
        need(isinstance(p,str) and p!=MANIFEST and p not in files and all(x not in ("",".","..") and x.lower() not in DENIED for x in parts) and not any(x in p for x in ("\\","\x00","?", "#",":")),"unsafe or duplicate path")
        f=root/p
        need(f.is_file() and not f.is_symlink() and all(not a.is_symlink() for a in f.parents if a!=root.parent),"regular file")
        b=f.read_bytes()
        need(len(b)==e["bytes"] and sha(b)==e["sha256"],"asset mismatch")
        files[p]=b
    files[MANIFEST]=raw
    actual=set()
    for d,dirs,names in os.walk(root,followlinks=False):
        need(all(not (Path(d)/n).is_symlink() for n in dirs+names),"unexpected link")
        for n in names:
            f=Path(d)/n;need(f.is_file(),"unexpected entry")
            actual.add(f.relative_to(root).as_posix())
    need(actual==set(files),"undeclared asset")
    return files
def archive(path,files):
    need(not path.exists(),"output exists")
    with zipfile.ZipFile(path,"x",compression=zipfile.ZIP_STORED) as z:
        for n,b in sorted(files.items()):
            i=zipfile.ZipInfo(n,(2026,12,11,0,0,0));i.create_system=3;i.external_attr=(stat.S_IFREG|0o600)<<16
            z.writestr(i,b)
    with zipfile.ZipFile(path) as z:
        need(z.testzip() is None and z.namelist()==sorted(files),"archive inventory")
        need(all(z.read(n)==b for n,b in files.items()),"archive readback")
    return {"files":len(files),"bytes":path.stat().st_size,"sha256":sha(path.read_bytes())}
def build(output):
    output=Path(output);output.mkdir(parents=True,exist_ok=False)
    root=Path("combined-mobile-candidate")
    report=json.loads((root/"review.json").read_text())
    need(report["sourceSeal"]==GUEST and report["candidateSeal"]==COMBINED and report["releaseAdmission"] is False and report["deploy"] is False and report["offlineTrainingAuthorized"] is False,"review boundary")
    candidate=verified(root/"candidate",COMBINED)
    guest=verified("combined-guest-release2-source",GUEST)
    need(len(guest)==96,"guest path count")
    need("runtime/common-transaction.fixture.mjs" in candidate,"explicit diagnostic component inventory")
    c=archive(output/"combined-diagnostic-review.zip",candidate)
    g=archive(output/"guest-release2-rollback-source.zip",guest)
    # Rebuild twice from the same verified bytes, then compare exact archive
    # digests before deleting only the temporary repeat files.
    for label,files,original in (("combined",candidate,c),("guest",guest,g)):
        p=output/(label+"-repeat.zip")
        need(archive(p,files)==original,"non-reproducible archive")
        p.unlink()
    evidence={"scope":"review and rollback preparation only; no deployment",
              "sourceSeal":GUEST,"diagnosticSeal":COMBINED,"guest":g,"combined":c,
              "fixturePaths":sorted(p for p in candidate if ".fixture." in p or "pilot" in p),
              "hostContract":"1fa04af9b52c17576ac01f82ffdbf6cfec07dd98db8d2452c5183321172aaad2",
              "releaseAdmission":False,"deploy":False,"customerArtifact":False}
    (output/"review-only.json").write_text(json.dumps(evidence,sort_keys=True,indent=2)+"\n",encoding="utf-8")
    print("BFIT_REVIEW_ARCHIVES_PASS "+json.dumps(evidence,sort_keys=True))
if __name__=="__main__":build(sys.argv[1])
