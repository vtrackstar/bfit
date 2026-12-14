"""Seal existing private runtime dependencies for review, never deploy."""
import hashlib,json,os,re,sys,zipfile,posixpath
from pathlib import Path,PurePosixPath
ROOT=Path.cwd()
QA_ORIGIN="https://bfit-connected-qa.trainwithbfit.workers.dev"
def sha(b):return hashlib.sha256(b).hexdigest()
def name(p):
    v=PurePosixPath(p)
    assert p==v.as_posix() and not v.is_absolute() and all(x not in ("",".","..") for x in v.parts) and "\\" not in p and ":" not in p
    return p
def run(dependencies,out):
    out.mkdir(parents=True,exist_ok=False)
    revision=os.environ["GITHUB_SHA"]
    # A private package must be origin-consistent with its SSO QA host.
    for p in ("technical/provider-sandbox/customer-runtime-composition.mjs",
              "technical/provider-sandbox/customer-edge-http-candidate.mjs",
              "technical/provider-sandbox/customer-auth-routes-candidate.mjs",
              "technical/provider-sandbox/customer-proxy-receiver.mjs",
              "technical/provider-sandbox/customer-hosted-state-store.mjs"):
        body=(ROOT/p).read_bytes()
        assert body.count(QA_ORIGIN.encode())==1 and b"https://bfit-app.trainwithbfit.workers.dev" not in body,p
    spec=json.loads((dependencies/"manifest.json").read_bytes())
    assert spec["commit"]==revision and spec["fixtureOnly"] is True and spec["releaseAdmission"] is False
    files={}
    with zipfile.ZipFile(dependencies/"PRIVATE-ONLY-server-review-dependencies.zip") as z:
        assert len(z.namelist())==len(spec["files"])+1
        for e in spec["files"]:
            p=name(e["path"]);body=z.read(p)
            assert len(body)==e["bytes"] and sha(body)==e["sha256"]
            files["server-review/"+p]=body
    advanced=json.loads((ROOT/"technical/backend/advanced-workout-runtime-manifest.json").read_bytes())
    assert advanced["productionAdmission"] is False
    def add(p):
        p=name(p)
        if p in files:return
        assert p=="technical/provider-sandbox/hosted-history-preflight/provider-auth-http.mjs" or re.fullmatch(r"technical/(provider-sandbox|app-integration|advanced-tracking)/[A-Za-z0-9_.-]+\.mjs",p),p
        body=(ROOT/p).read_bytes()
        if p.startswith("technical/advanced-tracking/"):
            assert hashlib.sha1(b"blob "+str(len(body)).encode()+b"\0"+body).hexdigest()==advanced["files"][p],p
        files[p]=body
        for dep in re.findall(r"""(?:from\s*|import\s*)["'](\.[^"']+)["']""",body.decode()):
            add(posixpath.normpath(posixpath.join(posixpath.dirname(p),dep)))
    entry=(ROOT/"technical/provider-sandbox/customer-restricted-connected-entry.ts").read_bytes()
    for dep in re.findall(r"""(?:from\s*|import\s*)["'](\.[^"']+)["']""",entry.decode()):
        p=name(dep.removeprefix("./"))
        if p.startswith("server-review/"):assert p in files,p
        else:add(p)
    files["index.ts"]=entry
    files["deno.lock"]=(ROOT/"technical/provider-sandbox/customer-deno-service.lock").read_bytes()
    manifest={"commit":revision,"entrypoint":"index.ts","dependencyManifestSHA256":sha((dependencies/"manifest.json").read_bytes()),"files":[{"path":p,"bytes":len(b),"sha256":sha(b)} for p,b in sorted(files.items())],"scope":"disposable restricted trial only","gatewayVerification":"custom private proxy credential; review required","defaultOff":True,"hostConfigurationQualified":False,"deploy":False,"releaseAdmission":False}
    data=(json.dumps(manifest,sort_keys=True,indent=2)+"\n").encode()
    dest=out/"PRIVATE-ONLY-restricted-runtime-source.zip"
    with zipfile.ZipFile(dest,"w",compression=zipfile.ZIP_DEFLATED) as z:
        for p,b in sorted([*files.items(),("manifest.json",data)]):
            e=zipfile.ZipInfo(name(p),(1980,1,1,0,0,0));e.compress_type=zipfile.ZIP_DEFLATED
            z.writestr(e,b)
    with zipfile.ZipFile(dest) as z:
        assert len(z.namelist())==len(files)+1 and set(z.namelist())==set(files)|{"manifest.json"}
        for p,b in files.items():assert z.read(p)==b
    (out/"manifest.json").write_bytes(data)
    print("BFIT_RESTRICTED_RUNTIME_SOURCE_PACKAGE_PASS "+json.dumps({"commit":revision,"files":len(files),"archiveSHA256":sha(dest.read_bytes()),"manifestSHA256":sha(data),"deploy":False,"releaseAdmission":False}))
if __name__=="__main__":run(Path(sys.argv[1]),Path(sys.argv[2]))
