"""Read-only exact guest package exercise-library admission preflight.

Use the existing sealed guest baseline and its transport/hash checks. This
does not change the guest package, its release pin, or the offline cohort.
"""
import importlib.util
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parents[1]
BASELINE = ROOT / "technical/combined-qualification/capture-personal-integration-baseline.py"
spec = importlib.util.spec_from_file_location("guest_baseline", BASELINE)
baseline = importlib.util.module_from_spec(spec)
spec.loader.exec_module(baseline)
out = ROOT / "artifacts/exercise-library-package-preflight"
out.mkdir(parents=True, exist_ok=True)

raw = baseline.get(baseline.INVENTORY)
rows = baseline.inventory(raw)
index = {entry["path"]: entry for entry in rows}

def exact(path):
    entry = index[path]
    data = baseline.get(path)
    assert len(data) == entry["bytes"] and baseline.sha(data) == entry["sha256"], path
    return data

worker = exact("install-worker.js").decode()
first = worker.splitlines()[0]
assert first.startswith("const COHORT=") and first.endswith(";")
cohort = json.loads(first[len("const COHORT="):-1])
assert cohort["id"] == baseline.COHORT
assert len(cohort["entries"]) == 163
cohort_paths = {entry["path"] for entry in cohort["entries"]}
assert len(cohort_paths) == 163 and cohort_paths <= set(index)
for entry in cohort["entries"]:
    assert entry["sha256"] == index[entry["path"]]["sha256"]
    assert entry["bytes"] == index[entry["path"]]["bytes"]
shell = exact("app/shell.mjs").decode()
entry = exact("app/index.html").decode()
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
    live_hash = baseline.sha(exact(path)) if present else None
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
    "baseline_seal": baseline.SEAL, "offline_cohort": cohort["id"],
    "package_asset_count": len(rows)+1, "offline_asset_count": len(cohort_paths),
    "offline_bytes": current_bytes, "projected_library_cohort_bytes_before_route_changes": projected_bytes,
    "offline_byte_budget": 5000000,
    "candidate_records": 264, "candidate_available": 263, "candidate_withheld": 1,
    "library_files": comparisons, "navigation_context": links,
    "all_library_files_in_cohort": all(e["in_offline_cohort"] for e in comparisons),
    "all_library_files_exact_candidate": all(e["exact_candidate_parity"] for e in comparisons),
    "release_admission": False, "deploy": False,
    "notes": "Inventory and exact-byte preflight, not proof of offline user journey or app package admission. Shared dependency must be reviewed rather than overwritten."
}
(out / "report.json").write_text(json.dumps(report, indent=2)+"\n")
print(json.dumps(report, indent=2))
print("BFIT_LIBRARY_PACKAGE_PREFLIGHT_PASS read-only; no deployment")
