"""Build private integrated restore packages from the exact backup-fixed parents.
No deployment, release admission, provider credentials or user records.
"""
import hashlib,json,pathlib,shutil,argparse
M="app/package-inventory.json"
W="install-worker.js"
I="install/download-info.json"
R="runtime/guest-record-authority.mjs"
H="app/data-transfer.html"
L="exercise-library/index.html"
P="technical/personal-migration/"
PINS={
 "normal":("41d74ff374e657cbb25a62d936e66cef7bd34f35a10033941ca6d91e6541af9a",231,176),
 "recovery":("62166fefee335b01fd43463affebb7322cdf1d80b808e957b565cfc0edb68c09",229,174)
}
NEW=[P+x for x in ("authority-restore-review.mjs","portable-migration.mjs","encrypted-portable-migration.mjs","restore-review.html","restore-review-page.mjs")]
def sha(b):return hashlib.sha256(b).hexdigest()
def compact(x):return json.dumps(x,ensure_ascii=False,separators=(",",":")).encode()
def verify(root,seal,count,offline):
 raw=(root/M).read_bytes()
 assert seal is None or sha(raw)==seal,"Unexpected parent seal"
 manifest=json.loads(raw)
 assert manifest["releaseAdmission"] is False and manifest["localBetaAdmission"] is True
 rows=manifest["entries"]
 paths={r["path"] for r in rows}
 assert len(rows)==len(paths)==count and M not in paths
 assert {p.relative_to(root).as_posix() for p in root.rglob("*") if p.is_file()}==paths|{M}
 for row in rows:
  path=(root/row["path"]).resolve()
  assert path.is_relative_to(root.resolve()) and not path.is_symlink()
  b=path.read_bytes()
  assert len(b)==row["bytes"] and sha(b)==row["sha256"],row["path"]
 assert manifest["stats"]=={"files":count,"bytes":sum(r["bytes"] for r in rows)}
 first,rest=(root/W).read_bytes().split(b"\n",1)
 assert first.startswith(b"const COHORT=") and first.endswith(b";")
 cohort=json.loads(first[len(b"const COHORT="):-1])
 entries=cohort["entries"]
 assert len(entries)==len({r["path"] for r in entries})==offline
 assert sha(compact(entries))==cohort["id"]
 by={r["path"]:r for r in rows}
 assert all(by.get(r["path"])==r for r in entries)
 assert json.loads((root/I).read_bytes())=={"files":offline,"bytes":sum(r["bytes"] for r in entries),"releaseAdmission":False}
 return manifest,cohort,rest
def build(source,output,mode):
 pin,count,offline=PINS[mode]
 manifest,cohort,rest=verify(source,pin,count,offline)
 assert not output.exists()
 shutil.copytree(source,output)
 marker="// Private restoration candidate:"
 addition=pathlib.Path(R).read_text()
 assert addition.count(marker)==1
 original=(source/R).read_bytes()
 assert marker.encode() not in original
 (output/R).write_bytes(original+b"\n"+addition[addition.index(marker):].encode())
 for name in NEW:
  p=output/name
  assert not p.exists(),name
  p.parent.mkdir(parents=True,exist_ok=True)
  p.write_bytes(pathlib.Path(name).read_bytes())
 html=(source/H).read_text()
 assert html.count("</main>")==1
 stale="This first step backs up and verifies data from your current BFit browser. Importing into another host will be enabled only after the destination storage and restore process are qualified. Your current app and records remain unchanged."
 assert html.count(stale)==1
 html=html.replace(stale,"Keep your encrypted backup and passphrase in separate safe places. You can review a backup from this BFit app address on another device. Different or unsupported records require review; existing records will not be overwritten.")
 # Link only within the private review package; no public admission.
 (output/H).write_text(html.replace("</main>",'<section class="panel"><h2>Review and restore a backup</h2><p>Add compatible saved records without overwriting existing ones.</p><a href="../technical/personal-migration/restore-review.html">Review a backup for restoration</a></section></main>'))
 library=(source/L).read_text()
 assert library.count("</head>")==1 and "Choosing a replacement exercise" in library
 css="<style id=\"bfit-library-touch-targets\">main details>summary, #retry, #reset{box-sizing:border-box;min-height:44px} main details>summary{padding-block:8px}</style>"
 assert "bfit-library-touch-targets" not in library
 (output/L).write_text(library.replace("</head>",css+"</head>"))
 changed={R,H,L,W,I,M}
 def row(path):
  b=(output/path).read_bytes()
  return {"path":path,"bytes":len(b),"sha256":sha(b)}
 def replace(entries,paths):
  return [row(r["path"]) if r["path"] in paths else r for r in entries]
 assert {R,H,L} <= {r["path"] for r in cohort["entries"]}
 cohort["entries"]=replace(cohort["entries"],{R,H,L})+[row(p) for p in NEW]
 cohort["entries"].sort(key=lambda r:r["path"])
 cohort["id"]=sha(compact(cohort["entries"]))
 (output/W).write_bytes(b"const COHORT="+compact(cohort)+b";\n"+rest)
 size=sum(r["bytes"] for r in cohort["entries"])
 (output/I).write_bytes(compact({"files":offline+len(NEW),"bytes":size,"releaseAdmission":False}))
 manifest["entries"]=replace(manifest["entries"],changed)+[row(p) for p in NEW]
 manifest["entries"].sort(key=lambda r:r["path"])
 manifest["stats"]={"files":count+len(NEW),"bytes":sum(r["bytes"] for r in manifest["entries"])}
 (output/M).write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n")
 seal=sha((output/M).read_bytes())
 verify(output,seal,count+len(NEW),offline+len(NEW))
 actual={p.relative_to(source).as_posix() for p in source.rglob("*") if p.is_file() and p.read_bytes()!=(output/p.relative_to(source)).read_bytes()}
 assert actual==changed,actual
 assert {p.relative_to(output).as_posix() for p in output.rglob("*") if p.is_file()}-{p.relative_to(source).as_posix() for p in source.rglob("*") if p.is_file()}==set(NEW)
 result={"mode":mode,"parentSeal":pin,"candidateSeal":seal,"cohort":cohort["id"],"files":count+len(NEW),"offlineFiles":offline+len(NEW),"offlineBytes":size,"changed":sorted(changed),"added":NEW,"releaseAdmission":False,"deploy":False}
 print("BFIT_INTEGRATED_RESTORE_REVIEW "+json.dumps(result))
 return result
if __name__=="__main__":
 p=argparse.ArgumentParser()
 p.add_argument("source",type=pathlib.Path);p.add_argument("output",type=pathlib.Path);p.add_argument("--mode",choices=PINS,default="normal")
 a=p.parse_args();build(a.source,a.output,a.mode)
