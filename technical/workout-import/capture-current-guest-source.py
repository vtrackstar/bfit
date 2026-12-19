"""Capture selected exact current public guest assets for read-only reconciliation.

This does not deploy, mutate the Worker, read user records, or include account/cloud assets.
"""
import concurrent.futures
import importlib.util
import json
import os
import pathlib
import re
import zipfile

HERE = pathlib.Path(__file__).resolve().parent
_spec = importlib.util.spec_from_file_location("guest_fetch", HERE / "fetch-current-guest-source.py")
_fetch = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_fetch)
get, sha256 = _fetch.get, _fetch.sha256

SEAL = "ed4ecff54ca67b7679ca717d2855db451b96cb601e636861647ea76d949a3c42"
COHORT = "ac4daf2fc2ff70ed8d0462bd5b4e6ff026167cd1aea3a97bb4bd8b2a6bba5614"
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

def run():
    raw = get(INVENTORY)
    observed_seal = sha256(raw)
    seal_matches = observed_seal == SEAL
    reconcile_only = os.environ.get("BFIT_SOURCE_RECONCILIATION") == "1"
    assert seal_matches or reconcile_only, "Current guest package seal changed; stop and reconcile before porting"

    inventory = json.loads(raw)
    entries = inventory.get("entries") if isinstance(inventory, dict) else None
    assert isinstance(entries, list) and 1 <= len(entries) <= 1000
    assert len({entry.get("path") for entry in entries if isinstance(entry, dict)}) == len(entries)
    by_path = {entry["path"]: entry for entry in entries}
    assert set(SELECTED) <= set(by_path)
    for entry in entries:
        assert isinstance(entry, dict) and safe_path(entry.get("path"))
        assert type(entry.get("bytes")) is int and 0 <= entry["bytes"] <= 8_000_000
        assert isinstance(entry.get("sha256"), str) and re.fullmatch(r"[0-9a-f]{64}", entry["sha256"])

    output = pathlib.Path("current-guest-source-capture")
    output.mkdir(exist_ok=False)
    (output / INVENTORY).parent.mkdir(parents=True, exist_ok=True)
    (output / INVENTORY).write_bytes(raw)

    def capture(entry):
        path = entry["path"]
        body = get(path)
        assert len(body) == entry["bytes"] and sha256(body) == entry["sha256"], path
        target = output / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(body)
        return {"path": path, "bytes": len(body), "sha256": sha256(body)}

    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        captured = list(pool.map(capture, entries))

    worker = (output / "install-worker.js").read_text(encoding="utf-8")
    first = worker.splitlines()[0]
    assert first.startswith("const COHORT=") and first.endswith(";")
    cohort = json.loads(first[len("const COHORT="):-1])
    cohort_entries = cohort.get("entries") if isinstance(cohort, dict) else None
    assert isinstance(cohort_entries, list) and 1 <= len(cohort_entries) <= 500
    cohort_paths = []
    for entry in cohort_entries:
        assert isinstance(entry, dict) and safe_path(entry.get("path"))
        assert type(entry.get("bytes")) is int and 0 <= entry["bytes"] <= 8_000_000
        assert isinstance(entry.get("sha256"), str) and re.fullmatch(r"[0-9a-f]{64}", entry["sha256"])
        manifest_entry = by_path.get(entry["path"])
        assert manifest_entry is not None
        assert entry["bytes"] == manifest_entry["bytes"] and entry["sha256"] == manifest_entry["sha256"]
        cohort_paths.append(entry["path"])
    assert len(set(cohort_paths)) == len(cohort_paths)
    assert "app/account.html" not in cohort_paths
    download_info = json.loads((output / "install/download-info.json").read_text(encoding="utf-8"))
    assert download_info["files"] == len(cohort_entries)

    reconciliation = {
        "expectedInventorySha256": SEAL,
        "observedInventorySha256": observed_seal,
        "inventorySealMatches": seal_matches,
        "expectedCohortId": COHORT,
        "observedCohortId": cohort.get("id"),
        "cohortIdMatches": cohort.get("id") == COHORT,
        "inventoryEntryCount": len(entries),
        "cohortEntryCount": len(cohort_entries),
        "accountAssetExcluded": "app/account.html" not in cohort_paths,
        "capturedEntries": captured,
    }
    (output / "source-reconciliation.json").write_text(
        json.dumps(reconciliation, indent=2) + "\\n", encoding="utf-8"
    )

    archive = pathlib.Path("bfit-current-guest-source.zip")
    with zipfile.ZipFile(archive, "x", compression=zipfile.ZIP_DEFLATED) as z:
        for path in [INVENTORY, *(entry["path"] for entry in entries), "source-reconciliation.json"]:
            z.write(output / path, arcname=path)

    github_output = os.environ.get("GITHUB_OUTPUT")
    if github_output:
        with open(github_output, "a", encoding="utf-8") as handle:
            handle.write(f"seal_matches_expected={'true' if seal_matches else 'false'}\\n")

    if not seal_matches:
        assert reconcile_only, "Seal mismatch cannot continue into package admission"
        print("BFIT_CURRENT_GUEST_SOURCE_RECONCILIATION_REQUIRED", json.dumps(reconciliation))
        print("Read-only source archive created:", archive, archive.stat().st_size)
        return

    assert cohort.get("id") == COHORT and len(cohort_entries) == 121
    print("BFIT_CURRENT_GUEST_SOURCE_CAPTURE_PASS", SEAL, COHORT, len(entries), json.dumps(captured))
    print("Read-only selected source archive created:", archive, archive.stat().st_size)

if __name__ == "__main__":
    run()
