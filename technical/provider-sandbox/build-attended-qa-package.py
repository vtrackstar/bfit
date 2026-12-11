"""Build deterministic exact local QA package. No network or credentials."""
import hashlib,json,stat,sys,zipfile
from pathlib import Path
ROOT=Path(__file__).resolve().parent
FILES=(
"bounded-qa-operator-core.py","bounded_qa_operator_core.py","bounded-qa-journey.py","bounded_qa_journey.py",
"bounded_qa_provider_readback.py","bounded_qa_retirement_db.py","bounded_qa_operator_session.py",
"bounded_qa_activation_db.py","bounded_qa_runtime_retirement.py","bounded_qa_runtime_probe.py",
"bounded_qa_mutation_transport.py","bounded_qa_recovery_transport.py","bounded_qa_composed_operator.py",
"bounded_qa_finalization.py","bounded_qa_provisioner.py","bounded_qa_operator_assembly.py",
"bounded_qa_attended_plan.py","bounded_qa_recovery_journal.py","attended-qa-fictional-plan.json",
"check-bounded-qa-assembled-rehearsal.py","check-bounded-qa-recovery-journal.py",
"local-qa-final-preflight.py","local-qa-package.py")
PIN="d6252127953d040ee28bf1fcec211f5a3cb961ab"
def blob(raw):return hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\0"+raw).hexdigest()
def build(path):
    entries={n:(ROOT/n).read_bytes() for n in FILES}
    original=(ROOT/"local-revoked-secret-canary.py").read_bytes()
    if blob(original)!=PIN:raise ValueError("original helper drift")
    entries["bfit-preflight.py"]=original
    entries["README.txt"]=b"""BFit attended QA preparation package\n\nVerify the archive SHA-256 against the trusted CI evidence before extraction.\nExtract into a new private directory (not a shared/cloud folder).\nRun: py -3.13 -I local-qa-package.py --rehearse\nCopy the existing official prod-ca-2021.crt into that directory when ready.\nRun: py -3.13 -I local-qa-package.py --preflight\nOptional, only if directed: --session-check with a fresh existing disposable access JWT; this verifies and logs out that session, never activates synchronization.\nEnter credentials only in the local interactive terminal.\nShare only the nonsecret logging control/result and PASS marker.\nDo not use any live activation or import adapters to bypass the hold.\nThis package does not include a live execution option.\n"""
    manifest={"version":1,"activation":False,"files":{n:hashlib.sha256(v).hexdigest() for n,v in entries.items()}}
    entries["manifest.json"]=(json.dumps(manifest,sort_keys=True,indent=2)+"\n").encode()
    with zipfile.ZipFile(path,"w",compression=zipfile.ZIP_STORED) as z:
        for n,v in sorted(entries.items()):
            info=zipfile.ZipInfo(n,(2026,12,11,0,0,0));info.create_system=3;info.external_attr=(stat.S_IFREG|0o600)<<16
            z.writestr(info,v)
    return hashlib.sha256(path.read_bytes()).hexdigest(),len(entries)
if __name__=="__main__":
    target=Path(sys.argv[1]);seal,count=build(target)
    print(f"ATTENDED_QA_PACKAGE_PASS; entries={count}; sha256={seal}; activation=false")
