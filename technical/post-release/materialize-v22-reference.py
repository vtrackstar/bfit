"""Materialize only the immutable historical v22 comparison tree.
The existing retained review verifier must have authenticated all archives.
Never use a current live capture as the historical source."""
import hashlib,json,pathlib,re,sys,zipfile
root,out=map(pathlib.Path,sys.argv[1:])
pin=json.loads(pathlib.Path(__file__).with_name("verified-reference-v22.json").read_text())
receipt=json.loads((root/"retained-review.json").read_text())
assert receipt["archivesAndEvidenceVerified"] is True and receipt["referenceSeal"]==pin["seal"]
assert receipt["releaseAdmission"] is False and receipt["deploy"] is False
raw=(root/"17636037339.zip").read_bytes()
sha=lambda b:hashlib.sha256(b).hexdigest()
assert sha(raw)=="5f4b03e493b890c9ed972e1c167b8abf02eeec01cd6422c5f98f771bee646c9b"
assert not out.exists()
with zipfile.ZipFile(root/"17636037339.zip") as z:
    suffix="reference-v22/app/package-inventory.json"
    hits=[n for n in z.namelist() if n==suffix or n.endswith("/"+suffix)]
    assert len(hits)==1
    inv=z.read(hits[0]);assert sha(inv)==pin["seal"]
    prefix=hits[0][:-len("app/package-inventory.json")]
    rows=json.loads(inv)["entries"];assert len(rows)==pin["files"]
    files={"app/package-inventory.json":inv}
    for row in rows:
        path=row["path"]
        assert path not in files and all(re.fullmatch(r"[A-Za-z0-9_.-]+",p) and p not in (".","..") for p in path.split("/"))
        b=z.read(prefix+path);assert len(b)==row["bytes"] and sha(b)==row["sha256"]
        files[path]=b
    assert {n[len(prefix):] for n in z.namelist() if n.startswith(prefix) and not n.endswith("/")}==set(files)
    for path,b in files.items():
        dest=out/path;dest.parent.mkdir(parents=True,exist_ok=True)
        with dest.open("xb") as f:f.write(b)
print("PASS immutable historical v22 tree, separate from current live guest")
