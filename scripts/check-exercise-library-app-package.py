"""Read-only exact guest package exercise-library admission preflight.

Use the existing sealed guest baseline and its transport/hash checks. This
does not change the guest package, its release pin, or the offline cohort.
"""
import concurrent.futures
import importlib.util
import json
import pathlib
import os
import sys
import re

ROOT = pathlib.Path(__file__).resolve().parents[1]
BASELINE = ROOT / "technical/combined-qualification/capture-personal-integration-baseline.py"
spec = importlib.util.spec_from_file_location("guest_baseline", BASELINE)
baseline = importlib.util.module_from_spec(spec)
spec.loader.exec_module(baseline)
out = ROOT / "artifacts/exercise-library-package-preflight"
out.mkdir(parents=True, exist_ok=True)

raw = baseline.get(baseline.INVENTORY)
observed_seal = baseline.sha(raw)
# Exact protected production receipt 51147662492; private review only.
observed_pin = "0e0f2291fdeb234b6e46ddb487737f01b29189709bd39d276667e4d19a3d12e6"
expected_count = 236
baseline_status = "current_live_inventory_verified_read_only_review_required"
if observed_seal != observed_pin:
    (out / "unexpected-inventory.json").write_text(json.dumps({
        "expected_diagnostic_seal": observed_pin, "observed_seal": observed_seal,
        "release_admission": False
    }, indent=2))
    raise AssertionError("Unexpected live inventory; review required: " + observed_seal)
manifest = json.loads(raw)
assert manifest["releaseAdmission"] is False and manifest["localBetaAdmission"] is True
rows = manifest["entries"]
assert manifest["stats"] == {"files": expected_count, "bytes": sum(e["bytes"] for e in rows)}
assert len(rows) == expected_count == len({e["path"] for e in rows})
assert baseline.INVENTORY not in {e["path"] for e in rows}
assert set(baseline.SEAMS) <= {e["path"] for e in rows}
for e in rows:
    assert baseline.safe_path(e["path"]), e["path"]
    assert type(e["bytes"]) is int and 0 <= e["bytes"] <= 8000000
    assert re.fullmatch(r"[0-9a-f]{64}", e["sha256"])
index = {entry["path"]: entry for entry in rows}

def exact(path):
    entry = index[path]
    data = baseline.get(path)
    assert len(data) == entry["bytes"] and baseline.sha(data) == entry["sha256"], path
    return data

# Independently read and hash every listed asset; do not upload package bytes.
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
    verified = dict(zip(index, pool.map(exact, index)))
assert len(verified) == expected_count
assert baseline.get(baseline.INVENTORY) == raw, "Live inventory changed during verification"
worker = verified["install-worker.js"].decode()
first = worker.splitlines()[0]
assert first.startswith("const COHORT=") and first.endswith(";")
cohort = json.loads(first[len("const COHORT="):-1])
assert cohort["id"] == "7112ccb68a7245b6491886d58ba3c9ccfbcc5e3621d7a831a5441094181b655b"
assert len(cohort["entries"]) == 181
assert sum(e["bytes"] for e in cohort["entries"]) == 4494114
assert cohort["id"] == baseline.sha(json.dumps(cohort["entries"], separators=(",", ":"), ensure_ascii=False).encode())
cohort_paths = {entry["path"] for entry in cohort["entries"]}
assert len(cohort_paths) == len(cohort["entries"]) and cohort_paths <= set(index)
assert "app/account.html" not in cohort_paths
download = json.loads(verified["install/download-info.json"])
assert download["files"] == len(cohort_paths)
assert download["bytes"] == sum(e["bytes"] for e in cohort["entries"])
for entry in cohort["entries"]:
    assert entry["sha256"] == index[entry["path"]]["sha256"]
    assert entry["bytes"] == index[entry["path"]]["bytes"]
