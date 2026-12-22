"""Authenticate retained package archive and validate each exact asset. No writes to provider."""
import hashlib,json,pathlib,stat,sys,zipfile
archive=pathlib.Path(sys.argv[1]); out=pathlib.Path(sys.argv[2])
sha=lambda b:hashlib.sha256(b).hexdigest()
assert sha(archive.read_bytes())=="963e5340660b28a3567bc9cc608b808b4ab17fd37bae5403590eac3880bf9892"
assert not out.exists()
with zipfile.ZipFile(archive) as z:
    infos=z.infolist()
    assert len(infos)<=1000 and sum(e.file_size for e in infos)<=40000000
    assert len({e.filename for e in infos})==len(infos)
    for e in infos:
        p=pathlib.PurePosixPath(e.filename)
        assert not p.is_absolute() and ".." not in p.parts and "\\" not in e.filename
        assert not stat.S_ISLNK(e.external_attr>>16)
    z.extractall(out)
seals={"normal":"192848349d68f7e70696ddbb384af80ad32b1e6775da74418e9be24ffe399cca","recovery":"0e0f2291fdeb234b6e46ddb487737f01b29189709bd39d276667e4d19a3d12e6"}
rows={}
for mode,seal in seals.items():
    root=out/mode; assets=root/"assets/bfit/app"
    raw=(assets/"app/package-inventory.json").read_bytes()
    assert sha(raw)==seal
    entries=json.loads(raw)["entries"]
    rows[mode]={e["path"]:e for e in entries}
    assert len(entries)==len(rows[mode])==236
    for p,e in rows[mode].items():
        path=pathlib.PurePosixPath(p)
        assert not path.is_absolute() and ".." not in path.parts and "\\" not in p
        b=(assets/p).read_bytes()
        assert len(b)==e["bytes"] and sha(b)==e["sha256"]
    assert {str(p.relative_to(assets)) for p in assets.rglob("*") if p.is_file()}==set(rows[mode])|{"app/package-inventory.json"}
    config=json.loads((root/"wrangler.jsonc").read_text())
    assert config["name"]=="bfit-app" and config["account_id"]=="02a8df9eec3319ed55c6da346580efcf"
    assert config["main"]=="worker.mjs" and config["compatibility_date"]=="2026-12-08" and config["preview_urls"] is False
    assert config["assets"]=={"directory":"./assets","binding":"ASSETS","html_handling":"none","not_found_handling":"none","run_worker_first":["/bfit/api/*","/bfit/app/*"]}
    first=(assets/"install-worker.js").read_text().splitlines()[0]
    cohort=json.loads(first[len("const COHORT="):-1])
    assert len(cohort["entries"])==len({e["path"] for e in cohort["entries"]})==181
    assert all(rows[mode][e["path"]]==e for e in cohort["entries"])
    assert sum(e["bytes"] for e in cohort["entries"])==({"normal":4496973,"recovery":4494114}[mode])
    assert {str(p.relative_to(root/"assets")) for p in (root/"assets").rglob("*") if p.is_file()}=={"bfit/app/"+p for p in set(rows[mode])|{"app/package-inventory.json"}}|{"_headers"}
assert set(rows["normal"])==set(rows["recovery"])
assert {p for p in rows["normal"] if rows["normal"][p]!=rows["recovery"][p]}=={"exercise-library/app.js","exercise-library/index.html","install-worker.js","install/download-info.json"}
for p in ("worker.mjs","wrangler.jsonc","assets/_headers"):
    assert (out/"normal"/p).read_bytes()==(out/"recovery"/p).read_bytes()
print("BFIT_LIBRARY_EXACT_PACKAGES_VERIFIED")
