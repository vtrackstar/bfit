"""Separate restricted host review derived from exact sealed archives.
Proposed names only; no provider creation, deployment or activation.
"""
import hashlib,json,os,sys,zipfile,base64,subprocess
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
# Exact guest file hashes/counts from run 49148536516, not a global rewrite.
GUEST_SEAL="c5d1194d4646b99fb7f651a41279e7bb481eacd30ca6d59e38d2c0dd4cfb2619"
GUEST_PINS={
 "app/native-recovery-review.mjs":("f575c657413f63f0c484b5166c95af493a69deea97d2369c8381a801c666667d",1),
 "destination-record-review.mjs":("8c7be51f69aa661945202b7e0f2695dddfcfd28e5dd338bbf77dc1dd2747237c",1),
 "install-worker.js":("b71101cb2b2ea6a89dc6a6e4059a0b8fb184c8ccf9ed193ac213f4b7cb82f9b1",1),
 "install/download.mjs":("679baa32b6e32a8346abc1598dda121db2e9ab345990783bb8428a0ce305c406",1),
 "nutrition/full-preview-bridge.mjs":("b6736b9d5b5119d463fe42c6e30fb51cd62c1ccd9d8a0f77aeb4ece6c68b288b",1),
 "nutrition/full-session-preview.mjs":("a78c0a6bdac593e087f5b74d56f90b2c7ad324ffc60456a955fe9afee7c8f36f",1),
 "runtime/common-5k-lifecycle.fixture.mjs":("3aae3ce7b7cf67f4dec3cacfb5c5511b129aef4542f3d3185155bca059f1cadb",1),
 "runtime/common-safety-actions.mjs":("f2098a71164dd9ccc2beb761728adbc75d810bbcf838914c1be3f5885a6eccd2",1),
 "runtime/common-transaction.fixture.mjs":("3e1a61a23849f65bc800895b77f7fc13cc7ce44561d318bb419e1e5b531146bc",4),
 "runtime/local-record-backup.fixture.mjs":("d5a59b8eae248188ad08d147e1fedda39038e0bd37bf428d40b1c30f882d7efc",1),
 "runtime/native-snapshot-workout-runtime.mjs":("6b869a0495047ca73e01cf62a1c802fd524bdb251104c0d2d7510195120a0be1",1),
 "runtime/pistol-action-recovery.fixture.mjs":("9494b36867edd30951dd6438d014207fab23730b8f0a5e5b310036b19f79d5db",1),
 "runtime/routine-transaction-runtime.mjs":("6764fceb9fe10b6aa111556e803204382cf899b184208fbdeeb3d5e3894199f5",1)}
