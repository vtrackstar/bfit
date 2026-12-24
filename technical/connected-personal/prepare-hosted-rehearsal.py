#!/usr/bin/env python3
"""Materialize only exact, qualified browser bytes for hosted rehearsal."""
import hashlib,json,pathlib,re,sys,zipfile
ARCHIVE="1b683f5c90f01263a3fc5361053305b1d3eeda4877ecd8d46f04fd8e2c837179"
SEAL="30e1b49da9550f652188b6d0cc9660b92daa54745c5ff04503e6807b3857ad0f"
PREFIX="_temp/bfit-connected-personal/"
sha=lambda b:hashlib.sha256(b).hexdigest()
def prepare(archive,out):
    assert not out.exists()
    assert sha(archive.read_bytes())==ARCHIVE,"artifact digest mismatch"
    with zipfile.ZipFile(archive) as z:
        names=z.namelist()
        assert len(names)==len(set(names)),"duplicate archive entry"
        receipt=json.loads(z.read(PREFIX+"review.json"))
        inventory=z.read(PREFIX+"normal/app/package-inventory.json")
        assert sha(inventory)==receipt["candidateSeal"]==SEAL
        assert receipt["files"]==296 and receipt["offlineFiles"]==193 and receipt["releaseAdmission"] is False
        manifest=json.loads(inventory)
        rows=manifest["entries"]
        assert len(rows)==296 and manifest["releaseAdmission"] is False
        files={}
        for row in rows:
            path=row["path"]
            assert all(re.fullmatch(r"[A-Za-z0-9_.-]+",p) and p not in (".","..") for p in path.split("/"))
            assert path not in files and path!="app/package-inventory.json"
            data=z.read(PREFIX+"normal/"+path)
            assert len(data)==row["bytes"] and sha(data)==row["sha256"],path
            files[path]=data
        files["app/package-inventory.json"]=inventory
        assert {n for n in names if n.startswith(PREFIX+"normal/")}=={PREFIX+"normal/"+p for p in files}
        for browser in ("chromium","webkit"):
            evidence=json.loads(z.read("bfit/bfit/artifacts/connected-personal/"+browser+".json"))
            assert evidence["browser"]==browser and evidence["localRecordsUnchanged"] is True
            assert evidence["historyRevision"]==1 and evidence["reportFormats"]==["pdf","xlsx"] and evidence["releaseAdmission"] is False
        cohort=json.loads(files["install-worker.js"].decode().splitlines()[0].removeprefix("const COHORT=").removesuffix(";"))
        assert cohort["id"]==receipt["cohort"] and len(cohort["entries"])==193
        assert all(sha(files[e["path"]])==e["sha256"] and len(files[e["path"]])==e["bytes"] for e in cohort["entries"])
        assert sha(json.dumps(cohort["entries"],separators=(",",":")).encode())==cohort["id"]
        online={"app/insights.html","app/insights.mjs","app/plan-comparison.review.html"}
        assert online.issubset(files) and online.issubset(receipt["online"])
        assert online.isdisjoint(e["path"] for e in cohort["entries"])
        assert not any(path.endswith(("connected-edge-entry.mjs","connected-private-readiness.mjs","stripe-membership-observer.mjs")) for path in files)
        # Asset tree must never include server modules or fixture evidence.
        for path,data in files.items():
            dest=out/"assets"/"bfit"/"app"/path
            dest.parent.mkdir(parents=True,exist_ok=True)
            dest.write_bytes(data)
    (out/"worker.mjs").write_bytes(pathlib.Path(__file__).with_name("hosted-personal-worker.mjs").read_bytes())
    (out/"wrangler.json").write_text(json.dumps({
        "name":"bfit-host-rehearsal","main":"worker.mjs","compatibility_date":"2026-12-08",
        "workers_dev":True,"preview_urls":False,
        "assets":{"directory":"./assets","binding":"ASSETS","html_handling":"none","not_found_handling":"none","run_worker_first":True}
    },indent=2)+"\n")
    (out/"receipt.json").write_text(json.dumps({"sourceCommit":"84a4c64a05320c77f1b2009cff2663fc2cf587dc","candidateSeal":SEAL,"files":len(files),"offlineFiles":193,"target":"bfit-host-rehearsal","connectedApis":False,"releaseAdmission":False},indent=2)+"\n")
    print("PASS exact hosted rehearsal package: 296 sealed files + inventory, 193 offline files, both browser receipts")
if __name__=="__main__":
    prepare(pathlib.Path(sys.argv[1]),pathlib.Path(sys.argv[2]))
