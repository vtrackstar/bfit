"""Materialize the exact published guest application for PRIVATE integration work.

No deployment, authentication, user records, provider writes, or alternate host.
Reuse the existing release fetcher for strict TLS/URL/transport checks.
The seam report is discovery, not a claim of executable workout admission.
"""
import concurrent.futures
import zipfile
import subprocess
import sys
import json
import pathlib
import re
import tempfile
from html.parser import HTMLParser
import importlib.util
_spec = importlib.util.spec_from_file_location("release_fetch", pathlib.Path(__file__).with_name("guest-source-fetch.py"))
_fetch = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_fetch)
get, sha = _fetch.get, _fetch.sha

SEAL = "5ad8223014d82b2edd14245066154d1c8e808b4c8ed9cf727ccf7d0dba16c2e1"
COHORT = "df533d84abea509a6a0e6903193144772f16c67cc4e384daf86801b916303380"
INVENTORY = "app/package-inventory.json"
SEAMS = (
    "app/index.html", "app/shell.mjs", "app/training-dashboard.mjs",
    "shared/focused-workout.mjs", "shared/focused-workout-entry.mjs",
    "shared/focused-workout.css", "app/combined-local-archive.html",
    "app/account.html", "install-worker.js", "install/download-info.json",
)

def safe_path(p):
    return (isinstance(p, str) and len(p) <= 250 and
            all(re.fullmatch(r"[A-Za-z0-9_.-]+", part) and part not in (".", "..")
                for part in p.split("/")))

def inventory(raw):
    observed_seal = sha(raw)
    if observed_seal != SEAL:
        # Keep the reviewed release pin strict. Report enough metadata to review
        # a legitimate upstream package change without silently accepting it.
        try:
            observed_rows = json.loads(raw).get("entries", [])
            observed_count = len(observed_rows)
            observed_unique = len({e.get("path") for e in observed_rows if isinstance(e, dict)})
        except (TypeError, ValueError, AttributeError):
            observed_count = observed_unique = "unreadable"
        review_path = pathlib.Path("artifacts/athlete-first-package/release-inventory-review.json")
        review_path.parent.mkdir(parents=True, exist_ok=True)
        review_path.write_text(json.dumps({
            "status": "REVIEW_REQUIRED",
            "expected_sha256": SEAL,
            "observed_sha256": observed_seal,
            "entry_count": observed_count,
            "unique_path_count": observed_unique,
            "entries": observed_rows if isinstance(observed_rows, list) else [],
            "instruction": "Diagnostic evidence only. Do not accept this inventory as a release baseline until every live asset hash and release boundary has been independently reviewed."
        }, indent=2) + "\n", encoding="utf-8")
        raise AssertionError(
            "Released source changed; review new baseline first "
            f"(expected sha256={SEAL}, observed sha256={observed_seal}, "
            f"entries={observed_count}, unique_paths={observed_unique}). "
            f"Diagnostic inventory retained at {review_path}. "
            "Do not update the pin until the live package and every asset hash "
            "have been independently reviewed."
        )
    rows = json.loads(raw)["entries"]
    assert len(rows) == 228 and len({e["path"] for e in rows}) == 228
    assert INVENTORY not in {e["path"] for e in rows}
    assert set(SEAMS) <= {e["path"] for e in rows}
    for e in rows:
        assert safe_path(e["path"]), e["path"]
        assert type(e["bytes"]) is int and 0 <= e["bytes"] <= 8_000_000
        assert re.fullmatch(r"[0-9a-f]{64}", e["sha256"])
    return rows

class Markup(HTMLParser):
    def __init__(self):
        super().__init__()
        self.anchors = []
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in ("a", "button", "script", "main", "section", "form", "nav"):
            row = {"tag": tag, **{k: a[k] for k in ("id", "href", "src", "data-view", "data-action", "aria-label") if k in a}}
            if len(row) > 1:
                self.anchors.append(row)

def discover(root):
    report = {}
    for path in SEAMS:
        if path.endswith(".html"):
            parser = Markup()
            parser.feed((root/path).read_text(encoding="utf-8"))
            report[path] = parser.anchors[:100]
        elif path.endswith(".mjs"):
            source = (root/path).read_text(encoding="utf-8")
            report[path] = {
                "imports": re.findall(r"""(?:from\s*|import\s*)['"]([^'"]+)['"]""", source),
                "exports": re.findall(r"\bexport\s+(?:async\s+)?(?:function|class|const|let)\s+([\w$]+)", source),
                "seamHints": [{"line": n, "source": line.strip()[:350]} for n, line in enumerate(source.splitlines(), 1)
                    if re.search(r"localStorage|indexedDB|CustomEvent|addEventListener|dispatchEvent|Today|workout|session|archive", line, re.I)][:70],
            }
    return report

