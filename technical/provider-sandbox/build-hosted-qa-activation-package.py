"""Activation archive builder. Refuses absent source approval. No network.

Only an independently reviewed future commit with an actual pinned approval
can be packaged. Do not modify the source pin from this builder.
"""
import importlib.util,json,stat,sys,time,zipfile
from pathlib import Path
ROOT=Path(__file__).resolve().parent
def load(name):
    path=ROOT/name
    spec=importlib.util.spec_from_file_location(name,path)
    m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
    return m
launcher=load("launch-hosted-qa.py")
def build(target,approval_path):
    target=Path(target);approval_path=Path(approval_path)
    # Hard stop before reading evidence or opening an output archive.
    raw=(ROOT/"local-qa-hosted-trial.py").read_bytes()
    pin=launcher.source_pin(raw)
    launcher.require(approval_path.is_file() and not approval_path.is_symlink() and approval_path.stat().st_size<=16384)
    approval=approval_path.read_bytes()
    launcher.require(launcher.sha(approval)==pin)
    trial=load("local-qa-hosted-trial.py")
    trial.approved_evidence(approval,pin,int(time.time()*1000))
    entries={}
    for name in launcher.FILES:
        if name in ("README.txt","approved-hosted-trial.json","bfit-preflight.py"):continue
        p=ROOT/name
        launcher.require(p.is_file() and not p.is_symlink())
        entries[name]=p.read_bytes()
    helper=(ROOT/"local-revoked-secret-canary.py").read_bytes()
    launcher.require(trial.helper_blob(helper)==trial.BASE_BLOB)
    entries["bfit-preflight.py"]=helper
    entries["approved-hosted-trial.json"]=approval
    entries["README.txt"]=b"""BFit independently approved single disposable QA trial.
Verify the exact archive SHA-256 via the independently reviewed handoff.
Extract into a new private directory. Copy the existing official project CA
as prod-ca-2021.crt. Use a separate verified private journal directory.
Run py -3.13 -I -B launch-hosted-qa.py --execute
No customer activation. Do not retry an ambiguous result.
"""
    launcher.require(set(entries)==launcher.FILES)
    entries["manifest.json"]=(json.dumps({"version":1,"files":{n:launcher.sha(v) for n,v in entries.items()},"activation":True},sort_keys=True,indent=2)+"\n").encode()
    with zipfile.ZipFile(target,"x",compression=zipfile.ZIP_STORED) as z:
        for n,v in sorted(entries.items()):
            info=zipfile.ZipInfo(n,(2026,12,11,0,0,0));info.create_system=3;info.external_attr=(stat.S_IFREG|0o600)<<16
            z.writestr(info,v)
    return launcher.sha(target.read_bytes()),len(entries)
if __name__=="__main__":
    try:
        launcher.require(len(sys.argv)==3)
        seal,count=build(sys.argv[1],sys.argv[2])
        print(f"APPROVED_QA_ARCHIVE_BUILT; entries={count}; sha256={seal}; customerActivation=false")
    except Exception:
        print("HOLD: independently pinned activation package unavailable; no approval generated",file=sys.stderr)
        sys.exit(2)
