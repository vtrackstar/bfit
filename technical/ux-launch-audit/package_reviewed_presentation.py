"""Produce deterministic, review-only UI files. Not a deployable app or authority."""
import hashlib,json,sys,tempfile,zipfile,re
from pathlib import Path
from build_focused_workout import build,ROOT,SOURCE
from subprocess import check_output
def digest(b):return hashlib.sha256(b).hexdigest()
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
files={}
with tempfile.TemporaryDirectory() as tmp:
    variant=Path(tmp)/"variant";build(variant)
    for name in ("complex-offline-ui.fixture.mjs","unified-workout.fixture.css"):
        original=(SOURCE/name).read_bytes();candidate=(variant/name).read_bytes()
        assert original!=candidate
        files["advanced-presentation/"+name]=(candidate,digest(original))
    for name in ("technical/app-integration/connected-account-preview.html.txt","technical/advanced-dashboard-fixture/index.html"):
        files[name]=((ROOT/name).read_bytes(),None)
# Include the exact private review entry and its static relative module
# closure. No server, credentials, deployment config, live writer or routes.
review_page="technical/ux-launch-audit/private-account-review.fixture.html"
review_entry="technical/ux-launch-audit/private-account-review-entry.fixture.mjs"
files[review_page]=((ROOT/review_page).read_bytes(),None)
visited=set()
def collect(name):
    if name in visited:return
    visited.add(name)
    p=(ROOT/name).resolve()
    rel=p.relative_to(ROOT).as_posix()
    assert re.fullmatch(r"technical/(ux-launch-audit|provider-sandbox|advanced-tracking)/[A-Za-z0-9_./-]+\.mjs",rel),rel
    raw=p.read_bytes();files[rel]=(raw,None)
    for dependency in re.findall(r"""(?:from\s*|import\s*)["'](\.[^"']+)["']""",raw.decode("utf-8")):
        collect((p.parent/dependency).resolve().relative_to(ROOT).as_posix())
collect(review_entry)
revision=check_output(["git","rev-parse","HEAD"],cwd=ROOT,text=True).strip()
manifest={"format":1,"sourceRevision":revision,"pinnedRuntime":"35793e5feb085106e4875ae6acee93d96a650d5e","productionAdmission":False,"deploy":False,"scope":"presentation and private account-review browser entry only; not assembled customer app","files":[{"path":n,"bytes":len(b),"sha256":digest(b),"replacesSHA256":old} for n,(b,old) in sorted(files.items())]}
data=(json.dumps(manifest,sort_keys=True,indent=2)+"\n").encode()
with zipfile.ZipFile(out/"bfit-presentation-review.zip","w",compression=zipfile.ZIP_DEFLATED) as z:
    for name,body in sorted([(n,b) for n,(b,_) in files.items()]+[("manifest.json",data)]):
        zi=zipfile.ZipInfo(name,(1980,1,1,0,0,0));zi.compress_type=zipfile.ZIP_DEFLATED
        z.writestr(zi,body)
with zipfile.ZipFile(out/"bfit-presentation-review.zip") as z:
    assert set(z.namelist())==set(files)|{"manifest.json"}
    for item in manifest["files"]:assert digest(z.read(item["path"]))==item["sha256"]
(out/"manifest.json").write_bytes(data)
print("BFIT_PRESENTATION_HANDOFF "+json.dumps({"revision":revision,"files":len(files),"manifestSHA256":digest(data),"zipSHA256":digest((out/"bfit-presentation-review.zip").read_bytes()),"releaseAdmission":False}),flush=True)

