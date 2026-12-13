"""Derive a restricted Netlify review package from the exact sealed candidate.
No provider call, credentials, activation, deployment, or release admission.
Run from repository root: python .../package-netlify-restricted-review.py SEALED_DIR OUTPUT_DIR
"""
import base64, hashlib, json, subprocess, sys, zipfile
from pathlib import Path, PurePosixPath
OLD=b"https://bfit-connected-qa.trainwithbfit.workers.dev"
NEW=b"https://bfit-connected-qa.netlify.app"
PREFIX="assets/bfit/app/"
GUEST=PREFIX+"app/package-inventory.json"
HOST="913ab58b83f2235b9e1ef382684568be4a8441eebce62fb8be5e037eb2d56924"
RUNTIME="77a0c6775af5a8aa728b80c238b919a569b166c02cdf49ca2331c91f94218576"
SOURCE="889c3dc479a8e7795f9f2d0ae9aaf9c6686a3f73"
HOST_PINS={PREFIX+p:n for p,n in {
 "app/native-recovery-review.mjs":1,"destination-record-review.mjs":1,
 "install-worker.js":1,"install/download.mjs":1,"nutrition/full-preview-bridge.mjs":1,
 "nutrition/full-session-preview.mjs":1,"runtime/common-5k-lifecycle.fixture.mjs":1,
 "runtime/common-safety-actions.mjs":1,"runtime/common-transaction.fixture.mjs":4,
 "runtime/local-record-backup.fixture.mjs":1,"runtime/native-snapshot-workout-runtime.mjs":1,
 "runtime/pistol-action-recovery.fixture.mjs":1,"runtime/routine-transaction-runtime.mjs":1}.items()}
HOST_PINS.update({"worker/customer-host-proxy.mjs":1,"worker/restricted-host-review.mjs":1})
RUNTIME_PINS={"technical/provider-sandbox/"+p:1 for p in (
 "customer-auth-routes-candidate.mjs","customer-edge-http-candidate.mjs",
 "customer-hosted-state-store.mjs","customer-provider-auth-adapter.mjs",
 "customer-proxy-receiver.mjs","customer-runtime-composition.mjs")}
sha=lambda b:hashlib.sha256(b).hexdigest()
dump=lambda o:(json.dumps(o,sort_keys=True,indent=2)+"\n").encode()
def safe(n):
 p=PurePosixPath(n)
 assert p.as_posix()==n and not p.is_absolute() and not any(x in ("",".","..") for x in p.parts) and "\\" not in n and ":" not in n,n
 return n
def inventory(files):
 return [{"path":p,"bytes":len(b),"sha256":sha(b)} for p,b in sorted(files.items())]
def load(p,digest,count):
 assert sha(p.read_bytes())==digest
 with zipfile.ZipFile(p) as z:
  assert len(z.namelist())==len(set(z.namelist()))==count
  return {safe(n):z.read(n) for n in z.namelist()}
def write(root,files):
 for n,b in files.items():
  p=root/safe(n);p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(b)
def zipout(path,files):
 with zipfile.ZipFile(path,"w",compression=zipfile.ZIP_DEFLATED) as z:
  for n,b in sorted(files.items()):
   e=zipfile.ZipInfo(safe(n),(1980,1,1,0,0,0));e.compress_type=zipfile.ZIP_DEFLATED;z.writestr(e,b)
 return sha(path.read_bytes())