def run():
    args = sys.argv[1:]
    read = get
    if args[:1] == ["--historical-archive"]:
        assert len(args) >= 2
        with zipfile.ZipFile(args[1]) as archive:
            names = archive.namelist()
            assert len(names) == len(set(names)) == 229
            assert all(safe_path(name) for name in names)
            assert all(info.file_size <= 8_000_000 for info in archive.infolist())
            rows = inventory(archive.read(INVENTORY))
            assert set(names) == {INVENTORY, *(entry["path"] for entry in rows)}
            retained = {name: archive.read(name) for name in names}
        read = retained.__getitem__
        sys.argv = [sys.argv[0], *args[2:]]
    # Temporary source only: never substitute this directory for public assets.
    with tempfile.TemporaryDirectory(prefix="bfit-private-integration-") as d:
        root = pathlib.Path(d)
        raw = read(INVENTORY)
        rows = inventory(raw)
        manifest = root/INVENTORY
        manifest.parent.mkdir(parents=True, exist_ok=True)
        manifest.write_bytes(raw)
        def capture(e):
            p = e["path"]
            b = read(p)
            assert len(b) == e["bytes"] and sha(b) == e["sha256"], p
            f = root/p
            f.parent.mkdir(parents=True, exist_ok=True)
            with f.open("xb") as out:
                out.write(b)
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
            list(pool.map(capture, rows))
        worker = (root/"install-worker.js").read_text(encoding="utf-8")
        first = worker.splitlines()[0]
        assert first.startswith("const COHORT=") and first.endswith(";")
        cohort = json.loads(first[len("const COHORT="):-1])
        assert cohort["id"] == COHORT and len(cohort["entries"]) == 173
        paths = [e["path"] for e in cohort["entries"]]
        assert len(set(paths)) == 173 and set(paths) <= {e["path"] for e in rows}
        assert "app/account.html" not in paths
        assert json.loads((root/"install/download-info.json").read_text())["files"] == 173
        print("BFIT_PERSONAL_INTEGRATION_BASELINE_PASS", SEAL, COHORT, len(rows)+1)
        print(json.dumps(discover(root), indent=2, ensure_ascii=True))
        print("BFIT_PERSONAL_INTEGRATION_DISCOVERY_PASS read-only; no runtime changes")
        if sys.argv[1:] == ["--shared-transaction"]:
            subprocess.run(["node", str(pathlib.Path(__file__).with_name("check-personal-shared-transaction.mjs")), str(root)], check=True)
        elif sys.argv[1:] == ["--athlete-first-shell"]:
            subprocess.run(["node", str(pathlib.Path(__file__).with_name("check-athlete-first-shell.mjs")), str(root)], check=True)
        elif sys.argv[1:] == ["--athlete-first-books"]:
            subprocess.run(["node", str(pathlib.Path(__file__).with_name("check-athlete-first-books.mjs")), str(root)], check=True)
        elif sys.argv[1:] == ["--athlete-first-native-families"]:
            subprocess.run(["node", str(pathlib.Path(__file__).with_name("check-athlete-first-native-families.mjs")), str(root)], check=True)
        elif sys.argv[1:] == ["--athlete-first-private-package"]:
            subprocess.run(["node", str(pathlib.Path(__file__).with_name("build-athlete-first-private-package.mjs")), str(root)], check=True)
            subprocess.run(["node", str(pathlib.Path(__file__).with_name("check-athlete-first-private-offline.mjs"))], check=True)
        elif sys.argv[1:] == ["--athlete-first-package-and-shell"]:
            subprocess.run(["node", str(pathlib.Path(__file__).with_name("build-athlete-first-private-package.mjs")), str(root)], check=True)
            subprocess.run(["node", str(pathlib.Path(__file__).with_name("check-athlete-first-release-boundary.mjs"))], check=True)
            subprocess.run(["node", str(pathlib.Path(__file__).with_name("check-athlete-first-progress-model.mjs"))], check=True)
            subprocess.run(["node", str(pathlib.Path(__file__).with_name("check-athlete-first-routine-review.mjs"))], check=True)
            subprocess.run(["node", str(pathlib.Path(__file__).with_name("check-athlete-first-native-review.mjs"))], check=True)
            subprocess.run(["node", str(pathlib.Path(__file__).with_name("check-athlete-first-private-offline.mjs"))], check=True)
            subprocess.run(["node", str(pathlib.Path(__file__).with_name("check-athlete-first-shell.mjs")), str(root)], check=True)
        elif len(sys.argv)==5 and sys.argv[1]=="--protected-visual-source-parity":
            subprocess.run([sys.executable,str(pathlib.Path(__file__).with_name("check-protected-visual-source-parity.py")),sys.argv[2],str(root),sys.argv[3],sys.argv[4]],check=True)
        else:
            assert not sys.argv[1:]

if __name__ == "__main__":
    run()
