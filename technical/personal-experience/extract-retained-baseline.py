"""After the existing retained review verifier passes, export baseline screenshots
and a read-only source route inventory. Does not execute or publish the package."""
import hashlib,json,pathlib,re,sys,zipfile
from html.parser import HTMLParser
root=pathlib.Path(sys.argv[1])
out=pathlib.Path(sys.argv[2])
out.mkdir(parents=True,exist_ok=False)
receipt=json.loads((root/"retained-review.json").read_text())
seal="059a0aa5387757deaaba33940a3e387dd977111fa4aeb6ff17544665ac91a782"
assert receipt["archivesAndEvidenceVerified"] is True and receipt["candidateSeal"]==seal
assert receipt["releaseAdmission"] is False and receipt["deploy"] is False
class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.links=[];self.scripts=[];self.sections=[];self.heading=None;self.headings=[]
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if tag=="a" and a.get("href"):self.links.append(a["href"])
        if tag=="script" and a.get("src"):self.scripts.append(a["src"])
        if tag in ("section","main","nav","dialog") and a.get("id"):self.sections.append([tag,a["id"]])
        if tag in ("h1","h2"):self.heading=[tag,""]
    def handle_data(self,data):
        if self.heading:self.heading[1]+=data
    def handle_endtag(self,tag):
        if self.heading and tag==self.heading[0]:
            self.headings.append([tag," ".join(self.heading[1].split())]);self.heading=None
with zipfile.ZipFile(root/"17636037339.zip") as archive:
    hits=[n for n in archive.namelist() if n.endswith("normal/app/package-inventory.json")]
    assert len(hits)==1
    prefix=hits[0][:-len("app/package-inventory.json")]
    raw=archive.read(hits[0]);assert hashlib.sha256(raw).hexdigest()==seal
    inventory=json.loads(raw)
    # Optional private test directory, never an uploaded deployment artifact.
    if len(sys.argv)>=4:
        package=pathlib.Path(sys.argv[3])
        package.mkdir(parents=True,exist_ok=False)
        for row in inventory["entries"]:
            rel=row["path"]
            assert re.fullmatch(r"[A-Za-z0-9_./-]+",rel) and all(p not in ("",".","..") for p in rel.split("/"))
            dest=package/rel
            data=archive.read(prefix+rel)
            assert len(data)==row["bytes"] and hashlib.sha256(data).hexdigest()==row["sha256"]
            dest.parent.mkdir(parents=True,exist_ok=True)
            dest.write_bytes(data)
        (package/"app/package-inventory.json").write_bytes(raw)
    if len(sys.argv)==5:
        reference=pathlib.Path(sys.argv[4])
        reference.mkdir(parents=True,exist_ok=False)
        refhits=[n for n in archive.namelist() if n.endswith("reference-v22/app/package-inventory.json")]
        assert len(refhits)==1
        refprefix=refhits[0][:-len("app/package-inventory.json")]
        refraw=archive.read(refhits[0])
        assert hashlib.sha256(refraw).hexdigest()==receipt["referenceSeal"]
        refinv=json.loads(refraw)
        assert len(refinv["entries"])==236
        for row in refinv["entries"]:
            rel=row["path"]
            assert re.fullmatch(r"[A-Za-z0-9_./-]+",rel) and all(p not in ("",".","..") for p in rel.split("/"))
            dest=reference/rel
            data=archive.read(refprefix+rel)
            assert len(data)==row["bytes"] and hashlib.sha256(data).hexdigest()==row["sha256"]
            dest.parent.mkdir(parents=True,exist_ok=True)
            dest.write_bytes(data)
        (reference/"app/package-inventory.json").write_bytes(refraw)
    routes=[]
    for row in inventory["entries"]:
        path=row["path"]
        if path.startswith("app/") and path.endswith(".html"):
            page=Page();page.feed(archive.read(prefix+path).decode("utf-8"))
            routes.append({"path":path,"headings":page.headings,"links":sorted(set(page.links)),"scripts":page.scripts,"sections":page.sections})
    assert any(r["path"]=="app/index.html" for r in routes)
    # Static seam index only; do not infer correctness from text matches.
    seams={}
    for name in ("app/shell.mjs","app/programs.mjs","app/import.mjs","app/training-dashboard.mjs"):
        raw=archive.read(prefix+name).decode("utf-8")
        seams[name]=[i for i,line in enumerate(raw.splitlines(),1) if re.search(r"visibilitychange|pagehide|pageshow|popstate|hashchange|localStorage|sessionStorage|indexedDB|draft|recover",line,re.I)]
    # Record small, deterministic snippets from the authenticated captured shell,
    # rather than guessing at unpublished source paths. No user/browser data.
    host_seams=[]
    for name,pattern in [
        ("app/shell.mjs",r"\bstorageState\b|\bbusy\b|\bviewEpoch\b|function (?:navigate|refresh|render|markTab)|visibilitychange|pageshow|pagehide|popstate|hashchange|\bselected\b"),
        ("app/training-dashboard.mjs",r"projectGuestShellRows|function .*render|bfitNextWorkout|data-bfit|controls\.navigate")
    ]:
        for i,line in enumerate(archive.read(prefix+name).decode("utf-8").splitlines(),1):
            if re.search(pattern,line):
                host_seams.append({"path":name,"line":i,"source":line[:700]})
    (out/"shell-host-seams.json").write_text(json.dumps({"seal":seal,"snippets":host_seams,"releaseAdmission":False},indent=2)+"\n")
    for item in host_seams[:120]:
        print("ENTRY_HOST_SEAM "+json.dumps(item,ensure_ascii=True))
screens=[]
for engine,artifact in [("chromium",17636281818),("webkit",17636127456)]:
    with zipfile.ZipFile(root/f"{artifact}.zip") as archive:
        for name in archive.namelist():
            leaf=pathlib.PurePosixPath(name).name
            if f"integrated-ux/{engine}/" not in name or not re.fullmatch(r"390-[A-Za-z0-9_-]+\.png",leaf):continue
            dest=out/(engine+"-"+leaf);assert not dest.exists()
            raw=archive.read(name);assert raw.startswith(b"\x89PNG\r\n\x1a\n")
            dest.write_bytes(raw);screens.append(dest.name)
        assert any(x.startswith(engine+"-390-today") for x in screens),engine
(out/"baseline.json").write_text(json.dumps({"seal":seal,"routes":routes,"seamLineNumbers":seams,"screenshots":screens,"sourceRun":receipt["run"],"releaseAdmission":False,"deploy":False,"limitations":"Retained automated screenshots, not a new device audit; static route inventory excludes dynamic links."},indent=2)+"\n")
print(f"Authenticated baseline: {len(routes)} static app pages, {len(screens)} phone-width screenshots")
