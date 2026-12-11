"""Produce deterministic, review-only UI files. Not a deployable app or authority."""
import hashlib,json,sys,tempfile,zipfile
from pathlib import Path
from build_focused_workout import build,ROOT,SOURCE
from subprocess import check_output
def digest(b):return hashlib.sha256(b).hexdigest()
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
files={}
with tempfile.TemporaryDirectory() as tmp:
    variant=Path(tmp)/"variant";build(variant)
    for name in ("complex-offline-ui.fixture.mjs","unified-workout.fixture.css"):
        original=(SOURCE/name).read_bytes();candidate=(variant/name).read_bytes()
        assert original!=candidate
        files["advanced-presentation/"+name]=(candidate,digest(original))
    for name in ("technical/app-integration/connected-account-preview.html.txt","technical/advanced-dashboard-fixture/index.html"):
        files[name]=((ROOT/name).read_bytes(),None)
revision=check_output(["git","rev-parse","HEAD"],cwd=ROOT,text=True).strip()
manifest={"format":1,"sourceRevision":revision,"pinnedRuntime":"35793e5feb085106e4875ae6acee93d96a650d5e","productionAdmission":False,"deploy":False,"scope":"presentation review only; not assembled customer app","files":[{"path":n,"bytes":len(b),"sha256":digest(b),"replacesSHA256":old} for n,(b,old) in sorted(files.items())]}
data=(json.dumps(manifest,sort_keys=True,indent=2)+"\n").encode()
with zipfile.ZipFile(out/"bfit-presentation-review.zip","w",compression=zipfile.ZIP_DEFLATED) as z:
    for name,body in sorted([(n,b) for n,(b,_) in files.items()]+[("manifest.json",data)]):
        zi=zipfile.ZipInfo(name,(1980,1,1,0,0,0));zi.compress_type=zipfile.ZIP_DEFLATED
        z.writestr(zi,body)
with zipfile.ZipFile(out/"bfit-presentation-review.zip") as z:
    assert set(z.namelist())==set(files)|{"manifest.json"}
    for item in manifest["files"]:assert digest(z.read(item["path"]))==item["sha256"]
(out/"manifest.json").write_bytes(data)
print("BFIT_PRESENTATION_HANDOFF "+json.dumps({"revision":revision,"files":len(files),"manifestSHA256":digest(data),"zipSHA256":digest((out/"bfit-presentation-review.zip").read_bytes()),"releaseAdmission":False}),flush=True)
