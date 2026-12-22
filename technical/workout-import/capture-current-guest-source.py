"""Capture selected exact current public guest assets for read-only reconciliation.

This does not deploy, mutate the Worker, read user records, or include account/cloud assets.
"""
import argparse
import concurrent.futures
import importlib.util
import json
import pathlib
import re
import zipfile

HERE = pathlib.Path(__file__).resolve().parent
_spec = importlib.util.spec_from_file_location("guest_fetch", HERE / "fetch-current-guest-source.py")
_fetch = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_fetch)
get, sha256 = _fetch.get, _fetch.sha256

SEAL = "5ad8223014d82b2edd14245066154d1c8e808b4c8ed9cf727ccf7d0dba16c2e1"
COHORT = "df533d84abea509a6a0e6903193144772f16c67cc4e384daf86801b916303380"
INVENTORY = "app/package-inventory.json"
SELECTED = (
    "app/index.html",
    "app/shell.mjs",
    "app/training-dashboard.mjs",
    "shared/focused-workout.mjs",
    "shared/focused-workout-entry.mjs",
    "shared/focused-workout.css",
    "app/combined-local-archive.html",
    "runtime/common-transaction.fixture.mjs",
    "runtime/native-snapshot-workout-runtime.mjs",
    "runtime/routine-transaction-runtime.mjs",
    "guides/build-your-glutes/transactional-routine.mjs",
    "guides/build-your-mobility/transactional-routine.mjs",
    "guides/weekend-warrior/transactional-routine.mjs",
    "guides/conditioning/transactional-preview.mjs",
    "guides/conditioning/workflow.mjs",
    "guides/conditioning/recording.mjs",
    "milestones/first-5k/workout.js",
    "milestones/first-pull-up/native-transaction-controller.js",
    "milestones/first-push-up/native-transaction-controller.js",
    "install-worker.js",
    "install/download-info.json",
)

def safe_path(path):
    return (
        isinstance(path, str)
        and len(path) <= 250
        and all(re.fullmatch(r"[A-Za-z0-9_.-]+", part) and part not in (".", "..") for part in path.split("/"))
    )

def run(historical_archive=None):
    # Historical reconstruction reads only the retained exact source, never a newer live deployment.
    if historical_archive is not None:
        with zipfile.ZipFile(historical_archive) as archive:
            names = archive.namelist()
            assert len(names) == len(set(names)) == 229
            assert all(safe_path(name) for name in names)
            assert all(info.file_size <= 8_000_000 for info in archive.infolist())
            raw = archive.read(INVENTORY)
            assert sha256(raw) == SEAL, 'Historical source seal mismatch'
            assert set(names) == {INVENTORY, *(entry['path'] for entry in json.loads(raw)['entries'])}
            historical = {name: archive.read(name) for name in names}
        read = historical.__getitem__
    else:
        read = get
    raw = read(INVENTORY)
    observed_seal = sha256(raw)
    print("Observed live guest inventory seal:", observed_seal, flush=True)
    assert observed_seal == SEAL, "Current guest package seal changed; stop and reconcile before porting"
    entries = json.loads(raw)["entries"]
    print("Observed live guest inventory entry count:", len(entries), flush=True)
    print("Observed live guest inventory paths:", json.dumps([entry.get("path") for entry in entries]), flush=True)
    assert len(entries) == 228 and len({entry["path"] for entry in entries}) == 228
    by_path = {entry["path"]: entry for entry in entries}
    assert set(SELECTED) <= set(by_path)
    for entry in entries:
        assert safe_path(entry["path"])
        assert type(entry["bytes"]) is int and 0 <= entry["bytes"] <= 8_000_000
        assert re.fullmatch(r"[0-9a-f]{64}", entry["sha256"])

    output = pathlib.Path("current-guest-source-capture")
    output.mkdir(exist_ok=False)
    (output / INVENTORY).parent.mkdir(parents=True, exist_ok=True)
    (output / INVENTORY).write_bytes(raw)

    def capture(entry):
        path = entry["path"]
        body = read(path)
        assert len(body) == entry["bytes"] and sha256(body) == entry["sha256"], path
        target = output / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(body)
        return {"path": path, "bytes": len(body), "sha256": sha256(body)}

    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        captured = list(pool.map(capture, entries))

    for source_path in ("app/shell.mjs", "app/index.html", "app/training-dashboard.mjs"):
        lines = (output / source_path).read_text(encoding="utf-8").splitlines()
        print("LIVE UI SOURCE MARKERS:", source_path, flush=True)
        markers = ("const tabs=", "const initialTab=", "<nav", "data-tab=", "tab===", "selected===", "Progress", "Today")
        for number, line in enumerate(lines, 1):
            if any(marker in line for marker in markers):
                print(f"{number}: {line[:600]}", flush=True)
        windows = {"app/index.html": ((73, 73),), "app/shell.mjs": ((95, 145),), "app/training-dashboard.mjs": ((72, 100),)}
        for start, end in windows.get(source_path, ()):
            print(f"VERIFIED SOURCE WINDOW {source_path}:{start}-{end}", flush=True)
            for number in range(start, min(end, len(lines)) + 1):
                print(f"{number}: {lines[number - 1]}", flush=True)

    worker = (output / "install-worker.js").read_text(encoding="utf-8")
    first = worker.splitlines()[0]
    assert first.startswith("const COHORT=") and first.endswith(";")
    cohort = json.loads(first[len("const COHORT="):-1])
    print("Observed live offline cohort:", cohort["id"], "entries:", len(cohort["entries"]), flush=True)
    cohort_paths = [entry["path"] for entry in cohort["entries"]]
    print("Observed live offline cohort paths:", json.dumps(cohort_paths), flush=True)
    print("Observed download metadata:", json.dumps(json.loads((output / "install/download-info.json").read_text(encoding="utf-8"))), flush=True)
    assert cohort["id"] == COHORT and len(cohort_paths) == 173
    assert len(set(cohort_paths)) == 173
    # These two screens are local-only backup/verification tools. They do not
    # activate accounts, cloud sync, or cross-device restore.
    assert "app/data-transfer.html" in cohort_paths
    assert "app/data-transfer.mjs" in cohort_paths
    assert "app/combined-local-archive.html" in cohort_paths
    assert "app/account.html" not in cohort_paths
    assert not any(
        path.startswith(("account/", "auth/", "provider/"))
        or path.startswith("app/account")
        for path in cohort_paths
    )
    download_info = json.loads((output / "install/download-info.json").read_text(encoding="utf-8"))
    assert download_info["files"] == 173 and download_info["releaseAdmission"] is False

    archive = pathlib.Path("bfit-current-guest-source.zip")
    with zipfile.ZipFile(archive, "x", compression=zipfile.ZIP_DEFLATED) as z:
        for path in [INVENTORY, *(entry["path"] for entry in entries)]:
            z.write(output / path, arcname=path)
    print("BFIT_CURRENT_GUEST_SOURCE_CAPTURE_PASS", SEAL, COHORT, len(entries), json.dumps(captured))
    print("Read-only selected source archive created:", archive, archive.stat().st_size)

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--historical-archive", type=pathlib.Path)
    args = parser.parse_args()
    run(args.historical_archive)
