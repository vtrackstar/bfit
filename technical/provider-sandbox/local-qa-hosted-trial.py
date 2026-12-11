"""Candidate attended hosted trial entrypoint. Not in preparation-only ZIP.

A reviewed, short-lived approval must be pinned in source after actual local
result-log custody and exact isolated runtime deployment are verified. No
command-line override, secret output, unattended execution or retry.
Default build stops before credentials or network. No customer activation.
"""
import hashlib, json, os, re, secrets, sys, time, uuid
from pathlib import Path
from bounded_qa_operator_core import require, Hold, integer, digest
from bounded_qa_operator_assembly import qualify_local_session, run_attended
from bounded_qa_provider_readback import strict_json

# Deliberately absent until independent review of real evidence. A CLI flag,
# owner confirmation or arbitrary file cannot substitute for a reviewed pin.
APPROVAL_SHA256="3e6bbeabb98e5976a803984492caf5f971cafe99bbd09895be4b04e9e514235d"
PROJECT="plymigufepnnlzgybpuh"
EDGE="bfit-mixed-workout-qa"
BUNDLE="a56d656dc28efd52aa108727f5a9de3570a4c1a82afb2caf916df5fcada325d9"
BASE_BLOB="d6252127953d040ee28bf1fcec211f5a3cb961ab"

def helper_blob(raw):
    # Git blob header uses one NUL byte, not a literal backslash and zero.
    return hashlib.sha1(b"blob "+str(len(raw)).encode()+bytes((0,))+raw).hexdigest()

def approved_evidence(raw,pin,now):
    require(digest(pin) and isinstance(raw,bytes) and len(raw)<=16384 and hashlib.sha256(raw).hexdigest()==pin,"reviewed evidence pin required")
    try:v=strict_json(raw)
    except (ValueError,TypeError):raise Hold("reviewed evidence JSON") from None
    fields={"schema","project","function","bundle","runtimeVersion","custodyEvidence","deploymentEvidence","reviewedAtMs","expiresAtMs","activation","scope"}
    require(isinstance(v,dict) and set(v)==fields and type(v["schema"]) is int and v["schema"]==1,"approval shape")
    require((v["project"],v["function"],v["bundle"],v["scope"])==(PROJECT,EDGE,BUNDLE,"single-disposable-hosted-trial") and v["activation"] is True,"exact approval scope")
    require(type(v["runtimeVersion"]) is int and v["runtimeVersion"]>=1 and all(digest(v[k]) for k in ("custodyEvidence","deploymentEvidence")),"reviewed evidence references")
    start,end=v["reviewedAtMs"],v["expiresAtMs"]
    require(all(integer(x) for x in (now,start,end)) and start<=now<end and 0<end-start<=3600000,"fresh bounded approval")
    return v

def login_disposable(opener,password):
    """One fixed-account password login, local memory only, no token output.
    No retries or refresh. Any ambiguous provider outcome is HOLD.
    Must be called only after approval, local prompts and dormant checks.
    """
    from urllib.request import Request
    from bounded_qa_provider_readback import BASE,PUBLIC,EMAIL,JWT,UUID
    require(isinstance(password,str) and 16<=len(password)<=512,"disposable password shape")
    target=BASE+"/auth/v1/token?grant_type=password"
    req=Request(target,method="POST",headers={"apikey":PUBLIC,"Content-Type":"application/json","Accept":"application/json"},
                data=json.dumps({"email":EMAIL,"password":password},separators=(",",":")).encode())
    try:
        with opener.open(req,timeout=12) as response:
            require(response.geturl()==target and response.status==200 and "application/json" in response.headers.get("Content-Type","").lower(),"disposable login response")
            raw=response.read(65537)
            require(len(raw)<=65536,"login response bound")
            v=strict_json(raw)
        require(isinstance(v,dict) and isinstance(v.get("user"),dict),"disposable login shape")
        token=v.get("access_token")
        require(isinstance(token,str) and len(token)<=8192 and JWT.fullmatch(token),"disposable token shape")
        require(v["user"].get("email")==EMAIL and isinstance(v["user"].get("id"),str) and UUID.fullmatch(v["user"]["id"]),"disposable identity")
        return token
    except Exception:raise Hold("disposable login unconfirmed; inspect session state; no retry") from None

def execute(db,api,opener,token,approval_raw,journal,*,confirmed=False):
    """Use only approved caller context; recheck approval against DB clock.
    Does not establish external evidence itself. No automatic retry.
    """
    require(confirmed is True and digest(APPROVAL_SHA256),"reviewed attended approval")
    # Reject missing, malformed or expired evidence BEFORE any bootstrap I/O.
    approved_evidence(approval_raw,APPROVAL_SHA256,int(time.time()*1000))
    session,readback=qualify_local_session(db,opener,token,api)
    approval=approved_evidence(approval_raw,APPROVAL_SHA256,readback.now())
    # A short-lived reviewed approval must cover the entire bounded lease.
    def custody(lease):
        now=readback.now()
        return approval["reviewedAtMs"]<=now<approval["expiresAtMs"] and lease.deadline<=approval["expiresAtMs"] and approval["activation"] is True
    require(custody(session.lease),"approval window too short")
    device=str(uuid.uuid4())
    # Synthetic binding for the QA metadata-only copy review, not a claim of
    # destination inspection. RecoveryTransport requires destinationVerified,
    # restoreAuthorized and applyAuthorized to remain false.
    observation=hashlib.sha256(("bfit-fictional-empty-review:"+device).encode()).hexdigest()
    return run_attended(session,readback,api,device,observation,custody,journal,confirmed=True)

