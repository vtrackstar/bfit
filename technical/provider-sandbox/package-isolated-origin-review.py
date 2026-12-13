"""Separate restricted host review derived from exact sealed archives.
Proposed names only; no provider creation, deployment or activation.
"""
import hashlib,json,os,sys,zipfile
from pathlib import Path,PurePosixPath
OLD=b"https://bfit-app.trainwithbfit.workers.dev"
ORIGIN=b"https://bfit-connected-qa.trainwithbfit.workers.dev"
OLD_EDGE=b"https://plymigufepnnlzgybpuh.supabase.co/functions/v1/bfit-customer-runtime"
EDGE=b"https://plymigufepnnlzgybpuh.supabase.co/functions/v1/bfit-connected-restricted-qa"
REWRITE={"technical/provider-sandbox/"+p for p in (
 "customer-proxy-receiver.mjs","customer-auth-routes-candidate.mjs",
 "customer-provider-auth-adapter.mjs","customer-edge-http-candidate.mjs",
 "customer-runtime-composition.mjs","customer-hosted-state-store.mjs")}
def sha(b):return hashlib.sha256(b).hexdigest()
def safe(name):
    p=PurePosixPath(name)
    assert p.as_posix()==name and not p.is_absolute() and all(x not in ("",".","..") for x in p.parts) and "\\" not in name and ":" not in name
    return name
def load(path):
    with zipfile.ZipFile(path) as z:
        assert len(z.namelist())==len(set(z.namelist()))
        return {safe(n):z.read(n) for n in z.namelist()}
def archive(path,files):
    with zipfile.ZipFile(path,"w",compression=zipfile.ZIP_DEFLATED) as z:
        for n,b in sorted(files.items()):
            e=zipfile.ZipInfo(safe(n),(1980,1,1,0,0,0));e.compress_type=zipfile.ZIP_DEFLATED
            z.writestr(e,b)
    assert load(path)==files
    return sha(path.read_bytes())
def manifest(files):
    return [{"path":p,"bytes":len(b),"sha256":sha(b)} for p,b in sorted(files.items())]
def write(root,files):
    for n,b in files.items():
        p=root/safe(n);p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(b)
