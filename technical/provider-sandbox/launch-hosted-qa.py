"""Standard-library-only activation archive entrypoint, not an approval.

External archive digest verification remains mandatory before running this
file. No provider modules are imported before exact manifest validation.
Requires isolated Python with bytecode disabled. No secret prompts here.
"""
import ast,hashlib,json,re,runpy,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parent
# Exact inventory of the live operator's transitive local modules. The
# preparation-only rehearsal entrypoint is deliberately excluded.
FILES=frozenset((
    "launch-hosted-qa.py","local-qa-hosted-trial.py","approved-hosted-trial.json",
    "bfit-preflight.py","attended-qa-fictional-plan.json","README.txt",
    "bounded_qa_operator_core.py","bounded_qa_journey.py",
    "bounded-qa-operator-core.py","bounded-qa-journey.py",
    "bounded_qa_provider_readback.py","bounded_qa_retirement_db.py",
    "bounded_qa_operator_session.py","bounded_qa_activation_db.py",
    "bounded_qa_runtime_retirement.py","bounded_qa_runtime_probe.py",
    "bounded_qa_mutation_transport.py","bounded_qa_recovery_transport.py",
    "bounded_qa_composed_operator.py","bounded_qa_finalization.py",
    "bounded_qa_provisioner.py","bounded_qa_operator_assembly.py",
    "bounded_qa_attended_plan.py","bounded_qa_recovery_journal.py",
))
def require(ok):
    if not ok:raise ValueError("activation package held")
def strict(raw):
    def pairs(items):
        d={}
        for k,v in items:
            require(k not in d);d[k]=v
        return d
    return json.loads(raw,object_pairs_hook=pairs,parse_constant=lambda _:require(False))
def sha(raw):return hashlib.sha256(raw).hexdigest()
def source_pin(raw):
    # Read an assignment as data, never execute trial code to find its pin.
    tree=ast.parse(raw)
    matches=[n.value for n in tree.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=="APPROVAL_SHA256" for t in n.targets)]
    require(len(matches)==1 and isinstance(matches[0],ast.Constant))
    value=matches[0].value
    require(isinstance(value,str) and re.fullmatch(r"[a-f0-9]{64}",value))
    return value
def verify(root=ROOT):
    root=Path(root)
    p=root/"manifest.json"
    require(p.is_file() and not p.is_symlink() and p.stat().st_size<=16384)
    m=strict(p.read_bytes())
    require(isinstance(m,dict) and set(m)=={"version","files","activation"} and type(m["version"]) is int and m["version"]==1 and m["activation"] is True)
    files=m["files"];require(isinstance(files,dict) and set(files)==FILES)
    require({p.name for p in root.iterdir()} in (FILES|{"manifest.json"},FILES|{"manifest.json","prod-ca-2021.crt"}))
    for name,digest in files.items():
        f=root/name
        require(isinstance(digest,str) and re.fullmatch(r"[a-f0-9]{64}",digest) and f.is_file() and not f.is_symlink() and f.stat().st_size<=1048576)
        require(sha(f.read_bytes())==digest)
    approval=root/"approved-hosted-trial.json"
    require(approval.stat().st_size<=16384 and source_pin((root/"local-qa-hosted-trial.py").read_bytes())==sha(approval.read_bytes()))
    return len(files)
def main():
    try:
        require(sys.flags.isolated and sys.dont_write_bytecode and sys.argv[1:]==["--execute"])
        verify()
        require(sys.stdin.isatty() and sys.stderr.isatty())
        # Only verified package directory, not ambient user or working paths.
        sys.path.insert(0,str(ROOT))
        runpy.run_path(str(ROOT/"local-qa-hosted-trial.py"),run_name="__main__")
        return 2 # trial normally exits with its own status
    except (Exception,KeyboardInterrupt):
        print("HOLD: activation package or isolated terminal unavailable; no retry",file=sys.stderr)
        return 2
if __name__=="__main__":sys.exit(main())
