"""Read-only exact source parity for visual handoff. No package generation or provider call."""
import hashlib,io,json,sys,zipfile
from pathlib import Path,PurePosixPath
sha=lambda b:hashlib.sha256(b).hexdigest()
HOST="5b6495c6e7403d3d1fbdef010694a0fc38bfa56a5be3c6f5f1d03b00f51edceb"
GUEST="dc71fc51a28b023bb58866e816bd565dfa6b00c368c4406202168b2fe6819054"
PROTECTED_COHORT="9a3b890ecf5dd649644a90f9daf1af1eb582951e33a0de1e71fed77aecec078c"
GUEST_COHORT="c05e0e6c1ce59576f7fd654fe233a5f9b1ce9a2f07899ec0c5687d290efcf43d"
CANDIDATE="d1b477116b84a67d95c7827720e100394048b55bab9b59571b922c46889fcfd0"
FILES=("app/index.html","app/shell.mjs","app/training-dashboard.mjs","shared/focused-workout.css","shared/focused-workout.mjs")
BASE="assets/bfit/app/"
def check_entries(entries,read):
    assert len(entries)==len({e["path"] for e in entries})
    for e in entries:
        p=e["path"]; q=PurePosixPath(p)
        assert p and not q.is_absolute() and q.as_posix()==p and ".." not in q.parts and "\\" not in p and ":" not in p
        b=read(p);assert len(b)==e["bytes"] and sha(b)==e["sha256"],p
def cohort(raw):
    line=raw.splitlines()[0];assert line.startswith(b"const COHORT=") and line.endswith(b";")
    c=json.loads(line[len(b"const COHORT="):-1]);assert len(c["entries"])==121
    return c
def main(hostdir,guestdir,candidatedir,out):
    manifest=json.loads((hostdir/"manifest.json").read_bytes())
    for key in ("deploy","releaseAdmission","providerQualified"):assert manifest[key] is False,key
    assert manifest["origin"]=="https://bfit-connected-qa.netlify.app"
    raw=(hostdir/"PRIVATE-ONLY-netlify-project.zip").read_bytes();assert sha(raw)==manifest["projectArchiveSHA256"]==HOST
    with zipfile.ZipFile(io.BytesIO(raw)) as h:
        assert len(h.namelist())==len(set(h.namelist()))==281
        assert set(h.namelist())=={e["path"] for e in manifest["projectFiles"]}
        check_entries(manifest["projectFiles"],h.read)
        hc=cohort(h.read(BASE+"install-worker.js"));assert hc["id"]==PROTECTED_COHORT
        check_entries(hc["entries"],lambda p:h.read(BASE+p))
        for e in hc["entries"]:
            if e["path"].endswith(".html"):assert h.read(BASE+"install/raw/"+e["sha256"]+".bin")==h.read(BASE+e["path"])
        gi=(guestdir/"app/package-inventory.json").read_bytes();assert sha(gi)==GUEST
        g=json.loads(gi);assert g["releaseAdmission"] is False and len(g["entries"])==176
        check_entries(g["entries"],lambda p:(guestdir/p).read_bytes())
        gc=cohort((guestdir/"install-worker.js").read_bytes());assert gc["id"]==GUEST_COHORT
        check_entries(gc["entries"],lambda p:(guestdir/p).read_bytes())
        ci=(candidatedir/"candidate/app/package-inventory.json").read_bytes();assert sha(ci)==CANDIDATE
        c=json.loads(ci);assert c["releaseAdmission"] is False
        review=json.loads((candidatedir/"review.json").read_bytes())
        assert review["parentSeal"]==GUEST and review["candidateSeal"]==CANDIDATE and review["deploy"] is False
        check_entries(c["entries"],lambda p:(candidatedir/"candidate"/p).read_bytes())
        assert set(FILES)<=set(e["path"] for e in hc["entries"])
        assert "app/account.html" not in {e["path"] for e in hc["entries"]}
        assert {e["path"] for e in hc["entries"]}=={e["path"] for e in gc["entries"]}
        rows=[]
        for p in FILES:
            host=h.read(BASE+p);guest=(guestdir/p).read_bytes();visual=(candidatedir/"candidate"/p).read_bytes()
            assert host==guest and visual!=guest,p
            rows.append({"path":p,"originalSHA256":sha(host),"qualifiedVisualSHA256":sha(visual),"bytes":len(host),"exactSourceParity":True})
        # The protected HTML transport and offline bytes are independently sealed.
        # Never copy the old guest inventory, worker, raw HTML entries or origin
        # into protected host. Any future composition must rebuild and requalify.
        receipt={"status":"source-parity-only","protectedHostSHA256":HOST,"protectedOfflineCohort":PROTECTED_COHORT,"guestSeal":GUEST,"visualCandidateSeal":CANDIDATE,"presentationFiles":rows,"sameOfflineMembership":True,"offlinePaths":121,"protectedFiles":281,"providerWritesAuthorized":False,"activationAuthorized":False,"releaseAdmission":False,"deploy":False,"authenticatedIntegrationQualified":False}
        out.parent.mkdir(parents=True,exist_ok=True);out.write_text(json.dumps(receipt,indent=2)+"\n")
        print("BFIT_PROTECTED_VISUAL_SOURCE_PARITY_PASS",json.dumps(receipt))
if __name__=="__main__":main(*map(Path,sys.argv[1:]))
