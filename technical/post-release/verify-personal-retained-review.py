"""Read-only exact review of retained private Personal packages. No extraction,
provider credentials, executable deployment layout, or admission authority."""
import hashlib,json,pathlib,re,stat,zipfile,sys
from datetime import datetime,timezone
root=pathlib.Path(sys.argv[1])
PIN={
  "run": 51270559745,
  "head": "6cff52f518b7f03ee0eada1149d350fbd594be7f",
  "artifacts": [
    {
      "id": 17636037339,
      "name": "personal-exact-private-normal-and-reference",
      "digest": "sha256:5f4b03e493b890c9ed972e1c167b8abf02eeec01cd6422c5f98f771bee646c9b",
      "expires": "2027-01-06T06:57:38Z"
    },
    {
      "id": 17636281818,
      "name": "personal-exact-review-chromium",
      "digest": "sha256:46b44dac431e2d1d2533bd2dcfd480987aa0a5e4b54187fc0504fc5280b64f62",
      "expires": "2026-12-30T06:57:39Z"
    },
    {
      "id": 17636127456,
      "name": "personal-exact-review-webkit",
      "digest": "sha256:9957535684430fe64ccc0913a04efacac7356670251c198c452941312fdd4978",
      "expires": "2026-12-30T06:57:15Z"
    }
  ]
}
# JSON literals above contain only strings/numbers/lists/dicts.
hash_bytes=lambda b:hashlib.sha256(b).hexdigest()
read_json=lambda p:json.loads(p.read_text())
run=read_json(root/"run.json")
assert run["id"]==PIN["run"] and run["head_sha"]==PIN["head"] and run["conclusion"]=="success"
assert run["head_repository"]["full_name"]=="vtrackstar/bfit" and run["name"]=="BFIT Personal exact combined review"
jobs=read_json(root/"jobs.json")["jobs"]
assert len(jobs)==2 and {j["name"] for j in jobs}=={"review (chromium)","review (webkit)"} and all(j["conclusion"]=="success" for j in jobs)
for j in jobs:
    steps={s["name"]:s["conclusion"] for s in j["steps"]}
    for step in ["Build private combined review candidate and reference","Exercise real browser record compatibility","Rehearse exact offline cache update and reference recovery","Audit exact private candidate","Exercise exact private candidate restoration"]:
        assert steps[step]=="success", (j["name"],step)
    if j["name"]=="review (chromium)":
        assert steps["Extended strict offline journey"]=="success"
        assert steps["Retain exact private review packages (not production admitted)"]=="success"
archives={}
for p in PIN["artifacts"]:
    meta=read_json(root/(str(p["id"])+".json"))
    assert meta["id"]==p["id"] and meta["name"]==p["name"] and meta["digest"]==p["digest"]
    assert meta["expired"] is False and meta["workflow_run"]["id"]==PIN["run"]
    assert meta["expires_at"]==p["expires"]
    assert datetime.fromisoformat(meta["expires_at"].replace("Z","+00:00"))>datetime.now(timezone.utc)
    raw=(root/(str(p["id"])+".zip")).read_bytes()
    assert "sha256:"+hash_bytes(raw)==p["digest"]
    z=zipfile.ZipFile(root/(str(p["id"])+".zip"))
    infos=z.infolist()
    assert len(infos)<4000 and sum(i.file_size for i in infos)<100_000_000
    names=set()
    for i in infos:
        n=i.filename.rstrip("/")
        assert re.fullmatch(r"[A-Za-z0-9_./-]+",n) and all(s not in ("",".","..") for s in n.split("/"))
        assert not stat.S_ISLNK(i.external_attr>>16)
        assert n not in names
        names.add(n)
    archives[p["name"]]=z
def get(z,suffix):
    hits=[n for n in z.namelist() if n==suffix or n.endswith("/"+suffix)]
    assert len(hits)==1,(suffix,hits)
    return json.loads(z.read(hits[0]))
