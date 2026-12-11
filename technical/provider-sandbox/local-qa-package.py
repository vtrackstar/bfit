"""Verified local package entrypoint. No live activation option in this build."""
import argparse,hashlib,json,subprocess,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parent
def verify():
    manifest=json.loads((ROOT/"manifest.json").read_text(encoding="utf-8"))
    if set(manifest)!={"version","files","activation"} or manifest["version"]!=1 or manifest["activation"] is not False:raise ValueError("manifest")
    files=manifest["files"]
    if not isinstance(files,dict) or not files:raise ValueError("files")
    for name,digest in files.items():
        if Path(name).name!=name or not isinstance(digest,str) or len(digest)!=64:raise ValueError("path")
        p=ROOT/name
        if p.is_symlink() or not p.is_file() or hashlib.sha256(p.read_bytes()).hexdigest()!=digest:raise ValueError("file integrity")
    actual={p.name for p in ROOT.iterdir()}
    if actual-set(files)-{"manifest.json","prod-ca-2021.crt"}:raise ValueError("unexpected file")
    return len(files)
def main():
    ap=argparse.ArgumentParser(description=__doc__)
    modes=ap.add_mutually_exclusive_group()
    modes.add_argument("--rehearse",action="store_true")
    modes.add_argument("--preflight",action="store_true")
    modes.add_argument("--session-check",action="store_true")
    args=ap.parse_args()
    try:
        count=verify()
        print(f"LOCAL_QA_PACKAGE_INTEGRITY_PASS; files={count}; activation=false",flush=True)
        if args.preflight or args.session_check:
            ca=ROOT/"prod-ca-2021.crt"
            if not (sys.stdin.isatty() and sys.stderr.isatty() and ca.is_file() and not ca.is_symlink()):raise ValueError("interactive terminal and project CA required")
            code="import sys,runpy;sys.path.insert(0,sys.argv.pop(1));runpy.run_path(sys.argv.pop(1),run_name='__main__')"
            extra=["--session-check"] if args.session_check else []
            return subprocess.call([sys.executable,"-I","-B","-c",code,str(ROOT),str(ROOT/"local-qa-final-preflight.py"),*extra],cwd=ROOT)
        if args.rehearse:
            # -I removes the script directory from imports; insert only this
            # verified package directory, never ambient PYTHONPATH/user site.
            code="import sys,runpy;sys.path.insert(0,sys.argv[1]);runpy.run_path(sys.argv[2],run_name='__main__')"
            for name in ("check-bounded-qa-recovery-journal.py","check-bounded-qa-assembled-rehearsal.py"):
                if subprocess.call([sys.executable,"-I","-B","-c",code,str(ROOT),str(ROOT/name)],cwd=ROOT)!=0:return 2
            return 0
        print("PLAN ONLY: use --rehearse for offline simulation or --preflight for attended nonsecret checks. Optional --session-check qualifies and logs out an existing disposable session. Live activation is unavailable.")
        return 0
    except (Exception,KeyboardInterrupt):
        print("HOLD: package verification or operation incomplete; do not retry blindly",file=sys.stderr)
        return 2
if __name__=="__main__":sys.exit(main())