def main():
    # This file is excluded from the preparation ZIP. Only a separately reviewed
    # activation package, verified against its external archive hash, can run.
    if APPROVAL_SHA256 is None:
        print("HOLD: independent hosted custody/runtime approval not pinned; no credentials or network",flush=True)
        return 2
    if sys.argv[1:]!=["--execute"]:
        print("PLAN ONLY: no network or credentials",flush=True)
        return 0
    import getpass,runpy,time,warnings,stat
    warnings.simplefilter("error",getpass.GetPassWarning)
    root=Path(__file__).resolve().parent
    db=None
    try:
        require(sys.stdin.isatty() and sys.stderr.isatty(),"interactive terminal")
        # Require a distinct, reviewed activation package. The caller must verify
        # the external archive hash before extraction; a manifest alone is not
        # a trust root. Check every manifest file again before opening credentials.
        manifest_path=root/"manifest.json"
        require(manifest_path.is_file() and not manifest_path.is_symlink(),"manifest")
        manifest=strict_json(manifest_path.read_bytes())
        require(isinstance(manifest,dict) and set(manifest)=={"version","files","activation"} and manifest["version"]==1 and manifest["activation"] is True,"activation package required")
        files=manifest["files"]
        require(isinstance(files,dict) and all(n in files for n in ("local-qa-hosted-trial.py","bfit-preflight.py","approved-hosted-trial.json","attended-qa-fictional-plan.json")),"package inventory")
        for name,seal in files.items():
            require(isinstance(name,str) and Path(name).name==name and digest(seal),"package path")
            p=root/name
            require(p.is_file() and not p.is_symlink() and hashlib.sha256(p.read_bytes()).hexdigest()==seal,"package integrity")
        require(not {p.name for p in root.iterdir()}-set(files)-{"manifest.json","prod-ca-2021.crt"},"unexpected package entry")
        approval_raw=(root/"approved-hosted-trial.json").read_bytes()
        approved_evidence(approval_raw,APPROVAL_SHA256,int(time.time()*1000))
        ca=root/"prod-ca-2021.crt";helper=root/"bfit-preflight.py"
        require(ca.is_file() and not ca.is_symlink(),"official CA required")
        raw=helper.read_bytes()
        require(helper_blob(raw)==BASE_BLOB,"pinned local helper")
        # Use a separate private local journal directory, never the extracted
        # package or a shared/cloud folder. Windows ACLs must be reviewed locally.
        journal_root=Path(input("Verified private local journal directory: ").strip()).absolute()
        require(journal_root.is_dir() and journal_root.resolve()==journal_root and journal_root!=root,"private journal directory")
        if os.name!="nt":require(stat.S_IMODE(journal_root.stat().st_mode)&0o077==0,"private directory mode")
        journal=journal_root/("bfit-qa-"+secrets.token_hex(12)+".jsonl")
        require(input("Confirm verified archive, private directory, exclusive disposable QA and reviewed custody (type VERIFIED SINGLE HOSTED TRIAL): ")=="VERIFIED SINGLE HOSTED TRIAL","explicit attended approval")
        m=runpy.run_path(str(helper))
        api=m["SecretAPI"](getpass.getpass("Scoped secrets read/write PAT (local only): "))
        db=m["connect_local"](ca,True,getpass.getpass("Database password (local only): "))
        # Before opening the one disposable session, repeat the pinned read-only
        # zero-state and private secret namespace checks; no new owner preflight.
        try:
            db.rollback()
            db.execute("SET TRANSACTION READ ONLY")
            m["preflight"](db)
            require(not any(n.startswith(("BFIT_MIXED_QA_","BFIT_MIXED_TRANSPORT_TEST_")) for n in api.names()),"empty namespace")
        finally:db.rollback()
        approved_evidence(approval_raw,APPROVAL_SHA256,int(time.time()*1000))
        password=getpass.getpass("Existing disposable QA account password (local only): ")
        try:token=login_disposable(api.opener,password)
        finally:password=None
        result=execute(db,api,api.opener,token,approval_raw,journal,confirmed=True)
        db=None
        require(result==("JOURNEY_VERIFIED","RETIRED_READ_ONLY"),"unexpected result")
        print("HOSTED_DISPOSABLE_TRIAL_PASS; retirement=verified; customerActivation=false",flush=True)
        return 0
    except (Exception,KeyboardInterrupt):
        print("HOLD: hosted trial incomplete; preserve private recovery evidence, do not retry",flush=True)
        return 2
    finally:
        if db is not None:
            try:db.close()
            except Exception:pass

if __name__=="__main__":sys.exit(main())