def main(src,out):
 inv=json.loads((src/"review-inventory.json").read_bytes())
 assert inv["deploy"] is False and inv["releaseAdmission"] is False
 for e in inv["files"]:
  b=(src/safe(e["path"])).read_bytes();assert len(b)==e["bytes"] and sha(b)==e["sha256"]
 m=json.loads((src/"qualified-private-host-manifest.json").read_bytes())
 assert m["source"]==SOURCE and m["hostSHA256"]==HOST and m["runtimeSHA256"]==RUNTIME
 assert m["deploy"] is False and m["releaseAdmission"] is False
 h=load(src/"qualified-private-host.zip",HOST,217)
 r=load(src/"qualified-runtime.zip",RUNTIME,77)
 assert inventory(h)==m["hostFiles"]
 for files,pins in ((h,HOST_PINS),(r,RUNTIME_PINS)):
  assert {p:b.count(OLD) for p,b in files.items() if OLD in b}==pins
 orig=dict(h);oldr=dict(r)
 spec=json.loads(h[GUEST]);assert spec["releaseAdmission"] is False
 guest={e["path"]:h[PREFIX+e["path"]] for e in spec["entries"]}
 assert len(guest)==173
 for e in spec["entries"]:
  b=guest[e["path"]];assert len(b)==e["bytes"] and sha(b)==e["sha256"],e["path"]
 nextguest=dict(guest)
 for p in HOST_PINS:
  if p.startswith(PREFIX) and p not in (PREFIX+"install-worker.js",PREFIX+"install/download.mjs"):
   k=p.removeprefix(PREFIX);nextguest[k]=guest[k].replace(OLD,NEW)
 worker=guest["install-worker.js"].splitlines()[0]
 assert worker.startswith(b"const COHORT=") and worker.endswith(b";")
 oldcohort=json.loads(worker[len(b"const COHORT="):-1]);assert len(oldcohort["entries"])==118
 js=r'''
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {buildMobileCohort} from "./technical/mobile-offline/build-mobile-cohort.mjs";
import {mobileManager} from "./technical/mobile-offline/mobile-installation-adapter.mjs";
const x=JSON.parse(readFileSync(0,"utf8")),digest=b=>createHash("sha256").update(b).digest("hex");
const decode=o=>new Map(Object.entries(o).map(([p,b])=>[p,Buffer.from(b,"base64")]));
const old=decode(x.old),next=decode(x.next),paths=x.cohort.entries.map(e=>e.path);
const build=files=>{const entries=[...files].map(([path,b])=>({path,bytes:b.length,sha256:digest(b)}));const inventory=Buffer.from(JSON.stringify({releaseAdmission:false,entries})),inventorySha256=digest(inventory);return buildMobileCohort({inventory,inventorySha256,review:{inventorySha256,releaseAdmission:false,paths},readBytes:p=>files.get(p)});};
const gen=(origin,cohort)=>{const m=mobileManager({origin,cohort}),w=m.get("install-worker.js").toString();assert.equal(w.split('credentials:"omit"').length,3);m.set("install-worker.js",Buffer.from(w.replaceAll('credentials:"omit"','credentials:"same-origin"')));return m;};
const a=build(old);assert.equal(a.id,x.cohort.id);assert.deepEqual(a.entries,x.cohort.entries);
for(const [p,b] of gen(x.oldOrigin,a))assert.deepEqual(b,old.get(p),p);
const b=build(next);assert.notEqual(a.id,b.id);assert.deepEqual(a.entries.map(e=>e.path),b.entries.map(e=>e.path));
assert(!paths.includes("app/account.html")&&!paths.some(p=>p.startsWith("technical/")));
console.log(JSON.stringify({id:b.id,entries:b.entries,files:Object.fromEntries([...gen(x.origin,b)].map(([p,v])=>[p,v.toString("base64")]))}));
'''
 encode=lambda f:{p:base64.b64encode(b).decode() for p,b in f.items()}
 data={"old":encode(guest),"next":encode(nextguest),"cohort":oldcohort,"oldOrigin":OLD.decode(),"origin":NEW.decode()}
 result=subprocess.run(["node","--input-type=module","-e",js],input=json.dumps(data),text=True,capture_output=True)
 assert result.returncode==0,result.stderr[-3500:]
 rebuilt=json.loads(result.stdout)
 for p,b in rebuilt["files"].items():nextguest[p]=base64.b64decode(b,validate=True)
 for e in rebuilt["entries"]:
  b=nextguest[e["path"]];assert len(b)==e["bytes"] and sha(b)==e["sha256"]
 for p,b in nextguest.items():h[PREFIX+p]=b
 spec["entries"]=inventory(nextguest);spec["stats"]={"files":len(nextguest),"bytes":sum(len(b) for b in nextguest.values())}
 h[GUEST]=dump(spec)
 for p in RUNTIME_PINS:r[p]=r[p].replace(OLD,NEW)
 h["worker/customer-host-proxy.mjs"]=h["worker/customer-host-proxy.mjs"].replace(OLD,NEW)
 # Cloudflare wrapper is superseded by a separate Netlify edge entry.
 del h["worker/restricted-host-review.mjs"]
 assert not any(OLD in b for b in h.values()) and not any(OLD in b for b in r.values())
 assert {p for p in r if r[p]!=oldr[p]}==set(RUNTIME_PINS)
 changed={p for p in h if h[p]!=orig[p]}
 assert changed<=set(HOST_PINS)|{GUEST,PREFIX+"install/download-info.json"},changed
 # Keep all 24 advanced shell additions and the connected entry byte-identical.
 assert all(h[p]==orig[p] for p in m["added"]+[m["changed"][0]])
 assets={p.removeprefix("assets/"):b for p,b in h.items() if p.startswith("assets/")}
 assert len(assets)==215
 edge={"customer-host-proxy.mjs":h["worker/customer-host-proxy.mjs"],
 "netlify-restricted-host-adapter.mjs":Path("technical/provider-sandbox/netlify-restricted-host-adapter.mjs").read_bytes(),
 "restricted.mjs":b'''import {createCustomerHostProxy} from "./customer-host-proxy.mjs";
import {createNetlifyRestrictedHandler} from "./netlify-restricted-host-adapter.mjs";
export default createNetlifyRestrictedHandler({proxy:createCustomerHostProxy(),getEnv:k=>Netlify.env.get(k)});
export const config={path:"/*",onError:"fail"};
'''}
 # Helpers live outside the edge entry directory so Netlify discovers only
 # the routed function. The review/SQL/runtime never enter the publish tree.
 edge["restricted.mjs"]=edge["restricted.mjs"].replace(b'"./customer-host-proxy.mjs"',b'"../private/customer-host-proxy.mjs"').replace(b'"./netlify-restricted-host-adapter.mjs"',b'"../private/netlify-restricted-host-adapter.mjs"')
 project={**{"assets/"+p:b for p,b in assets.items()},
 "edge/restricted.mjs":edge["restricted.mjs"],
 "private/customer-host-proxy.mjs":edge["customer-host-proxy.mjs"],
 "private/netlify-restricted-host-adapter.mjs":edge["netlify-restricted-host-adapter.mjs"],
 "netlify.toml":b'[build]\n  publish = "assets"\n  edge_functions = "edge"\n[build.processing]\n  skip_processing = true\n[build.processing.html]\n  pretty_urls = false\n'}
 out.mkdir(exist_ok=False)
 write(out/"project",project);write(out/"runtime",r)
 proof={"source":SOURCE,"sourceHostSHA256":HOST,"sourceRuntimeSHA256":RUNTIME,
 "origin":NEW.decode(),"cohort":rebuilt["id"],"cohortEntries":118,
 "hostChanges":sorted(changed),"runtimeChanges":sorted(RUNTIME_PINS),
 "projectFiles":inventory(project),"runtimeFiles":inventory(r),
 "deploy":False,"releaseAdmission":False,"providerQualified":False}
 proof["projectArchiveSHA256"]=zipout(out/"PRIVATE-ONLY-netlify-project.zip",project)
 proof["runtimeArchiveSHA256"]=zipout(out/"PRIVATE-ONLY-netlify-runtime.zip",r)
 (out/"manifest.json").write_bytes(dump(proof))
 print("BFIT_NETLIFY_RESTRICTED_DERIVATIVE_PASS",json.dumps({k:proof[k] for k in ("origin","cohort","projectArchiveSHA256","runtimeArchiveSHA256","deploy")}))
if __name__=="__main__":main(*map(Path,sys.argv[1:]))
