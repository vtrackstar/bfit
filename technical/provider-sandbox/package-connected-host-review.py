"""Private route layout for the exact connected application package.

No provider requests, deployable configuration, public admission or secrets.
Retain original guest bytes separately. A live compatible rollback requires
the hosted runtime/schema qualification and explicit release approval.
"""
import hashlib,json,os,sys,zipfile
from pathlib import Path,PurePosixPath

def sha(raw):return hashlib.sha256(raw).hexdigest()
def safe(path):
    p=PurePosixPath(path)
    assert path==p.as_posix() and not p.is_absolute() and all(v not in ("",".","..") for v in p.parts)
    assert "\\" not in path and ":" not in path
    return path

def package(source,out):
    out.mkdir(parents=True,exist_ok=False)
    manifest_raw=(source/"combined-manifest.json").read_bytes()
    manifest=json.loads(manifest_raw)
    assert manifest["sourceRevision"]==os.environ["GITHUB_SHA"]
    assert all(manifest[k] is False for k in ("releaseAdmission","deploy","publicAccess","cloudSync"))
    assert manifest["guestFiles"]==174 and manifest["scope"]=="isolated authenticated account, reviewed device transfers and advanced journal"
    files={}
    for e in manifest["files"]:
        name=safe(e["path"])
        assert name not in files
        raw=(source/name).read_bytes()
        assert len(raw)==e["bytes"] and sha(raw)==e["sha256"]
        files[name]=raw
    with zipfile.ZipFile(source/"PRIVATE-ONLY-connected-account.zip") as z:
        assert len(z.namelist())==len(files)+1 and set(z.namelist())==set(files)|{"combined-manifest.json"}
        assert z.read("combined-manifest.json")==manifest_raw
        for name,raw in files.items():assert z.read(name)==raw
    guest={n.removeprefix("guest/"):b for n,b in files.items() if n.startswith("guest/")}
    assert len(guest)==174 and sha(guest["app/package-inventory.json"])==manifest["guestSeal"]
    assets={"bfit/app/"+name:raw for name,raw in guest.items()}
    replaced=[]
    for name,raw in sorted(files.items()):
        if name.startswith("guest/"):continue
        assert name.startswith("private-overlay/")
        route=safe(name.removeprefix("private-overlay/"))
        assert route=="bfit/app/app/account.html" or route.startswith("technical/")
        if route in assets:
            assert route=="bfit/app/app/account.html" and sha(assets[route])==manifest["overlayBaseSHA256"]
            replaced.append(route)
        assets[route]=raw
    assert replaced==["bfit/app/app/account.html"]
    assert assets["bfit/app/install-worker.js"]==guest["install-worker.js"]
    assert b"data-connected-training" in assets[replaced[0]]
    # Hosted review overlay only: do not activate the sealed guest form.
    account=assets[replaced[0]]
    auth=Path("technical/provider-sandbox/restricted-account-auth-section.html").read_bytes()
    marker=b'<section data-connected-training aria-labelledby="account-review-title">'
    assert account.count(marker)==1 and b'<form id="auth" hidden inert>' in account
    account=account.replace(marker,auth+b'<section data-connected-training hidden inert aria-labelledby="account-review-title">')
    assets[replaced[0]]=account
    for name in ("restricted-account-auth-entry.mjs","connected-account-client.mjs"):
        path="technical/provider-sandbox/"+name
        assert path not in assets
        assets[path]=Path(path).read_bytes()

    worker=Path("technical/provider-sandbox/customer-host-proxy.mjs").read_bytes()
    assert b'BFIT_CONNECTED_PROXY!=="enabled"' in worker
    # No .jsonc, deployment command or public origin settings are emitted.
    # These are review inputs for Q01, not a runnable worker package.
    review={"sourceRevision":manifest["sourceRevision"],"sourceManifestSHA256":sha(manifest_raw),
      "hostProxySHA256":sha(worker),"guestSeal":manifest["guestSeal"],
      "assetRoutes":[{"path":"/"+n,"bytes":len(b),"sha256":sha(b)} for n,b in sorted(assets.items())],
      "replacedGuestRoutes":replaced,"offlineWorkerUnchanged":True,
      "requiredConfig":{"assetsBinding":"ASSETS","runWorkerFirst":["/bfit/api/*"],"BFIT_CONNECTED_PROXY":"disabled","previewUrls":False,"publicAccess":False},
      "headerReadbackQualified":False,"runtimeQualified":False,"schemaQualified":False,
      "rollbackCompatibleAfterWrites":False,"automaticRollbackAuthorized":False,
      "deploy":False,"releaseAdmission":False}
    def archive(name,entries):
        p=out/name
        with zipfile.ZipFile(p,"w",compression=zipfile.ZIP_DEFLATED) as z:
            for n,b in sorted(entries.items()):
                e=zipfile.ZipInfo(safe(n),(1980,1,1,0,0,0));e.compress_type=zipfile.ZIP_DEFLATED
                z.writestr(e,b)
        with zipfile.ZipFile(p) as z:
            assert len(z.namelist())==len(entries) and set(z.namelist())==set(entries)
            for n,b in entries.items():assert z.read(n)==b
        return sha(p.read_bytes())
    review["privateLayoutSHA256"]=archive("PRIVATE-ONLY-connected-host-layout.zip",{"assets/"+n:b for n,b in assets.items()}|{"worker/customer-host-proxy.mjs":worker})
    review["guestRollbackSourceSHA256"]=archive("guest-rollback-source-only.zip",{"bfit/app/"+n:b for n,b in guest.items()})
    (out/"host-review.json").write_text(json.dumps(review,sort_keys=True,indent=2)+"\n")
    print("BFIT_PRIVATE_CONNECTED_HOST_LAYOUT_PASS "+json.dumps({"sourceRevision":review["sourceRevision"],"assetRoutes":len(assets),"privateLayoutSHA256":review["privateLayoutSHA256"],"guestRollbackSourceSHA256":review["guestRollbackSourceSHA256"],"releaseAdmission":False,"deploy":False}))
if __name__=="__main__":
    package(Path(sys.argv[1]),Path(sys.argv[2]))
