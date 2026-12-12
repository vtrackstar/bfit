"""Build exact private host-review and guest rollback byte layouts.

No deployment, secrets, provider mutation, runnable Wrangler configuration or
claim of publication approval. The candidate contains review-only features;
its asset tree must not be uploaded to a public host.
"""
import hashlib,json,sys
from pathlib import Path
import importlib.util
spec=importlib.util.spec_from_file_location("sealed_archive",Path(__file__).with_name("package-sealed-launch-review.py"))
archive=importlib.util.module_from_spec(spec);spec.loader.exec_module(archive)
sha=archive.sha
need=archive.need
PREFIX="bfit/app/"
GUEST="b2a083d0b52b1794d534d1e40021d163b26bf464d6e8736e0f13c435d20fa564"
def build(output):
    out=Path(output);out.mkdir(parents=True,exist_ok=False)
    root=Path("combined-nutrition-current-candidate")
    report=json.loads((root/"review.json").read_text())
    need(report["releaseAdmission"] is False and report["deploy"] is False and report["nutritionCloudSync"] is False and report["physicalInstallationVerified"] is False,"candidate must remain held")
    need(report["basePath"]=="/"+PREFIX and report["origin"]=="https://bfit-app.trainwithbfit.workers.dev","host identity")
    seal=report["candidateSeal"]
    current=archive.verified(root/"candidate",seal)
    prior=archive.verified("combined-guest-release2-source",GUEST)
    need(len(prior)==96,"exact existing guest inventory")
    need("nutrition/local-device-namespace.mjs" in current,"isolated nutrition namespace")
    need("app/combined-local-archive.html" in current,"combined archive")
    need("app/account.html" in current and b"<form id=\"auth\" hidden inert>" in current["app/account.html"],"inactive account surface")
    headers=report["headers"]
    need(headers.get("Cache-Control")=="no-store" and headers.get("X-Robots-Tag")=="noindex, nofollow","review headers")
    policy=headers.get("Content-Security-Policy","")
    need("frame-ancestors 'none'" in policy and "connect-src 'self'" in policy,"review security policy")
    entries=[]
    for name,content in sorted(current.items()):
        per=dict(headers)
        if name.startswith("nutrition/") and name.endswith(".html"):
            per["Content-Security-Policy"]=policy.replace("frame-ancestors 'none'","frame-ancestors 'self'")
        if name=="install-worker.js":per["Service-Worker-Allowed"]="/"+PREFIX
        entries.append({"path":"/"+PREFIX+name,"bytes":len(content),"sha256":sha(content),"headers":per})
    need(len(entries)==len(current),"exact route inventory")
    c=archive.archive(out/"PRIVATE-ONLY-host-layout.zip",{PREFIX+n:b for n,b in current.items()})
    g=archive.archive(out/"guest-rollback-source.zip",{PREFIX+n:b for n,b in prior.items()})
    contract={"scope":"private host layout and exact guest rollback source only","releaseAdmission":False,"deploy":False,"publicAccess":False,"candidateSeal":seal,"previousGuestSeal":GUEST,"rollbackScope":"Exact previous guest bytes only; NOT authorized for automatic downgrade after a nutrition row has been created. Keep combined reader compatible with stored data; never reset or remove nutrition to roll back.","automaticRollbackAuthorized":False,"origin":report["origin"],"entries":entries,"candidateArchive":c,"rollbackArchive":g,"forbiddenRoutes":["/bfit/api/customer-service","/bfit/api/customer-auth/confirm-control","/bfit/app/probe.html","/bfit/app/app/coaching.html","/bfit/app/app/personalized.html"],"outstanding":["verified private-host admission","production catalog admission","hosted callback and account activation","customer synchronization and restore review","post-nutrition rollback compatibility","live deployment and readback","publication fingerprint"] }
    (out/"private-host-readback-review.json").write_text(json.dumps(contract,sort_keys=True,indent=2)+"\n",encoding="utf-8")
    # Explicitly do not generate a deployable config or automatic publishing command.
    print("BFIT_PRIVATE_HOST_LAYOUT_VERIFIED "+json.dumps({"candidate":c,"guest":g,"seal":seal,"releaseAdmission":False,"deploy":False},sort_keys=True))
if __name__=="__main__":build(sys.argv[1])
