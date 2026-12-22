"""Build a private, single-module backup fix from the exact deployed package.
No provider credentials, deployment, account activation or restore admission.
"""
import hashlib
import json
import pathlib
import shutil
import sys

PARENT = "74b33d2cd38e3f9ee36b6285a5384969090dcb1a90053131a7ea3b51b0553e0b"
PARENT_COHORT = "894188e6168aa9ba03ae8a85eee416fb2882f332099941991569c664c2bfa77f"
RECOVERY_PARENT = "d46e688eb090688490269a2986357a492367fc2348a9c29b025442a58e43719d"
RECOVERY_COHORT = "1254b55876eba22657312cc431b6a49c80b003ddab0ed45c443e738b73a418b2"
MODULE = "shared/personal-migration/browser-legacy-export.mjs"
OLD_MODULE = "2d198b68cfcd1e510feae170fa168443501d8d221ee7e7e90686a123cfcbb619"
NEW_BLOB = "0874f32bc00177ed79e3f972dfb85471e13f72f4"
MANIFEST = "app/package-inventory.json"
WORKER = "install-worker.js"
INFO = "install/download-info.json"
ALLOWED = {MODULE, MANIFEST, WORKER, INFO}

def sha(raw):
    return hashlib.sha256(raw).hexdigest()

def compact(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode()

def require(condition, message):
    if not condition:
        raise ValueError(message)

def read_package(root, expected=None, count=231, offline_count=176):
    raw = (root / MANIFEST).read_bytes()
    if expected:
        require(sha(raw) == expected, "Unexpected parent inventory seal")
    manifest = json.loads(raw)
    require(manifest["releaseAdmission"] is False and manifest["localBetaAdmission"] is True, "Wrong guest admission")
    rows = manifest["entries"]
    paths = {row["path"] for row in rows}
    require(len(rows) == len(paths) == count and MANIFEST not in paths, "Inventory shape changed")
    actual = {p.relative_to(root).as_posix() for p in root.rglob("*") if p.is_file()}
    require(actual == paths | {MANIFEST}, "Package contains missing or extra files")
    for row in rows:
        body = (root / row["path"]).read_bytes()
        require(len(body) == row["bytes"] and sha(body) == row["sha256"], "Asset mismatch: " + row["path"])
    require(manifest["stats"] == {"files": count, "bytes":sum(row["bytes"] for row in rows)}, "Inventory totals differ")
    worker = (root / WORKER).read_bytes()
    first, remainder = worker.split(b"\n", 1)
    require(first.startswith(b"const COHORT=") and first.endswith(b";"), "Invalid worker cohort")
    cohort = json.loads(first[len(b"const COHORT="):-1])
    require(len(cohort["entries"]) == len({x["path"] for x in cohort["entries"]}) == offline_count, "Wrong offline inventory")
    require(sha(compact(cohort["entries"])) == cohort["id"], "Wrong cohort seal")
    by_path = {r["path"]:r for r in rows}
    require(all(by_path.get(row["path"]) == row for row in cohort["entries"]), "Offline asset mismatch")
    info = json.loads((root / INFO).read_bytes())
    require(info == {"files":offline_count,"bytes":sum(row["bytes"] for row in cohort["entries"]),"releaseAdmission":False}, "Offline metadata mismatch")
    return manifest, cohort, remainder

def build(source, replacement, output, recovery=False):
    parent, parent_cohort, count, offline_count = (RECOVERY_PARENT, RECOVERY_COHORT, 229, 174) if recovery else (PARENT, PARENT_COHORT, 231, 176)
    manifest, cohort, remainder = read_package(source, parent, count, offline_count)
    require(cohort["id"] == parent_cohort, "Wrong offline parent")
    require(sha((source / MODULE).read_bytes()) == OLD_MODULE, "Wrong original exporter")
    data = replacement.read_bytes()
    git_blob = hashlib.sha1(b"blob "+str(len(data)).encode()+b"\0"+data).hexdigest()
    require(git_blob == NEW_BLOB, "Unreviewed exporter revision")
    require(not output.exists(), "Output already exists")
    shutil.copytree(source, output)
    (output / MODULE).write_bytes(data)
    def update(row):
        body = (output / row["path"]).read_bytes()
        row.update(bytes=len(body), sha256=sha(body))
    matches = [row for row in cohort["entries"] if row["path"] == MODULE]
    require(len(matches)==1, "Missing offline exporter")
    update(matches[0])
    cohort["id"] = sha(compact(cohort["entries"]))
    (output / WORKER).write_bytes(b"const COHORT="+compact(cohort)+b";\n"+remainder)
    (output / INFO).write_bytes(compact({"files":offline_count,"bytes":sum(row["bytes"] for row in cohort["entries"]),"releaseAdmission":False}))
    for row in manifest["entries"]:
        if row["path"] in ALLOWED:
            update(row)
    manifest["stats"]["bytes"] = sum(row["bytes"] for row in manifest["entries"])
    (output / MANIFEST).write_text(json.dumps(manifest, ensure_ascii=False, indent=2)+"\n",encoding="utf-8")
    read_package(output, count=count, offline_count=offline_count)
    changed = {p.relative_to(source).as_posix() for p in source.rglob("*") if p.is_file() and p.read_bytes() != (output/p.relative_to(source)).read_bytes()}
    require(changed == ALLOWED, "Unexpected changed paths: "+str(changed))
    receipt = {"mode":"recovery" if recovery else "normal","parentSeal":parent,"candidateSeal":sha((output/MANIFEST).read_bytes()),"cohort":cohort["id"],"files":count,"offlineFiles":offline_count,"offlineBytes":sum(row["bytes"] for row in cohort["entries"]),"changed":sorted(changed),"releaseAdmission":False,"deploy":False}
    print("BFIT_BACKUP_FIX_REVIEW "+json.dumps(receipt))
    return receipt

if __name__ == "__main__":
    require(len(sys.argv)==4 or (len(sys.argv)==5 and sys.argv[4]=="--recovery"),"Usage: build_backup_fix.py source-dir replacement-module output-dir [--recovery]")
    build(*(pathlib.Path(arg) for arg in sys.argv[1:4]), recovery=len(sys.argv)==5)
