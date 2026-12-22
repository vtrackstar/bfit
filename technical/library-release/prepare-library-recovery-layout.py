"""Build the exact previous guest package as a recovery review, never deploy."""
import hashlib,json,pathlib,shutil,os
root=pathlib.Path("local-beta-host")
out=pathlib.Path("library-recovery-host")
assert not out.exists()
parent=pathlib.Path(os.environ["RUNNER_TEMP"])/"bfit-library-verified-parent"
sha=lambda b:hashlib.sha256(b).hexdigest()
raw=(parent/"app/package-inventory.json").read_bytes()
seal="0e0f2291fdeb234b6e46ddb487737f01b29189709bd39d276667e4d19a3d12e6"
assert sha(raw)==seal
entries=json.loads(raw)["entries"]
rows={e["path"]:e for e in entries}
assert len(entries)==len(rows)==236
for p,e in rows.items():
    path=pathlib.PurePosixPath(p)
    assert not path.is_absolute() and ".." not in path.parts and "\\" not in p
    b=(parent/p).read_bytes()
    assert len(b)==e["bytes"] and sha(b)==e["sha256"]
first=(parent/"install-worker.js").read_text().splitlines()[0]
assert first.startswith("const COHORT=") and first.endswith(";")
cohort=json.loads(first[len("const COHORT="):-1])
assert cohort["id"]=="7112ccb68a7245b6491886d58ba3c9ccfbcc5e3621d7a831a5441094181b655b"
assert len(cohort["entries"])==len({e["path"] for e in cohort["entries"]})==181
assert sum(e["bytes"] for e in cohort["entries"])==4494114
assert all(rows[e["path"]]==e for e in cohort["entries"])
config=json.loads((root/"wrangler.jsonc").read_text())
assert config["name"]=="bfit-app"
normal=json.loads((root/"production-layout-review.json").read_text())
assert normal["parentSeal"]==seal and normal["releaseAdmission"] is False and normal["deploy"] is False
shutil.copytree(root,out)
assets=out/"assets/bfit/app"
shutil.rmtree(assets)
for p in [*rows,"app/package-inventory.json"]:
    dest=assets/p
    dest.parent.mkdir(parents=True,exist_ok=True)
    shutil.copyfile(parent/p,dest)
receipt={"kind":"library-recovery-layout-review-only","candidateSeal":seal,"fromSeal":normal["candidateSeal"],"files":236,"offlineAssets":181,"offlineBytes":4494114,"targetWorker":"bfit-app","releaseAdmission":False,"deploy":False,"recoveryRequiresSeparateApproval":True,"automaticLegacyRollback":False}
(out/"recovery-layout-review.json").write_text(json.dumps(receipt,indent=2)+"\n")
print("BFIT_LIBRARY_RECOVERY_LAYOUT_REVIEW "+json.dumps(receipt))