# Assemble the existing sealed local app and review UI for the isolated
# application rehearsal. Keep the original guest tree byte-for-byte, plus
# one explicitly private navigation overlay. No runnable host configuration.
connected="--connected" in sys.argv[2:]
if "--combined" in sys.argv[2:] or connected:
    guest=ROOT/"combined-guest-release2-source"
    original_manifest=(guest/"app/package-inventory.json").read_bytes()
    guest_seal="c5d1194d4646b99fb7f651a41279e7bb481eacd30ca6d59e38d2c0dd4cfb2619"
    assert digest(original_manifest)==guest_seal
    inventory=json.loads(original_manifest)
    assert inventory["releaseAdmission"] is False and len(inventory["entries"])==173
    original={"app/package-inventory.json":original_manifest}
    for item in inventory["entries"]:
        p=item["path"]
        assert p not in original and all(x and x not in (".","..") for x in p.split("/")) and "\\" not in p
        raw=(guest/p).read_bytes()
        assert len(raw)==item["bytes"] and digest(raw)==item["sha256"],p
        original[p]=raw
    assert set(original)=={p.relative_to(guest).as_posix() for p in guest.rglob("*") if p.is_file()}
    # Account and private review routes must remain outside the existing
    # offline cohort. Do not change worker, cache identity or guest authority.
    first=original["install-worker.js"].splitlines()[0].decode()
    assert first.startswith("const COHORT=") and first.endswith(";")
    cohort=json.loads(first[len("const COHORT="):-1])
    assert all(not e["path"].startswith(("app/account.","technical/","account/","private-review")) for e in cohort["entries"])
    account=original["app/account.html"]
    assert b'<form id="auth" hidden inert>' in account and account.count(b"</body>")==1
    overlay=account.replace(b"</body>",b'<aside aria-label="Private review"><p>Fictional account review for isolated testing only. No account activation or cloud saving.</p><a href="/bfit/app/private-review-fixture.html">Open private account review</a></aside></body>')
    # The exact original guest bytes and manifest remain separate from the
    # navigation overlay. The private browser runner alone selects it.
    combined={"guest/"+p:raw for p,raw in original.items()}
    combined["private-overlay/bfit/app/app/account.html"]=overlay
    combined["private-overlay/bfit/app/private-review-fixture.html"]=files[review_page][0]
    for p in sorted(visited):
        combined["private-overlay/"+p]=files[p][0]
    if connected:
        entry="technical/ux-launch-audit/connected-account-entry.mjs"
        visited.clear()
        collect(entry)
        assert visited=={entry,"technical/provider-sandbox/customer-browser-receipt-outbox-candidate.mjs"}
        # Keep the durable runtime byte-identical. Only its browser dependencies
        # enter the isolated overlay. No fixture server, worker or host settings.
        pinned=json.loads((ROOT/"technical/backend/advanced-workout-runtime-manifest.json").read_bytes())
        assert pinned["sourceCommit"]==manifest["pinnedRuntime"] and pinned["productionAdmission"] is False
        for module in ("durable-workspace-client","durable-workspace-replay","workspace-outbox"):
            collect("technical/advanced-tracking/"+module+".fixture.mjs")
        for path in visited:
            if path.startswith("technical/advanced-tracking/"):
                body=files[path][0]
                assert hashlib.sha1(b"blob "+str(len(body)).encode()+b"\0"+body).hexdigest()==pinned["files"][path]
        panel=b'''<section data-connected-training aria-labelledby="account-review-title">
<h2 id="account-review-title">Private training review</h2>
<p>Check current workout and food records from your account. This does not import anything onto this device.</p>
<button type="button" data-action="history">Check account records</button>
<p>For an interrupted save, verify the receipt and clear the pending check only if the account still matches.</p>
<button type="button" data-action="receipt">Verify interrupted save</button>
<h3>Advanced workout journal</h3>
<p>Open a saved training day. An unfinished save stays on this device until you resolve it.</p>
<label>Journal date <input type="date" data-journal-date></label>
<button type="button" data-action="journal">Open account journal</button>
<p role="status"></p><a href="/bfit/app/app/index.html">Return to training</a>
</section><script type="module" src="/technical/ux-launch-audit/connected-account-entry.mjs"></script>'''
        combined={"guest/"+p:raw for p,raw in original.items()}
        combined["private-overlay/bfit/app/app/account.html"]=account.replace(b"</body>",panel+b"</body>")
        for name in visited:
            combined["private-overlay/"+name]=files[name][0]
    contract={"format":1,"scope":"isolated application assembly; fictional review only","sourceRevision":revision,"guestSeal":guest_seal,"releaseAdmission":False,"deploy":False,"publicAccess":False,"cloudSync":False,"guestFiles":len(original),"overlayBaseSHA256":digest(account),"files":[{"path":p,"bytes":len(raw),"sha256":digest(raw)} for p,raw in sorted(combined.items())]}
    if connected:
        contract["scope"]="isolated authenticated account, reviewed device transfers and advanced journal"
    contract_raw=(json.dumps(contract,sort_keys=True,indent=2)+"\n").encode()
    archive=out/("PRIVATE-ONLY-connected-account.zip" if connected else "PRIVATE-ONLY-combined-app-review.zip")
    with zipfile.ZipFile(archive,"w",compression=zipfile.ZIP_DEFLATED) as z:
        for name,body in sorted([*combined.items(),("combined-manifest.json",contract_raw)]):
            zi=zipfile.ZipInfo(name,(1980,1,1,0,0,0));zi.compress_type=zipfile.ZIP_DEFLATED
            z.writestr(zi,body)
    with zipfile.ZipFile(archive) as z:
        assert set(z.namelist())==set(combined)|{"combined-manifest.json"}
        for item in contract["files"]:
            raw=z.read(item["path"]);assert len(raw)==item["bytes"] and digest(raw)==item["sha256"]
            if connected:
                target=(out/item["path"]).resolve()
                assert target.is_relative_to(out.resolve())
                target.parent.mkdir(parents=True,exist_ok=True)
                target.write_bytes(raw)
    if connected:
        (out/"combined-manifest.json").write_bytes(contract_raw)
    marker="BFIT_PRIVATE_CONNECTED_ACCOUNT_PACKAGE_PASS " if connected else "BFIT_PRIVATE_COMBINED_APP_PACKAGE_PASS "
    print(marker+json.dumps({"guestFiles":len(original),"overlayFiles":len(combined)-len(original),"manifestSHA256":digest(contract_raw),"zipSHA256":digest(archive.read_bytes()),"releaseAdmission":False}),flush=True)
