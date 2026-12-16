"""Verify a public tracked-source archive against exact Git blob bytes.
No checkout writes, customer data, credentials or deployment.
"""
import hashlib,io,json,subprocess,sys,tarfile
from pathlib import Path

def git(*args):return subprocess.check_output(["git",*args])
def verify(commit,archive):
    tree={}
    for row in git("ls-tree","-r","-z",commit).split(b"\0"):
        if not row:continue
        meta,path=row.split(b"\t",1);mode,kind,sha=meta.decode().split()
        if kind!="blob" or mode not in ("100644","100755","120000"):raise ValueError("Unsupported tree member")
        tree[path.decode("utf-8")]=(mode,sha)
    seen=set();total=0
    with tarfile.open(archive,"r:gz") as tar:
        for member in tar:
            name=member.name
            if member.isdir():continue
            if name in seen or name not in tree:raise ValueError("Unexpected archive path")
            mode,sha=tree[name]
            if mode=="120000" and member.issym():raw=member.linkname.encode("utf-8")
            elif member.isfile() and mode in ("100644","100755"):
                raw=tar.extractfile(member).read()
                if bool(member.mode&0o111)!=(mode=="100755"):raise ValueError("Executable bit mismatch")
            else:raise ValueError("Archive member type mismatch")
            actual=hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\0"+raw).hexdigest()
            if actual!=sha:raise ValueError("Git blob mismatch: "+name)
            seen.add(name);total+=len(raw)
    if seen!=set(tree):raise ValueError("Archive incomplete")
    return dict(commit=commit,files=len(seen),uncompressedBytes=total,archiveSha256=hashlib.file_digest(open(archive,"rb"),"sha256").hexdigest(),exactGitBytesVerified=True,productionDeploymentVerified=False)
if __name__=="__main__":
    print(json.dumps(verify(sys.argv[1],sys.argv[2]),sort_keys=True))
