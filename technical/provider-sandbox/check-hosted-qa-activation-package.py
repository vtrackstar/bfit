"""Offline package gate tests; no activation archive with synthetic approval."""
import ast,hashlib,importlib.util,json,subprocess,sys,tempfile
from pathlib import Path
root=Path(__file__).resolve().parent
def load(name):
    spec=importlib.util.spec_from_file_location(name,root/name)
    m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
m=load("launch-hosted-qa.py")
b=load("build-hosted-qa-activation-package.py")
n=0
def check(v):
    global n
    assert v;n+=1
def denied(f):
    try:f()
    except (ValueError,SyntaxError):check(True)
    else:raise AssertionError("unexpected package admission")
# No approved source pin, no archive output even with nonexistent evidence.
denied(lambda:m.source_pin((root/"local-qa-hosted-trial.py").read_bytes()))
with tempfile.TemporaryDirectory() as tmp:
    p=Path(tmp);out=p/"trial.zip"
    denied(lambda:b.build(out,p/"missing.json"));check(not out.exists())
    # Only inert manifest fixtures. Never create runnable fake approved trial.
    entries={name:b"# inert test file\n" for name in m.FILES}
    approval=b'{"fixture":"not authorization"}'
    entries["approved-hosted-trial.json"]=approval
    entries["local-qa-hosted-trial.py"]=("APPROVAL_SHA256="+repr(m.sha(approval))+"\nraise RuntimeError('inert fixture')\n").encode()
    manifest={"version":1,"activation":True,"files":{name:m.sha(v) for name,v in entries.items()}}
    def write():
        for name,v in entries.items():(p/name).write_bytes(v)
        (p/"manifest.json").write_text(json.dumps(manifest))
    write();check(m.verify(p)==len(entries))
    (p/"bounded-qa-journey.py").unlink();denied(lambda:m.verify(p));write()
    (p/"README.txt").write_bytes(b"tampered");denied(lambda:m.verify(p));write()
    (p/"unverified.py").write_bytes(b"# unexpected");denied(lambda:m.verify(p));(p/"unverified.py").unlink()
    manifest["activation"]=False;(p/"manifest.json").write_text(json.dumps(manifest));denied(lambda:m.verify(p));manifest["activation"]=True;write()
    manifest["version"]=True;(p/"manifest.json").write_text(json.dumps(manifest));denied(lambda:m.verify(p));manifest["version"]=1;write()
    old=entries["local-qa-hosted-trial.py"];entries["local-qa-hosted-trial.py"]=b"APPROVAL_SHA256=None\n";manifest["files"]["local-qa-hosted-trial.py"]=m.sha(entries["local-qa-hosted-trial.py"]);write();denied(lambda:m.verify(p))
    entries["local-qa-hosted-trial.py"]=old;manifest["files"]["local-qa-hosted-trial.py"]=m.sha(old);write()
    (p/"manifest.json").write_text('{"activation":true,"activation":false}');denied(lambda:m.verify(p))
    # CLI itself must stop on unverified inventory even in isolated mode.
    (p/"launch-hosted-qa.py").write_bytes((root/"launch-hosted-qa.py").read_bytes())
    result=subprocess.run([sys.executable,"-I","-B",str(p/"launch-hosted-qa.py"),"--execute"],input="",text=True,capture_output=True,timeout=5)
    check(result.returncode==2 and "HOLD:" in result.stderr and not result.stdout)
# Check all static local imports in real candidate sources resolve within
# the archive (including the two dynamic compatibility wrappers).
modules={name[:-3] for name in m.FILES if name.endswith(".py")}
for name in m.FILES:
    if not name.endswith(".py") or name=="bfit-preflight.py":continue
    p=root/name;check(p.is_file())
    tree=ast.parse(p.read_bytes())
    for node in ast.walk(tree):
        if isinstance(node,ast.ImportFrom) and (node.module or "").startswith("bounded_qa_"):
            check(node.module in modules)
check({"bounded-qa-operator-core.py","bounded-qa-journey.py"}<=m.FILES)
print(f"HOSTED_ACTIVATION_ARCHIVE_GATE_PASS; assertions={n}; source_approval=false; archive_created=false; hosted=false")
