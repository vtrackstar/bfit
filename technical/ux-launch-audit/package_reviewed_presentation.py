"""Produce deterministic, review-only UI files. Not a deployable app or authority."""
import hashlib,json,sys,tempfile,zipfile,re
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
# Include the exact private review entry and its static relative module
# closure. No server, credentials, deployment config, live writer or routes.
review_page="technical/ux-launch-audit/private-account-review.fixture.html"
review_entry="technical/ux-launch-audit/private-account-review-entry.fixture.mjs"
files[review_page]=((ROOT/review_page).read_bytes(),None)
visited=set()
def collect(name):
    if name in visited:return
    visited.add(name)
    p=(ROOT/name).resolve()
    rel=p.relative_to(ROOT).as_posix()
    assert re.fullmatch(r"technical/(ux-launch-audit|provider-sandbox|advanced-tracking)/[A-Za-z0-9_./-]+\.mjs",rel),rel
    raw=p.read_bytes();files[rel]=(raw,None)
    for dependency in re.findall(r"""(?:from\s*|import\s*)["'](\.[^"']+)["']""",raw.decode("utf-8")):
        collect((p.parent/dependency).resolve().relative_to(ROOT).as_posix())
collect(review_entry)
revision=check_output(["git","rev-parse","HEAD"],cwd=ROOT,text=True).strip()
manifest={"format":1,"sourceRevision":revision,"pinnedRuntime":"35793e5feb085106e4875ae6acee93d96a650d5e","productionAdmission":False,"deploy":False,"scope":"presentation and private account-review browser entry only; not assembled customer app","files":[{"path":n,"bytes":len(b),"sha256":digest(b),"replacesSHA256":old} for n,(b,old) in sorted(files.items())]}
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