shell = verified["app/shell.mjs"].decode()
entry = verified["app/index.html"].decode()
library = ["exercise-library/" + name for name in (
    "index.html", "catalog.json", "app.js", "catalog-feed.js",
    "feed-config.js", "glossary.js"
)]
dependency = "shared/guide-navigation.js"
candidate = json.loads((ROOT / "exercise-library/catalog.json").read_text())
embedded = re.search(r'<script type="application/json" id="catalog">([\s\S]*?)</script>',
                     (ROOT / "exercise-library/index.html").read_text())
assert embedded and json.loads(embedded.group(1)) == candidate
assert len(candidate["entries"]) == len({e["id"] for e in candidate["entries"]}) == 264
assert len([e for e in candidate["entries"] if e["readiness"].startswith("WITHHELD")]) == 1

comparisons = []
for path in library + [dependency]:
    b = (ROOT / path).read_bytes()
    present = path in index
    live_hash = baseline.sha(verified[path]) if present else None
    comparisons.append({"path": path, "present_in_sealed_app": present,
        "in_offline_cohort": path in cohort_paths,
        "current_app_sha256": live_hash, "candidate_sha256": baseline.sha(b),
        "candidate_bytes": len(b), "exact_candidate_parity": live_hash == baseline.sha(b)})
links = []
for name, source in (("app/index.html", entry), ("app/shell.mjs", shell)):
    for line in source.splitlines():
        for match in re.finditer(r'(?:exercise-library|Exercise [Ll]ibrary|[Ll]earning resources|[Ll]earn & resources)', line):
            links.append({"path": name, "context": line[max(0,match.start()-150):match.end()+200]})
            if len(links) >= 30:
                break
        if len(links) >= 30:
            break
    if len(links) >= 30:
        break
current_bytes = sum(e["bytes"] for e in cohort["entries"])
projected_bytes = current_bytes + sum(
    e["candidate_bytes"] - (index[e["path"]]["bytes"] if e["in_offline_cohort"] else 0)
    for e in comparisons if e["path"] != dependency or not e["in_offline_cohort"])
report = {
    "baseline_seal": baseline.SEAL, "observed_seal": observed_seal,
    "baseline_status": baseline_status, "all_inventory_asset_hashes_verified": True,
    "offline_cohort": cohort["id"],
    "package_asset_count": len(rows)+1, "offline_asset_count": len(cohort_paths),
    "offline_bytes": current_bytes, "projected_library_cohort_bytes_before_route_changes": projected_bytes,
    "offline_byte_budget": 5000000,
    "candidate_records": 264, "candidate_available": 263, "candidate_withheld": 1,
    "library_files": comparisons, "navigation_context": links,
    "all_library_files_in_cohort": all(e["in_offline_cohort"] for e in comparisons),
    "all_library_files_exact_candidate": all(e["exact_candidate_parity"] for e in comparisons),
    "release_admission": False, "deploy": False,
    "notes": "Read-only inventory and exact-byte verification, not a new approved baseline, offline journey qualification or release admission. Shared dependency must be reviewed rather than overwritten."
}
(out / "report.json").write_text(json.dumps(report, indent=2)+"\n")
print(json.dumps(report, indent=2))
print("BFIT_LIBRARY_PACKAGE_PREFLIGHT_PASS read-only verification only; release review remains required; no deployment")

# Ephemeral CI fixture only. Never add the captured or assembled package to
# repository contents or upload it as an artifact.
if sys.argv[1:] == ["--stage-private-candidate"]:
    assert os.environ.get("CI") == "true" and os.environ.get("RUNNER_TEMP")
    assert observed_seal == observed_pin and baseline_status.endswith("review_required")
    parent = pathlib.Path(os.environ["RUNNER_TEMP"]) / "bfit-library-verified-parent"
    parent.mkdir(exist_ok=False)
    for path, body in {**verified, baseline.INVENTORY: raw}.items():
        dest = parent / path
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(body)
else:
    assert not sys.argv[1:]