def isolated_guest(h):
    root=Path("combined-guest-release2-source")
    inv="app/package-inventory.json"
    prefix="assets/bfit/app/"
    raw=(root/inv).read_bytes()
    assert sha(raw)==GUEST_SEAL and h[prefix+inv]==raw
    spec=json.loads(raw)
    original={e["path"]:(root/safe(e["path"])).read_bytes() for e in spec["entries"]}
    assert len(original)==173
    for e in spec["entries"]:
        p=e["path"];b=original[p]
        assert len(b)==e["bytes"] and sha(b)==e["sha256"]
        if p!="app/account.html":assert h[prefix+p]==b
    observed={p for p,b in original.items() if p.endswith((".mjs",".js",".html",".json",".css",".txt",".webmanifest")) and OLD in b}
    assert observed==set(GUEST_PINS),{"unexpectedGuest":sorted(observed-set(GUEST_PINS)),"missingGuest":sorted(set(GUEST_PINS)-observed)}
    files=dict(original)
    for p,(digest,count) in GUEST_PINS.items():
        assert sha(original[p])==digest and original[p].count(OLD)==count,p
        if p not in ("install-worker.js","install/download.mjs"):
            files[p]=original[p].replace(OLD,ORIGIN)
    # Keep the account overlay online-only; the existing cohort builder
    # excludes account/auth/technical and preserves the reviewed byte budget.
    files["app/account.html"]=h[prefix+"app/account.html"]
    assert b"data-connected-training" in files["app/account.html"]
    old_worker=original["install-worker.js"].splitlines()[0]
    assert old_worker.startswith(b"const COHORT=") and old_worker.endswith(b";")
    old_cohort=json.loads(old_worker[len(b"const COHORT="):-1])
    assert len(old_cohort["entries"])==118
    # Reuse the actual production builder, checking the unmodified guest
    # worker/manager round trip before emitting any derivative.
    js=r'''
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {buildMobileCohort} from "./technical/mobile-offline/build-mobile-cohort.mjs";
import {mobileManager} from "./technical/mobile-offline/mobile-installation-adapter.mjs";
const input=JSON.parse(readFileSync(0,"utf8")),digest=b=>createHash("sha256").update(b).digest("hex");
const decode=o=>new Map(Object.entries(o).map(([p,b])=>[p,Buffer.from(b,"base64")]));
const original=decode(input.original),candidate=decode(input.candidate);
const paths=input.oldCohort.entries.map(e=>e.path);
const build=files=>{const entries=[...files].sort(([a],[b])=>a.localeCompare(b)).map(([path,b])=>({path,bytes:b.length,sha256:digest(b)}));const inventory=Buffer.from(JSON.stringify({releaseAdmission:false,entries})),inventorySha256=digest(inventory);return buildMobileCohort({inventory,inventorySha256,review:{inventorySha256,releaseAdmission:false,paths},readBytes:p=>files.get(p)});};
const old=build(original);
assert.equal(old.id,input.oldCohort.id);
assert.deepEqual(old.entries,input.oldCohort.entries);
for(const [p,b] of mobileManager({origin:input.oldOrigin,cohort:old}))assert.deepEqual(b,original.get(p),"old manager round-trip "+p);
const next=build(candidate);
assert.notEqual(next.id,old.id);
assert.deepEqual(next.entries.map(e=>e.path),paths);
assert(!paths.includes("app/account.html")&&!paths.some(p=>p.startsWith("technical/")));
const generated=mobileManager({origin:input.origin,cohort:next});
// Private Access-protected host only. Auth cookie is necessary on same-origin
// static downloads, never on arbitrary destinations. Preserve hash checking,
// redirect:error, the exact 118-entry cohort and the public manager bytes.
const worker=generated.get("install-worker.js").toString("utf8");
assert.equal(worker.split('credentials:"omit"').length,3);
generated.set("install-worker.js",Buffer.from(worker.replaceAll('credentials:"omit"','credentials:"same-origin"')));
console.log(JSON.stringify({id:next.id,oldId:old.id,entries:next.entries,files:Object.fromEntries([...generated].map(([p,b])=>[p,b.toString("base64")]))}));
'''
    encode=lambda f:{p:base64.b64encode(b).decode() for p,b in f.items()}
    data={"original":encode(original),"candidate":encode(files),"oldCohort":old_cohort,"oldOrigin":OLD.decode(),"origin":ORIGIN.decode()}
    result=subprocess.run(["node","--input-type=module","-e",js],input=json.dumps(data),text=True,capture_output=True,check=False)
    assert result.returncode==0,result.stderr[-3500:]
    rebuilt=json.loads(result.stdout)
    for p,b in rebuilt["files"].items():files[p]=base64.b64decode(b,validate=True)
    for e in rebuilt["entries"]:
        b=files[e["path"]];assert len(b)==e["bytes"] and sha(b)==e["sha256"]
    assert len(files)==173
    changes=[p for p in sorted(files) if files[p]!=original[p]]
    permitted=set(GUEST_PINS)|{"app/account.html","install/download-info.json"}
    assert set(changes)<=permitted,sorted(set(changes)-permitted)
    for p,b in files.items():h[prefix+p]=b
    new_entries=manifest(files)
    qa={"scope":"private isolated disposable trial review; not a public release","localBetaAdmission":False,"releaseAdmission":False,"stats":{"files":len(files),"bytes":sum(len(b) for b in files.values())},"entries":new_entries}
    new_raw=(json.dumps(qa,sort_keys=True,indent=2)+"\n").encode()
    assert json.loads(new_raw)==qa
    h[prefix+inv]=new_raw
    return {"baseGuestSeal":GUEST_SEAL,"isolatedGuestSeal":sha(new_raw),"oldCohort":rebuilt["oldId"],"isolatedCohort":rebuilt["id"],"cohortEntries":len(rebuilt["entries"]),"changedGuestPaths":changes,"accountOverlayOnlineOnly":True,"physicalOfflineQualified":False}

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
    for p in REWRITE:
        assert r[p].count(OLD)==1,p
        r[p]=r[p].replace(OLD,ORIGIN)
    # Independently reseal the isolated guest/overlay assets. Do not touch
    # the public guest source, public manifest or server fixture guards.
    guest_review=isolated_guest(h)
    unresolved=[p for p,b in h.items() if p.startswith("assets/") and p.endswith((".js",".mjs",".html",".json",".css",".webmanifest",".txt")) and OLD in b]
    assert not unresolved,{"unresolvedBrowserOriginPaths":sorted(unresolved)}
    print("BFIT_ISOLATED_GUEST_DERIVATIVE_PASS "+json.dumps(guest_review))
    proxy=h["worker/customer-host-proxy.mjs"]
    assert proxy.count(OLD)==1 and proxy.count(OLD_EDGE)==1
    proxy=proxy.replace(OLD,ORIGIN).replace(OLD_EDGE,EDGE)
    # Never send Cloudflare Access or unrelated site cookies to the provider.
    anchor=b'for(const k of ["cookie","origin","sec-fetch-site","content-type","content-length"]){const v=req.headers.get(k);if(v!==null)h.set(k,v);}'
    replacement=b'''for(const k of ["origin","sec-fetch-site","content-type","content-length"]){const v=req.headers.get(k);if(v!==null)h.set(k,v);}
  const raw=req.headers.get("cookie")??"";
  if(raw.length>32768)return HOLD();
  const ownCookies=new Map();
  for(const part of raw.split(";")){
   const item=part.trim(),i=item.indexOf("="),name=i<0?item:item.slice(0,i);
   if(name!=="__Host-bfit-flow"&&name!=="__Host-bfit-customer")continue;
   if(i<0||! /^[a-f0-9]{64}$/.test(item.slice(i+1))||ownCookies.has(name))return HOLD();
   ownCookies.set(name,item.slice(i+1));
  }
  if(ownCookies.size)h.set("cookie",[...ownCookies].map(([k,v])=>k+"="+v).join("; "));'''
    assert proxy.count(anchor)==1
    proxy=proxy.replace(anchor,replacement)
    h["worker/customer-host-proxy.mjs"]=proxy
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
    proof={"commit":spec["commit"],"baseRuntimeSHA256":sha(rp.read_bytes()),"baseHostSHA256":sha(hp.read_bytes()),"baseRuntimeManifestSHA256":sha(original_manifest),"originRewrites":sorted(REWRITE),"retainedServerBrowserGuardSHA256":sha(r[retained]),"guestDerivative":guest_review,"guestRollbackSourceSHA256":host_spec["guestRollbackSourceSHA256"],"configurationSHA256":sha(c),"runtimeFiles":manifest(r),"hostFiles":manifest(h),"privateHostPolicyRequired":True,"accessProtectedDownloads":True,"forwardOnlyBfitCookies":True,"releaseAdmission":False,"deploy":False}
    proof["runtimeArchiveSHA256"]=archive(out/"PRIVATE-ONLY-isolated-runtime-review.zip",r)
    proof["hostArchiveSHA256"]=archive(out/"PRIVATE-ONLY-isolated-host-review.zip",h)
    (out/"configuration-review.json").write_bytes(c)
    (out/"manifest.json").write_text(json.dumps(proof,sort_keys=True,indent=2)+"\n")
    print("BFIT_ISOLATED_ORIGIN_REVIEW_PACKAGE_PASS "+json.dumps({k:proof[k] for k in ("commit","runtimeArchiveSHA256","hostArchiveSHA256","configurationSHA256","deploy","releaseAdmission")}))
if __name__=="__main__":main(*map(Path,sys.argv[1:]))
