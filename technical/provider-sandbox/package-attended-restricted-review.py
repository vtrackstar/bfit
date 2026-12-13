"""Assemble the exact already-qualified restricted host/runtime for attended review.

This does not deploy, use provider credentials, open a gate, or generate a
commit-capable migration. Only a separately authorized operator may proceed.
"""
import hashlib,json,runpy,sys,zipfile
from pathlib import Path,PurePosixPath
ROOT=Path(__file__).resolve().parent
SOURCE="69eca2a8928656c6462e39e054294eee168e9165"
HOST="e8f0cdf7aad21469381a86204505bf1663eca50c1f076ac93e804f97f05ac096"
RUNTIME="77a0c6775af5a8aa728b80c238b919a569b166c02cdf49ca2331c91f94218576"
CONFIG="9c6400fea60bb13b47e3febeb4a883a034456fbc1ada181a3fd62980a67c055e"
GUEST="6a6daccbe1b8abdba480cff9b7805c2984778f36c677f7c4d0e86f1b74e59a2e"
COHORT="6429d952c8dc7ba694d645c5f750ee3d84ff6fe68ffa0eabb07027227b4ab78c"
ORIGIN="https://bfit-connected-qa.trainwithbfit.workers.dev"
def sha(b):return hashlib.sha256(b).hexdigest()
def dump(v):return (json.dumps(v,sort_keys=True,indent=2)+"\n").encode()
def read_zip(raw,entries):
    expected={e["path"]:e for e in entries}
    assert len(expected)==len(entries)
    with zipfile.ZipFile(raw) as z:
        assert len(z.namelist())==len(expected) and set(z.namelist())==set(expected)
        files={}
        for p,e in expected.items():
            q=PurePosixPath(p)
            assert not q.is_absolute() and q.as_posix()==p and ".." not in q.parts and "\\" not in p and ":" not in p
            b=z.read(p)
            assert len(b)==e["bytes"] and sha(b)==e["sha256"]
            files[p]=b
        return files
