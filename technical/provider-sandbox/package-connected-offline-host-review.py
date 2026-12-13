"""Derive a private host from the prior sealed host; no deployment or admission."""
import hashlib,json,os,runpy,subprocess,sys,zipfile
from pathlib import Path
ROOT=Path(__file__).resolve().parent
def main(src,out):
    v=runpy.run_path(str(ROOT/"package-attended-restricted-review.py"))
    sha=v["sha"];proof=json.loads((src/"manifest.json").read_bytes())
    h=src/"PRIVATE-ONLY-isolated-host-review.zip";r=src/"PRIVATE-ONLY-isolated-runtime-review.zip"
    assert proof["commit"]==v["SOURCE"] and proof["deploy"] is False and proof["releaseAdmission"] is False
    assert sha(h.read_bytes())==v["HOST"]==proof["hostArchiveSHA256"]
    assert sha(r.read_bytes())==v["RUNTIME"]==proof["runtimeArchiveSHA256"]
    host=v["read_zip"](h,proof["hostFiles"]);runtime=v["read_zip"](r,proof["runtimeFiles"])
    old=dict(host);out.mkdir(exist_ok=False)
    shell=out/"shell"
    subprocess.run(["node",str(ROOT/"build-account-downloaded-workout-shell.mjs"),str(shell)],check=True)
    spec=json.loads((shell/"review-manifest.json").read_bytes())
    for e in spec["entries"]:
        b=(shell/e["path"]).read_bytes()
        assert sha(b)==e["sha256"] and len(b)==e["bytes"]
        p="assets/bfit/app/downloaded-workout/"+e["path"];assert p not in host;host[p]=b
    p="assets/bfit/app/downloaded-workout/worker.js";assert p not in host;host[p]=(shell/"worker.js").read_bytes()
    entry="assets/technical/ux-launch-audit/connected-account-entry.mjs"
    assert old[entry]==Path(entry.removeprefix("assets/")).read_bytes()
    dest=out/"connected-account-entry.mjs"
    subprocess.run(["node",str(ROOT/"build-connected-offline-account-entry.mjs"),str(dest)],check=True)
    subprocess.run(["node","--check",str(dest)],check=True);host[entry]=dest.read_bytes()
    for name in ("account-downloaded-workout-bridge-candidate.mjs","connected-training-lock-candidate.mjs"):
        p="assets/technical/provider-sandbox/"+name;assert p not in host;host[p]=(ROOT/name).read_bytes()
    pins=json.loads(Path("technical/backend/advanced-workout-runtime-manifest.json").read_bytes())
    p="technical/advanced-tracking/complex-offline-sync.fixture.mjs";b=Path(p).read_bytes()
    assert hashlib.sha1(b"blob "+str(len(b)).encode()+b"\0"+b).hexdigest()==pins["files"][p]
    assert "assets/"+p not in host;host["assets/"+p]=b
    # Preserve all original assets including the guest inventory/cohort, both
    # workers and original runtime. Only the online entry module changes.
    assert [p for p,b in old.items() if host[p]!=b]==[entry]
    assert sha(host["assets/bfit/app/app/package-inventory.json"])==v["GUEST"]
    assert len(host)==217
    zpath=out/"PRIVATE-ONLY-connected-offline-host-review.zip"
    with zipfile.ZipFile(zpath,"w",compression=zipfile.ZIP_DEFLATED) as z:
        for p,b in sorted(host.items()):
            e=zipfile.ZipInfo(p,(1980,1,1,0,0,0));e.compress_type=zipfile.ZIP_DEFLATED;z.writestr(e,b)
    entries=[{"path":p,"bytes":len(b),"sha256":sha(b)} for p,b in sorted(host.items())]
    assert v["read_zip"](zpath,entries)==host
    m={"source":os.environ["GITHUB_SHA"],"baseHostSHA256":v["HOST"],"hostSHA256":sha(zpath.read_bytes()),"runtimeSHA256":v["RUNTIME"],"guestSHA256":v["GUEST"],"cohort":v["COHORT"],"shell":spec,"hostFiles":entries,"changed":[entry],"added":sorted(set(host)-set(old)),"deploy":False,"releaseAdmission":False,"providerQualified":False}
    (out/"manifest.json").write_text(json.dumps(m,sort_keys=True,indent=2)+"\n")
    for name,b in host.items():
        p=out/"host"/name;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(b)
    for name,b in runtime.items():
        p=out/"runtime"/name;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(b)
    print("BFIT_CONNECTED_OFFLINE_HOST_ASSEMBLY_PASS",json.dumps({k:m[k] for k in ("source","hostSHA256","runtimeSHA256","changed","added","deploy")}))
if __name__=="__main__":main(*map(Path,sys.argv[1:]))
