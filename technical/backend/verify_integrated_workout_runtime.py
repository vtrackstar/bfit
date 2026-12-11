"""CI-only source integrity guard, not an authorization or release admission."""
import hashlib,json,subprocess,sys
from pathlib import Path
from .advanced_shared_admission_fixture import PIN
ROOT=Path(__file__).resolve().parents[2]
MANIFEST=ROOT/"technical/backend/advanced-workout-runtime-manifest.json"
def git(root,*args):return subprocess.check_output(["git",*args],cwd=root,text=True).strip()
def verify(source,root=ROOT):
    source=Path(source).resolve();root=Path(root).resolve()
    if git(source,"rev-parse","HEAD")!=PIN:raise ValueError("source pin")
    m=json.loads((root/MANIFEST.relative_to(ROOT)).read_text())
    if set(m)!={"schema","scope","sourceCommit","productionAdmission","files"} or m["schema"]!=1 or m["scope"]!="technical-rehearsal-only" or m["sourceCommit"]!=PIN or m["productionAdmission"] is not False:raise ValueError("manifest")
    files=m["files"]
    if not isinstance(files,dict) or not 1<=len(files)<=100:raise ValueError("file count")
    tracked=set(git(root,"ls-files","technical/advanced-tracking").splitlines())
    if tracked!=set(files):raise ValueError("unreviewed workout path")
    for name,digest in files.items():
        if not name.startswith("technical/advanced-tracking/") or Path(name).parent.as_posix()!="technical/advanced-tracking" or len(digest)!=40:raise ValueError("path")
        a=root/name;b=source/name
        if a.is_symlink() or b.is_symlink() or not a.is_file() or not b.is_file() or a.read_bytes()!=b.read_bytes():raise ValueError("runtime changed")
        if git(source,"rev-parse",PIN+":"+name)!=digest or git(root,"hash-object",name)!=digest:raise ValueError("digest")
    print("Verified",len(files),"exact technical runtime files; production admission remains false.")
if __name__=="__main__":verify(sys.argv[1])