def main(runtime_dir,host_dir,out):
    out.mkdir(parents=True,exist_ok=False)
    rp=runtime_dir/"PRIVATE-ONLY-restricted-runtime-source.zip"
    hp=host_dir/"PRIVATE-ONLY-connected-host-layout.zip"
    r,h=load(rp),load(hp)
    original_manifest=r.pop("manifest.json")
    spec=json.loads(original_manifest)
    assert spec["commit"]==os.environ["GITHUB_SHA"] and spec["defaultOff"] is True and spec["deploy"] is False
    assert manifest(r)==spec["files"]
    assert (runtime_dir/"manifest.json").read_bytes()==original_manifest
    host_spec=json.loads((host_dir/"host-review.json").read_bytes())
    assert host_spec["sourceRevision"]==spec["commit"] and host_spec["privateLayoutSHA256"]==sha(hp.read_bytes()) and host_spec["deploy"] is False
    assert len(h)==len(host_spec["assetRoutes"])+1
    for e in host_spec["assetRoutes"]:
        b=h["assets"+e["path"]];assert len(b)==e["bytes"] and sha(b)==e["sha256"]
    assert sha(h["worker/customer-host-proxy.mjs"])==host_spec["hostProxySHA256"]
    # Explicit finite origin replacements, never a blanket substitution.
    observed={p for p,b in r.items() if p.endswith((".mjs",".ts")) and OLD in b}
    # The portable server validation closure retains the original native
    # transaction fixture. Its four browser-only guards must NOT be retargeted
    # or relaxed in the server copy. Pin both bytes and exact reference count.
    retained="server-review/native/runtime/common-transaction.fixture.mjs"
    assert observed==REWRITE|{retained},{"unexpectedOriginPaths":sorted(observed-REWRITE-{retained}),"missingOriginPaths":sorted((REWRITE|{retained})-observed),"counts":{p:r[p].count(OLD) for p in sorted(observed)}}
    assert sha(r[retained])=="3e1a61a23849f65bc800895b77f7fc13cc7ce44561d318bb419e1e5b531146bc" and r[retained].count(OLD)==4
    # Browser assets remain source-only until their separate origin-bound
    # derivative, offline cohort and data preservation are qualified.
    # Emit a narrow server review artifact independently of the host HOLD.
    server_review={"commit":spec["commit"],"baseRuntimeSHA256":sha(rp.read_bytes()),"retainedBrowserGuardPath":retained,"retainedBrowserGuardSHA256":sha(r[retained]),"retainedGuardCount":4,"rewrittenRuntimePaths":sorted(REWRITE),"hostQualification":"HOLD","deploy":False,"releaseAdmission":False}
    for p in REWRITE:
        assert r[p].count(OLD)==1,p
        r[p]=r[p].replace(OLD,ORIGIN)
    # The original host archive is not suitable for an isolated browser.
    # Record the server derivative for review without certifying host assets.
    server_review["runtimeFiles"]=manifest(r)
    server_review["runtimeArchiveSHA256"]=archive(out/"PRIVATE-ONLY-isolated-runtime-review.zip",r)
    (out/"server-origin-review.json").write_text(json.dumps(server_review,sort_keys=True,indent=2)+"\n")
    print("BFIT_ISOLATED_SERVER_ORIGIN_REVIEW_PASS "+json.dumps({k:server_review[k] for k in ("commit","runtimeArchiveSHA256","retainedBrowserGuardSHA256","hostQualification","deploy","releaseAdmission")}))
    # Stop before emitting a misleading host package. A separate resealed
    # browser derivative and offline cohort qualification are still required.
    return
    proxy=h["worker/customer-host-proxy.mjs"]
    assert proxy.count(OLD)==1 and proxy.count(OLD_EDGE)==1
    h["worker/customer-host-proxy.mjs"]=proxy.replace(OLD,ORIGIN).replace(OLD_EDGE,EDGE)
    # Explicit isolation gate around all routes, independent of API switch.
    wrapper=b'''import {createCustomerHostProxy} from "./customer-host-proxy.mjs";
const ORIGIN="https://bfit-connected-qa.trainwithbfit.workers.dev";
const hold=()=>new Response("Restricted trial unavailable.",{status:503,headers:{"cache-control":"private, no-store","x-robots-tag":"noindex, nofollow","referrer-policy":"no-referrer","content-security-policy":"default-src 'none'; frame-ancestors 'none'"}});
export function createRestrictedHost(fetcher=fetch){const proxy=createCustomerHostProxy(fetcher);return {async fetch(req,env){
 if(new URL(req.url).origin!==ORIGIN||env.BFIT_RESTRICTED_HOST_PREVIEW!=="enabled")return hold();
 return proxy.fetch(req,env);
}};}
export default createRestrictedHost();
'''
    h["worker/restricted-host-review.mjs"]=wrapper
    # Candidate-only settings for review, not Wrangler deployment config.
    config={"proposedWorker":"bfit-connected-qa","proposedOrigin":ORIGIN.decode(),"proposedEdgeFunction":"bfit-connected-restricted-qa","proposedCallback":ORIGIN.decode()+"/bfit/api/customer-auth/callback","verifyJwt":False,"customProxyAuthenticationRequired":True,"hostAccessPolicyVerified":False,"hostExistsVerified":False,"assetsBinding":"ASSETS","runWorkerFirst":["/*"],"vars":{"BFIT_RESTRICTED_HOST_PREVIEW":"disabled","BFIT_CONNECTED_PROXY":"disabled"},"previewUrls":False,"publicAdmission":False,"deploy":False}
    c=(json.dumps(config,sort_keys=True,indent=2)+"\n").encode()
    proof={"commit":spec["commit"],"baseRuntimeSHA256":sha(rp.read_bytes()),"baseHostSHA256":sha(hp.read_bytes()),"baseRuntimeManifestSHA256":sha(original_manifest),"originRewrites":sorted(REWRITE),"guestRollbackSourceSHA256":host_spec["guestRollbackSourceSHA256"],"configurationSHA256":sha(c),"runtimeFiles":manifest(r),"hostFiles":manifest(h),"privateHostPolicyRequired":True,"releaseAdmission":False,"deploy":False}
    proof["runtimeArchiveSHA256"]=archive(out/"PRIVATE-ONLY-isolated-runtime-review.zip",r)
    proof["hostArchiveSHA256"]=archive(out/"PRIVATE-ONLY-isolated-host-review.zip",h)
    (out/"configuration-review.json").write_bytes(c)
    (out/"manifest.json").write_text(json.dumps(proof,sort_keys=True,indent=2)+"\n")
    print("BFIT_ISOLATED_ORIGIN_REVIEW_PACKAGE_PASS "+json.dumps({k:proof[k] for k in ("commit","runtimeArchiveSHA256","hostArchiveSHA256","configurationSHA256","deploy","releaseAdmission")}))
if __name__=="__main__":main(*map(Path,sys.argv[1:]))
