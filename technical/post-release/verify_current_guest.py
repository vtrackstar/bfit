"""Read-only current combined guest source verification; never build or deploy.

The immutable reviewed release pin comes from the successful production receipt.
Historical pre-release builders intentionally retain their original source pins.
"""
import concurrent.futures
import hashlib
import importlib.util
import json
import pathlib
import re
import urllib.error
import urllib.request
import zipfile

HERE = pathlib.Path(__file__).resolve().parent
PIN = json.loads((HERE / "verified-release.json").read_text())
INVENTORY = "app/package-inventory.json"
REQUIRED = {
    "app/index.html", "app/shell.mjs", "app/programs.html", "app/import.html",
    "app/personal-progress-read-model.mjs", "app/training-dashboard.mjs",
    "nutrition/full-session-preview.html", "nutrition/diary-preview.html",
    "exercise-library/catalog.json", "exercise-library/index.html",
    "app/combined-local-archive.html", "runtime/guest-record-authority.mjs",
    "install-worker.js", "install/download-info.json",
}
ORIGIN = "https://bfit-app.trainwithbfit.workers.dev"

def digest(raw):
    return hashlib.sha256(raw).hexdigest()

def require(condition, message):
    if not condition:
        raise ValueError(message)

def index(rows, count):
    require(isinstance(rows, list) and len(rows) == count, "Wrong entry count")
    result = {}
    for row in rows:
        path = row["path"]
        require(isinstance(path, str) and len(path) <= 250 and
                all(re.fullmatch(r"[A-Za-z0-9_.-]+", part) and part not in (".", "..")
                    for part in path.split("/")), "Unsafe path")
        require(path != INVENTORY and path not in result, "Duplicate or self-listed inventory path")
        require(type(row["bytes"]) is int and 0 <= row["bytes"] <= 8_000_000,
                "Invalid asset size")
        require(isinstance(row["sha256"], str) and re.fullmatch(r"[0-9a-f]{64}", row["sha256"]),
                "Invalid asset digest")
        result[path] = row
    return result

def verify(get, pin=PIN):
    raw = get(INVENTORY)
    require(digest(raw) == pin["seal"], "Unreviewed live seal; stop and reconcile")
    manifest = json.loads(raw)
    rows = index(manifest["entries"], pin["files"])
    require(REQUIRED <= rows.keys(), "Missing combined application seam")
    require(manifest["releaseAdmission"] is False, "Unexpected admission flag")
    require(manifest["localBetaAdmission"] is True, "Guest beta scope changed")
    require(manifest["stats"]["files"] == len(rows) and
            manifest["stats"]["bytes"] == sum(e["bytes"] for e in rows.values()),
            "Inventory statistics differ")
    def capture(entry):
        path = entry["path"]
        body = get(path)
        require(len(body) == entry["bytes"] and digest(body) == entry["sha256"],
                "Asset mismatch: " + path)
        return path, body
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        files = dict(pool.map(capture, rows.values()))
    first = files["install-worker.js"].decode().splitlines()[0]
    require(first.startswith("const COHORT=") and first.endswith(";"), "Missing cohort")
    cohort = json.loads(first[len("const COHORT="):-1])
    offline = index(cohort["entries"], pin["offlineFiles"])
    require(cohort["id"] == pin["cohort"] and
            digest(json.dumps(cohort["entries"], separators=(",", ":"), ensure_ascii=False).encode()) == cohort["id"],
            "Offline cohort differs")
    for path, row in offline.items():
        require(path in rows and rows[path]["sha256"] == row["sha256"] and
                rows[path]["bytes"] == row["bytes"], "Cohort inventory mismatch: " + path)
        require(not path.startswith(("account/", "auth/", "provider/", "app/account")),
                "Connected surface must not enter offline cohort")
    info = json.loads(files["install/download-info.json"])
    require(info["files"] == len(offline) and info["bytes"] == pin["offlineBytes"] and
            sum(e["bytes"] for e in offline.values()) == pin["offlineBytes"] and
            info["releaseAdmission"] is False, "Download metadata differs")
    require(get(INVENTORY) == raw, "Live inventory changed during readback")
    return {INVENTORY: raw, **files}

def verify_boundaries():
    # Read only: no credentials, no user-record endpoints or mutations.
    for path, allowed in [
        ("/bfit/api/guest-release-check", {503}), ("/bfit/api/auth", {503}),
        ("/bfit/api/sync", {503}), ("/bfit/api/entitlements", {503}),
        ("/bfit/%2561pi/guest-release-check", {404, 503}),
        ("/bfit/app/this-path-must-not-exist.txt", {404}),
    ]:
        req = urllib.request.Request(ORIGIN + path, headers={"Cache-Control": "no-cache"})
        try:
            with urllib.request.urlopen(req, timeout=20) as response:
                status = response.status
        except urllib.error.HTTPError as exc:
            status = exc.code
        require(status in allowed, "Guest route boundary changed: " + path)

def main():
    fetch_path = HERE.parent / "workout-import" / "fetch-current-guest-source.py"
    spec = importlib.util.spec_from_file_location("guest_fetch", fetch_path)
    fetch = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(fetch)
    files = verify(fetch.get)
    verify_boundaries()
    require(fetch.get(INVENTORY) == files[INVENTORY], "Live source changed after boundary checks")
    with zipfile.ZipFile("bfit-current-combined-guest-source.zip", "x", compression=zipfile.ZIP_DEFLATED) as archive:
        for path, body in sorted(files.items()):
            archive.writestr(path, body)
    report = {**PIN, "verified": True, "guestBoundariesVerified": True,
              "providerVersionIsHistoricalReceipt": True, "releaseAdmission": False,
              "deploy": False, "physicalDeviceAcceptance": False}
    pathlib.Path("bfit-current-combined-guest-readback.json").write_text(json.dumps(report, indent=2) + "\n")
    print("BFIT_CURRENT_COMBINED_GUEST_READBACK_PASS", json.dumps(report))

if __name__ == "__main__":
    main()
