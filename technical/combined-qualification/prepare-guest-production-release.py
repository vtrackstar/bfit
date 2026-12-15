#!/usr/bin/env python3
"""Prepare two exact Wrangler configs from the already-qualified guest host layout.

This script never deploys. Cloudflare Builds uses its separate deploy command only
after this build and both dry-runs succeed.
"""
from pathlib import Path
import hashlib, json, shutil

ROOT=Path.cwd()
HOST=ROOT/"local-beta-host"
OUT=ROOT/"bfit-app-guest-release"
EXPECTED_HOST_SEAL="b56b7550f1039f3aea59a316911dd964c025f9b72b9f8fd5f8f30501399ea32c"
EXPECTED_PARENT_SEAL="dc71fc51a28b023bb58866e816bd565dfa6b00c368c4406202168b2fe6819054"
EXPECTED_PACKAGE_SEAL="ed4ecff54ca67b7679ca717d2855db451b96cb601e636861647ea76d949a3c42"
RELEASE_BRANCH_BASE_SHA="85aca142f77d7f37c881376b4b523d9977ca6948"\nPACKAGE_SOURCE_SHA="678f20468d090e1e072673f32c93af434aca68e6"\nHOST_PREP_SOURCE_SHA="a43d373f29122ae3f50fc07b397119cdb4b7bc0d"
PACKAGE_RUN_ID=49535515304
HOST_RUN_ID=49535592673

def sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()

def read_json(path: Path):
    return json.loads(path.read_text())

review=read_json(HOST/"host-layout-review.json")
assert review["status"]=="host-layout-staged-only"
assert review["candidateSeal"]==EXPECTED_HOST_SEAL
assert review["parentSeal"]==EXPECTED_PARENT_SEAL
assert review["files"]==176 and review["offlineAssets"]==121
assert review["protectedSourceParity"] is True
assert review["primaryTabs"]==["Today","Train","Progress","More"]
assert review["nutritionWorkspace"] is True
assert review["accountSync"] is False and review["apiDenied"] is True
assert review["releaseAdmission"] is False
assert review["deploy"] is False and review["productionChanged"] is False

package_review=read_json(ROOT/"athlete-first-package"/"review.json")
assert package_review["candidateSeal"]==EXPECTED_PACKAGE_SEAL
assert package_review["releaseAdmission"] is False and package_review["deploy"] is False

inventory_path=HOST/"assets"/"bfit"/"app"/"app"/"package-inventory.json"
inventory_raw=inventory_path.read_bytes()
assert sha(inventory_raw)==EXPECTED_HOST_SEAL
inventory=json.loads(inventory_raw)
entries=inventory["entries"]
assert len(entries)==176 and len({e["path"] for e in entries})==176
for entry in entries:
    path=Path(entry["path"])
    assert not path.is_absolute() and ".." not in path.parts and "\\" not in entry["path"]
    raw=(HOST/"assets"/"bfit"/"app"/entry["path"]).read_bytes()
    assert len(raw)==entry["bytes"] and sha(raw)==entry["sha256"],entry["path"]

base_config=read_json(HOST/"wrangler.jsonc")
assert base_config["name"]=="bfit-host-rehearsal"
assert base_config["main"]=="worker.mjs"
assert base_config["assets"]["directory"]=="./assets"
assert base_config["assets"]["binding"]=="ASSETS"
assert base_config["assets"]["run_worker_first"]==["/bfit/api/*","/bfit/app/nutrition/*"]
assert base_config["workers_dev"] is True and base_config["preview_urls"] is False
assert (HOST/"worker.mjs").is_file()

assert not OUT.exists(),"Refusing to overwrite a previous release package"
OUT.mkdir()
shutil.copytree(HOST/"assets",OUT/"assets")
shutil.copy2(HOST/"worker.mjs",OUT/"worker.mjs")
shutil.copy2(HOST/"host-layout-review.json",OUT/"host-layout-review.json")

staging=dict(base_config)
staging["name"]="bfit-host-rehearsal"
production=dict(base_config)
production["name"]="bfit-app"
(OUT/"wrangler-staging.jsonc").write_text(json.dumps(staging,indent=2)+"\n")
(OUT/"wrangler-production.jsonc").write_text(json.dumps(production,indent=2)+"\n")

manifest={
    "kind":"bfit-unified-guest-production-candidate",
    "sourceMainSha":PACKAGE_SOURCE_SHA,\n    "hostPrepSourceSha":HOST_PREP_SOURCE_SHA,\n    "releaseBranchBaseSha":RELEASE_BRANCH_BASE_SHA,
    "packageWorkflowRunId":PACKAGE_RUN_ID,
    "hostStagingWorkflowRunId":HOST_RUN_ID,
    "packageCandidateSeal":EXPECTED_PACKAGE_SEAL,
    "candidateSeal":EXPECTED_HOST_SEAL,
    "parentSeal":EXPECTED_PARENT_SEAL,
    "files":176,
    "offlineAssets":121,
    "primaryTabs":["Today","Train","Progress","More"],
    "nutritionWorkspace":True,
    "accountSync":False,
    "cloudSync":False,
    "restore":False,
    "apiDenied":True,
    "releaseAdmission":False,
    "stagingConfig":"wrangler-staging.jsonc",
    "productionConfig":"wrangler-production.jsonc",
    "productionConfigPrepared":True,
    "deployPerformed":False
}
(OUT/"release-manifest.json").write_text(json.dumps(manifest,indent=2)+"\n")
ready={
    "candidateSeal":EXPECTED_HOST_SEAL,
    "releaseAdmission":False,
    "productionConfigPrepared":True,
    "bothWranglerDryRunsRequired":True,
    "deployPerformed":False
}
(OUT/"release-ready.json").write_text(json.dumps(ready,indent=2)+"\n")
print(json.dumps({"prepared":True,"candidateSeal":EXPECTED_HOST_SEAL,"files":176,"offlineAssets":121,"stagingWorker":"bfit-host-rehearsal","productionWorker":"bfit-app","deploy":False}))