def main(source,out):
    assert not out.exists()
    out.mkdir(parents=True)
    proof_raw=(source/"manifest.json").read_bytes()
    proof=json.loads(proof_raw)
    assert proof["commit"]==SOURCE and proof["releaseAdmission"] is False and proof["deploy"] is False
    assert proof["accessProtectedDownloads"] is True and proof["forwardOnlyBfitCookies"] is True
    h=source/"PRIVATE-ONLY-isolated-host-review.zip"
    r=source/"PRIVATE-ONLY-isolated-runtime-review.zip"
    c=(source/"configuration-review.json").read_bytes()
    assert sha(h.read_bytes())==proof["hostArchiveSHA256"]==HOST
    assert sha(r.read_bytes())==proof["runtimeArchiveSHA256"]==RUNTIME
    assert sha(c)==proof["configurationSHA256"]==CONFIG
    host=read_zip(h,proof["hostFiles"])
    runtime=read_zip(r,proof["runtimeFiles"])
    config=json.loads(c)
    assert config["proposedWorker"]=="bfit-connected-qa" and config["proposedOrigin"]==ORIGIN
    assert config["proposedEdgeFunction"]=="bfit-connected-restricted-qa" and config["verifyJwt"] is False
    assert config["hostAccessPolicyVerified"] is False and config["hostExistsVerified"] is False and config["deploy"] is False
    assert config["proposedCallback"]==ORIGIN+"/bfit/api/customer-auth/callback"
    assert proof["guestDerivative"]["isolatedCohort"]==COHORT
    assert sha(host["assets/bfit/app/app/package-inventory.json"])==GUEST
    assert len(host)==len(proof["hostFiles"]) and "worker/restricted-host-review.mjs" in host
    assert "index.ts" in runtime and "deno.lock" in runtime
    assert b'BFIT_RESTRICTED_HOST_PREVIEW!=="enabled"' in host["worker/restricted-host-review.mjs"]
    assert b'BFIT_CONNECTED_PROXY!=="enabled"' in host["worker/customer-host-proxy.mjs"]
    assert b'BFIT_RESTRICTED_TRIAL_ENABLED")!=="enabled"' in runtime["index.ts"]
    # No root repository config, custom domains, routes, production Worker,
    # secret values, auto-deploy integration or preview exposure.
    wrangler={"name":config["proposedWorker"],"main":"worker/restricted-host-review.mjs",
        "compatibility_date":"2026-12-08","workers_dev":True,"preview_urls":False,
        "assets":{"directory":"./assets","binding":"ASSETS","run_worker_first":True,"html_handling":"none","not_found_handling":"none"},
        "vars":{"BFIT_RESTRICTED_HOST_PREVIEW":"disabled","BFIT_CONNECTED_PROXY":"disabled"}}
    assert wrangler["name"]!="bfit-app" and wrangler["assets"]["run_worker_first"] is True
    # Config is review input only. It is not placed in a deployable root.
    sql=runpy.run_path(str(ROOT/"build-hosted-core-trial-extension-review.py"))["build"]().encode()
    assert sql.startswith(b"BEGIN;\n") and sql.endswith(b"\nROLLBACK;\n")
    assert b"COMMIT;" not in sql
    # The two qualified reviews were rehearsed together under the modeled
    # hosted operator. Strip only their outer transaction boundaries, so
    # the lifecycle observes the dormant core, then roll back everything.
    lifecycle=runpy.run_path(str(ROOT/"build-nonpartitioned-lifecycle-review.py"))["build_hosted_operator"]().encode()
    assert lifecycle.startswith(b"BEGIN;\n") and lifecycle.endswith(b"\nROLLBACK;\n") and b"COMMIT;" not in lifecycle
    combined=b"BEGIN;\n"+sql[len(b"BEGIN;\n"):-len(b"\nROLLBACK;\n")]+b"\n"+lifecycle[len(b"BEGIN;\n"):-len(b"\nROLLBACK;\n")]+b"\nROLLBACK;\n"
    assert combined.count(b"BEGIN;\n")==1 and combined.count(b"\nROLLBACK;\n")==1 and b"COMMIT;" not in combined
    backup=(ROOT/"FREE-PLAN-BACKUP-RECOVERY.md").read_bytes()
    files={"REVIEW-ONLY-wrangler.json":dump(wrangler),"ROLLBACK-ONLY-core-trial-extension.sql":sql,
           "qualified-host.zip":h.read_bytes(),"qualified-runtime.zip":r.read_bytes(),
           "qualified-manifest.json":proof_raw,"qualified-configuration.json":c,"ROLLBACK-ONLY-core-and-lifecycle-review.sql":combined,"FREE-PLAN-BACKUP-RECOVERY.md":backup}
    approval={"candidate":SOURCE,"hostSHA256":HOST,"runtimeSHA256":RUNTIME,"reviewConfigurationSHA256":CONFIG,
        "wranglerReviewSHA256":sha(files["REVIEW-ONLY-wrangler.json"]),"rollbackSQLSHA256":sha(sql),
        "combinedRollbackReviewSHA256":sha(combined),"lifecycleQualificationCommit":"289d61c64a55b186fb93319f6ea6e3e717bfd6fc",
        "lifecycleQualificationRun":49153546487,"backupTransportQualificationRun":49151333776,"backupProcedureSHA256":sha(backup),
        "hostedLifecycleVerified":False,"actualBackupCustodyVerified":False,
        "guestSHA256":GUEST,"offlineCohortSHA256":COHORT,"scope":"one explicitly approved disposable account; no public enrollment",
        "origin":ORIGIN,"providerProject":"bfit-account-sandbox","providerRegion":"us-east-1",
        "edgeFunction":"bfit-connected-restricted-qa","gatewayJWTVerification":False,
        "customProxyCredentialRequired":True,"approval":None,"expires":None,
        "providerWritesAuthorized":False,"hostDeploymentAuthorized":False,"releaseAdmission":False}
    files["approval-review.json"]=dump(approval)
    checklist={"beforeHostPreview":["Confirm proposed Worker name unused or separately owned by this trial; do not replace existing bfit-app.",
        "Check available plan capacity and use existing no-additional-spend account.",
        "Create/review dedicated disabled host configuration, preview URLs off, no custom routes.",
        "Require Access on this Worker only; explicit authorized operator identities, no bypass rule; read back actual policy.",
        "Verify anonymous root/static/API denial, exact host readback and provider-off status before enabling preview.",
        "Account page and credentials never cached; downloaded static cohort can remain usable offline after Access expiry."],
      "beforeProviderWrites":["Obtain explicit candidate-bound Q04 authorization and expiry; no real customer identity.",
        "Recheck exact database role/function fingerprints and gate state; core extension remains rollback-only.",
        "Confirm newly designated disposable identity privately and actual callback allowlist.",
        "Review exact Edge function slug and gateway custom authentication; no overwrite of any existing endpoint.",
        "Confirm existing project-level secret custody and consumers; do not rotate, overwrite or remove shared credentials.",
        "Review the combined rollback-only core/lifecycle SQL and actual operator fingerprints; no live migration authority. Verify provider worker revocation, actual backup custody and independent restore/non-resurrection evidence; no release on missing evidence."],
      "retirement":["Close admission and reconcile unknown receipts before any retry.",
        "Sign out and independently verify session invalidation; reconcile trial-owned resources only.",
        "Do not clear local records, downgrade active schema or claim provider backups erased.",
        "Retain required minimal receipt and protected deletion-ledger evidence; keep public guest host unchanged."],
      "deploy":False}
    files["operator-checklist.json"]=dump(checklist)
    inventory=[{"path":p,"bytes":len(b),"sha256":sha(b)} for p,b in sorted(files.items())]
    files["review-inventory.json"]=dump({"files":inventory,"approvalSHA256":sha(files["approval-review.json"]),"deploy":False})
    dest=out/"PRIVATE-ONLY-attended-restricted-review.zip"
    with zipfile.ZipFile(dest,"w",compression=zipfile.ZIP_DEFLATED) as z:
        for p,b in sorted(files.items()):
            e=zipfile.ZipInfo(p,(1980,1,1,0,0,0));e.compress_type=zipfile.ZIP_DEFLATED
            z.writestr(e,b)
    with zipfile.ZipFile(dest) as z:
        assert set(z.namelist())==set(files)
        for p,b in files.items():assert z.read(p)==b
    (out/"review-inventory.json").write_bytes(files["review-inventory.json"])
    print("BFIT_ATTENDED_RESTRICTED_REVIEW_PACKAGE_PASS "+json.dumps({"source":SOURCE,"archiveSHA256":sha(dest.read_bytes()),"approvalReviewSHA256":sha(files["approval-review.json"]),"rollbackSQLSHA256":sha(sql),"combinedRollbackReviewSHA256":sha(combined),"backupProcedureSHA256":sha(backup),"wranglerReviewSHA256":sha(files["REVIEW-ONLY-wrangler.json"]),"hostFiles":len(host),"runtimeFiles":len(runtime),"deploy":False}))
if __name__=="__main__":main(*map(Path,sys.argv[1:]))
