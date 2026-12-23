"""Stage a local-only Personal successor/reference layout from authenticated retained evidence.
No provider credentials, production target, admission, network, or deployment.
"""
import ast
import hashlib
import json
import pathlib
import subprocess
import sys
import zipfile

assert len(sys.argv) == 3
evidence, out = map(pathlib.Path, sys.argv[1:])
assert evidence.is_dir() and not out.exists()
here = pathlib.Path(__file__).resolve().parent
subprocess.run([sys.executable, "-I", str(here / "verify-personal-retained-review.py"), str(evidence)], check=True)
receipt = json.loads((evidence / "retained-review.json").read_text())
assert receipt["archivesAndEvidenceVerified"] is True
assert receipt["releaseAdmission"] is False and receipt["deploy"] is False
sha = lambda data: hashlib.sha256(data).hexdigest()
source = here.parent / "combined-qualification" / "prepare-personal-import-host.py"
tree = ast.parse(source.read_text())
def literal(name):
    matches = [n.value for n in tree.body if isinstance(n, ast.Assign) and any(isinstance(t, ast.Name) and t.id == name for t in n.targets)]
    assert len(matches) == 1
    return ast.literal_eval(matches[0])
worker = literal("worker_source").encode()
headers = ("/bfit/app/*\n" + "".join("  " + k + ": " + v + "\n" for k, v in literal("headers").items()) + "\n/bfit/app/install-worker.js\n  Service-Worker-Allowed: /bfit/app/\n").encode()
assert sha(worker) == "ee7d9e8f0c7a34f6f3d68019610bd20fb1b156cc9593c7a6c5781332203b332b"
assert sha(headers) == "d715446a1f37507d7216239ac8d8403b5e14bad0c3fb0a068473f3f9af18e744"
routing = ["/bfit/api", "/bfit/api/*", "/bfit/app/nutrition", "/bfit/app/nutrition/*"]
monitoring = {"enabled":True,"head_sampling_rate":0.01,"redact_query_string":True,"logs":{"enabled":True,"head_sampling_rate":0.01,"invocation_logs":True,"persist":True},"traces":{"enabled":False},"issues":{"enabled":False}}
config = {"name":"bfit-personal-local-layout-review","main":"worker.mjs","compatibility_date":"2026-12-08","workers_dev":False,"preview_urls":False,"assets":{"directory":"./assets","binding":"ASSETS","html_handling":"none","not_found_handling":"none","run_worker_first":routing},"observability":monitoring}
assert "account_id" not in config
config_bytes = (json.dumps(config, indent=2) + "\n").encode()
def stage(archive, name, seal, count, offline):
    suffix = name + "/app/package-inventory.json"
    hits = [n for n in archive.namelist() if n == suffix or n.endswith("/" + suffix)]
    assert len(hits) == 1
    prefix = hits[0][:-len("app/package-inventory.json")]
    inventory = archive.read(hits[0])
    assert sha(inventory) == seal
    rows = json.loads(inventory)["entries"]
    assert len(rows) == count
    root = out / name
    app = root / "assets/bfit/app"
    app.mkdir(parents=True)
    for row in rows:
        path = pathlib.PurePosixPath(row["path"])
        assert not path.is_absolute() and all(p not in (".", "..") for p in path.parts)
        data = archive.read(prefix + row["path"])
        assert len(data) == row["bytes"] and sha(data) == row["sha256"]
        target = app.joinpath(*path.parts)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
    (app / "app/package-inventory.json").write_bytes(inventory)
    assert len([p for p in app.rglob("*") if p.is_file()]) == count + 1
    (root / "assets/_headers").write_bytes(headers)
    (root / "worker.mjs").write_bytes(worker)
    (root / "wrangler.jsonc").write_bytes(config_bytes)
    return {"name":name,"seal":seal,"files":count,"offlineFiles":offline,"workerHash":sha(worker),"headersHash":sha(headers),"localConfigHash":sha(config_bytes)}
with zipfile.ZipFile(evidence / "17636037339.zip") as archive:
    normal = stage(archive,"normal",receipt["candidateSeal"],241,186)
    reference = stage(archive,"reference-v22",receipt["referenceSeal"],236,181)
result = {"kind":"personal-successor-local-layout-review","expectedLiveVersion":"eb85fb3b-dfa8-4a19-b56a-7290f9efb20d","normal":normal,"reference":reference,"routing":routing,"observability":monitoring,"localLayoutStaged":True,"productionLayoutVerified":False,"productionRecoveryAdmitted":False,"physicalDeviceAcceptance":False,"releaseAdmission":False,"deploy":False}
(out / "layout-review.json").write_text(json.dumps(result,indent=2)+"\n")
print("BFIT_PERSONAL_LOCAL_LAYOUT_REVIEW",json.dumps(result))