archive=archives["personal-exact-private-normal-and-reference"]
review=get(archive,"review.json")
candidate="059a0aa5387757deaaba33940a3e387dd977111fa4aeb6ff17544665ac91a782"
reference="192848349d68f7e70696ddbb384af80ad32b1e6775da74418e9be24ffe399cca"
assert review["candidateSeal"]==candidate and review["parentSeal"]==review["referenceSeal"]==reference
assert review["cohort"]=="cb78c99c4bdd98458596b6f6db85c9c2463a0561e772f0ed1614f1bfe9a78467"
assert review["releaseAdmission"] is False and review["deploy"] is False
def verify_package(name,seal,cohort_id,count,offline,offline_bytes):
    suffix=name+"/app/package-inventory.json"
    hits=[n for n in archive.namelist() if n==suffix or n.endswith("/"+suffix)]
    assert len(hits)==1
    prefix=hits[0][:-len("app/package-inventory.json")]
    raw=archive.read(hits[0]); assert hash_bytes(raw)==seal
    inv=json.loads(raw); assert inv["releaseAdmission"] is False and inv["localBetaAdmission"] is True
    rows={e["path"]:e for e in inv["entries"]};assert len(rows)==len(inv["entries"])==count
    assert {n[len(prefix):] for n in archive.namelist() if n.startswith(prefix) and not n.endswith("/")}==set(rows)|{"app/package-inventory.json"}
    for path,e in rows.items():
        assert re.fullmatch(r"[A-Za-z0-9_./-]+",path) and all(s not in ("",".","..") for s in path.split("/"))
        b=archive.read(prefix+path);assert len(b)==e["bytes"] and hash_bytes(b)==e["sha256"],path
    assert inv["stats"]=={"files":count,"bytes":sum(e["bytes"] for e in rows.values())}
    first=archive.read(prefix+"install-worker.js").splitlines()[0]
    assert first.startswith(b"const COHORT=") and first.endswith(b";")
    c=json.loads(first[len(b"const COHORT="):-1]);assert c["id"]==cohort_id
    assert hash_bytes(json.dumps(c["entries"],separators=(",",":"),ensure_ascii=False).encode())==cohort_id
    assert len(c["entries"])==len({e["path"] for e in c["entries"]})==offline
    assert sum(e["bytes"] for e in c["entries"])==offline_bytes
    assert all(rows[e["path"]]==e for e in c["entries"])
    assert json.loads(archive.read(prefix+"install/download-info.json"))=={"files":offline,"bytes":offline_bytes,"releaseAdmission":False}
    return rows
normal=verify_package("normal",candidate,review["cohort"],241,186,4597649)
old=verify_package("reference-v22",reference,"33f85a2b2fdb3c84a327eb6a25f5e3736d65ee2a05fb10cddc16c38e2518b9b0",236,181,4496973)
delta={p for p,e in normal.items() if old.get(p)!=e}
assert set(old)<=set(normal) and len(delta)==14 and delta==set(review["changed"])
assert delta=={"app/import.html","app/import.mjs","app/personal-progress-read-model.mjs","app/programs.html","app/programs.mjs","exercise-library/index.html","install-worker.js","install/download-info.json",*("shared/workout-import/"+n+".mjs" for n in ["manual-grouping-candidate","manual-set-customization-candidate","manual-workout-candidate","personal-interval-timer","quick-timer-ui","running-session-planner"])}
for engine in ["chromium","webkit"]:
    z=archives["personal-exact-review-"+engine]
    assert get(z,"personal-combined-review/review.json")==review
    record=get(z,"browser-record-compatibility-"+engine+".json")
    cache=get(z,"cache-migration-"+engine+"/report.json")
    ux=get(z,"integrated-ux/"+engine+"/report.json")
    assert record["candidateSeal"]==cache["candidateSeal"]==ux["seal"]==candidate
    assert record["referenceSeal"]==cache["referenceSeal"]==reference
    assert record["realIndexedDB"] and record["referenceResume"] and record["candidateResume"] and record["programPreserved"]
    assert cache["passed"] and cache["interruptedUpdatePreserved"] and cache["candidateOfflineResume"] and cache["referenceOfflineResume"] and cache["finalCacheReactivated"]
    # The cache harness prints numeric error counts to stdout but its
    # persisted finally report overwrites pageErrors with the raw list.
    # Require the actual empty list, not a relaxed truthiness check.
    assert cache["offlineRequests"]==0 and cache["pageErrors"]==[] and cache["disconnectedServerRequests"]==[]
    assert ux["refinements"] is True and len(ux["checks"])==61 and ux["findings"]==ux["errors"]==[]
    assert all(r["releaseAdmission"] is False for r in [record,cache,ux])
    restore=get(z,"integrated-restore-browser/"+engine+".json")
    assert restore["expectedSeal"]==candidate and restore["passed"] and restore["restoreTested"]
    assert all(restore["restoreCoverage"].values())
    if engine=="chromium":
        offline=get(z,"nutrition-sealed-evidence/report.json")
        assert len(offline["checks"])==8 and offline["offlineFailures"]==offline["pageErrors"]==[]
receipt={"kind":"retained-private-personal-review","qualifiedHead":PIN["head"],"run":PIN["run"],"candidateSeal":candidate,"referenceSeal":reference,"candidateFiles":241,"candidateOfflineFiles":186,"artifacts":PIN["artifacts"],"archivesAndEvidenceVerified":True,"protectedProductionAdmissionRequired":True,"productionLayoutVerified":False,"physicalDeviceAcceptance":False,"releaseAdmission":False,"deploy":False}
(root/"retained-review.json").write_text(json.dumps(receipt,indent=2)+"\n")
print("BFIT_PERSONAL_RETAINED_REVIEW_PASS",json.dumps(receipt))
