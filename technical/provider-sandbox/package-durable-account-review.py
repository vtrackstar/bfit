"""Bind exact tested SQL, protected host and runtime. Review only; no provider calls."""
import hashlib,json,runpy,sys,zipfile
from pathlib import Path,PurePosixPath
ROOT=Path(__file__).resolve().parent
SQL_SHA="bf1325391447a51f227ae9af807d430e49a03effd9f42ff9d580dc3edc20e2b5"
RUNTIME_SHA="8e6cbbb0137a2d503ae8d5e157b6ec8d084f0f053a140f69ab129956dc3a088e"
HOST_SHA="5b6495c6e7403d3d1fbdef010694a0fc38bfa56a5be3c6f5f1d03b00f51edceb"
COHORT="9a3b890ecf5dd649644a90f9daf1af1eb582951e33a0de1e71fed77aecec078c"
ORIGIN="https://bfit-connected-qa.netlify.app"
sha=lambda b:hashlib.sha256(b).hexdigest()
dump=lambda x:(json.dumps(x,sort_keys=True,indent=2)+"\n").encode()
def inv(f):return [{"path":p,"bytes":len(b),"sha256":sha(b)} for p,b in sorted(f.items())]
def load(p,digest,count):
    raw=p.read_bytes()
    assert sha(raw)==digest,p.name
    with zipfile.ZipFile(p) as z:
        names=z.namelist()
        assert len(names)==len(set(names))==count
        for n in names:
            q=PurePosixPath(n)
            assert n and not q.is_absolute() and q.as_posix()==n and ".." not in q.parts and "\\" not in n and ":" not in n,n
        return {n:z.read(n) for n in names}
def body(review):
    assert review.startswith("BEGIN;\n") and review.endswith("\nROLLBACK;\n") and "COMMIT;" not in review
    return review[len("BEGIN;\n"):-len("\nROLLBACK;\n")]
def main(original,latest,out):
    a=json.loads((original/"manifest.json").read_bytes())
    b=json.loads((latest/"manifest.json").read_bytes())
    for m in (a,b):
        assert m["origin"]==ORIGIN and m["deploy"] is False and m["releaseAdmission"] is False and m["providerQualified"] is False
    runtime=load(original/"PRIVATE-ONLY-netlify-runtime.zip",RUNTIME_SHA,77)
    assert a["runtimeArchiveSHA256"]==RUNTIME_SHA and inv(runtime)==a["runtimeFiles"]
    assert b["runtimeArchiveSHA256"]==RUNTIME_SHA and b["runtimeFiles"]==a["runtimeFiles"]
    host=load(latest/"PRIVATE-ONLY-netlify-project.zip",HOST_SHA,281)
    assert b["projectArchiveSHA256"]==HOST_SHA and inv(host)==b["projectFiles"]
    old=load(original/"PRIVATE-ONLY-netlify-project.zip",a["projectArchiveSHA256"],219)
    assert inv(old)==a["projectFiles"]
    for p in ("edge/restricted.mjs","private/customer-host-proxy.mjs","private/netlify-restricted-host-adapter.mjs","netlify.toml"):
        assert host[p]==old[p],p
    base="assets/bfit/app/"
    first=host[base+"install-worker.js"].splitlines()[0]
    assert first.startswith(b"const COHORT=") and first.endswith(b";")
    cohort=json.loads(first[len(b"const COHORT="):-1])
    assert cohort["id"]==COHORT and len(cohort["entries"])==121
    assert b["personalPushupCreditReview"]["cohort"]==COHORT
    for e in cohort["entries"]:
        p=e["path"];raw=host[base+p]
        assert len(raw)==e["bytes"] and sha(raw)==e["sha256"]
        if p.endswith(".html"):assert host[base+"install/raw/"+e["sha256"]+".bin"]==raw
    assert not any(e["path"]=="app/account.html" for e in cohort["entries"])
    sql=body(runpy.run_path(str(ROOT/"build-hosted-core-trial-extension-review.py"))["build"]())+"\n"+body(runpy.run_path(str(ROOT/"build-nonpartitioned-lifecycle-review.py"))["build_hosted_operator"]())
    assert sha(sql.encode())==SQL_SHA
    # Export only review material. No live installer, no database credentials,
    # no executable deployment configuration, no owner approval fabricated.
    assert not out.exists();out.mkdir()
    (out/"REVIEW-ONLY-dormant-install-body.txt").write_bytes(sql.encode())
    manifest={
        "status":"review-only","origin":ORIGIN,
        "providerProject":"bfit-account-sandbox",
        "protectedDeploy":"6b1f55fc6af382eab15433dc",
        "hostArtifact":16711436441,"hostSHA256":HOST_SHA,"hostFiles":281,"offlineCohort":COHORT,
        "runtimeArtifact":16701028902,"runtimeSHA256":RUNTIME_SHA,"runtimeFiles":77,
        "sqlBodySHA256":SQL_SHA,"sqlQualificationRun":49255651169,
        "guestPublicVersionToPreserve":"d4ffb789-2e6a-4f14-9424-68bcdce9e32c",
        "scope":"one new confirmed fictional account, max 24h, no public enrollment, no spending",
        "requiredBeforeInstallation":["verified independent recovery key and backup custody","current authenticated deletion fence and compatible isolated recovery","fresh live baseline and capacity check","explicit exact dormant installation approval"],
        "requiredBeforeTrial":["durable hosted readback with all gates disabled","one privately identified new confirmed disposable user","separate exact trial approval and hard expiry","secure server-only credentials, CA and origin binding","actual authenticated protected asset readback"],
        "ownerApproval":None,"approvedAt":None,"expiresAt":None,"subject":None,"account":None,
        "providerWritesAuthorized":False,"activationAuthorized":False,"releaseAdmission":False}
    (out/"approval-review.json").write_bytes(dump(manifest))
    print("BFIT_DURABLE_ACCOUNT_REVIEW_BINDING_PASS",json.dumps({"sql":SQL_SHA,"host":HOST_SHA,"runtime":RUNTIME_SHA,"cohort":COHORT,"activation":False}))
if __name__=="__main__":main(*map(Path,sys.argv[1:]))
