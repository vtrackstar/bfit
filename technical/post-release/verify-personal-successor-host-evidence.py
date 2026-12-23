"""Authenticate the pinned host qualification receipt; no provider mutation."""
import datetime,hashlib,json,pathlib,sys,zipfile
root=pathlib.Path(sys.argv[1]); layouts=pathlib.Path(sys.argv[2])
load=lambda p:json.loads(p.read_text())
sha=lambda b:hashlib.sha256(b).hexdigest()
run=load(root/"layout-run.json"); meta=load(root/"layout-artifact.json")
assert run["id"]==51282953376 and run["head_sha"]=="18e29df8d00871444eab388f4a9ee93d7d0bab0c" and run["head_repository"]["full_name"]=="vtrackstar/bfit" and run["event"]=="pull_request" and run["conclusion"]=="success"
jobs=load(root/"layout-jobs.json")["jobs"]
assert len(jobs)==1 and jobs[0]["name"]=="local-layout-review" and jobs[0]["conclusion"]=="success"
steps={s["name"]:s["conclusion"] for s in jobs[0]["steps"]}
for s in ["Authenticate retained private packages","Validate local layouts with Wrangler dry run only","Review exact production-shaped configurations with dry runs","Verify both exact packages through local Wrangler HTTP","Read back exact live v22 package without provider credentials"]:
    assert steps[s]=="success",s
assert meta["id"]==17640383415 and meta["workflow_run"]["id"]==51282953376 and meta["name"]=="personal-successor-local-layout-review-receipt"
assert meta["expired"] is False and datetime.datetime.fromisoformat(meta["expires_at"].replace("Z","+00:00"))>datetime.datetime.now(datetime.timezone.utc)
assert meta["digest"]=="sha256:efd9fa38c780f6bdb4cc298954ff57fc177bf7bf069d2f7e4feab8414c6e4df6"
raw=(root/"layout-artifact.zip").read_bytes();assert "sha256:"+sha(raw)==meta["digest"]
with zipfile.ZipFile(root/"layout-artifact.zip") as z:
    assert len(z.infolist())<30 and sum(i.file_size for i in z.infolist())<100000
    def get(suffix):
        names=[n for n in z.namelist() if n==suffix or n.endswith("/"+suffix)]
        assert len(names)==1,(suffix,names)
        return z.read(names[0])
    assert json.loads(get("layout-review.json"))==load(layouts/"layout-review.json")
    for folder,count,seal in [("normal",241,"059a0aa5387757deaaba33940a3e387dd977111fa4aeb6ff17544665ac91a782"),("reference-v22",236,"192848349d68f7e70696ddbb384af80ad32b1e6775da74418e9be24ffe399cca")]:
        for filename in ["wrangler.jsonc","production-layout-review.json"]:
            assert get(folder+"/"+filename)==(layouts/folder/filename).read_bytes(),(folder,filename)
        layout=load(layouts/folder/"production-layout-review.json")
        assert layout["configHash"]=="9966769855c88d57eed44d97bb89f881d299b68edbaded28bc7ae6a2f057a519"
        assert sha((layouts/folder/"wrangler.production-review.jsonc").read_bytes())==layout["configHash"]
        for file,origin in [("local-host-readback.json","http://127.0.0.1:8787")]+([("live-baseline-readback.json","https://bfit-app.trainwithbfit.workers.dev")] if folder=="reference-v22" else []):
            r=json.loads(get(folder+"/"+file))
            assert r["mode"]==folder and r["origin"]==origin and r["candidateSeal"]==seal and r["files"]==count
            assert all(r[k] is True for k in ["inventoryVerified","securityHeaders","apiDenied","encodedApiDenied","missingRoute404"])
            assert r["releaseAdmission"] is False and r["deploy"] is False
print("BFIT_SUCCESSOR_HOST_EVIDENCE_VERIFIED",meta["id"])
