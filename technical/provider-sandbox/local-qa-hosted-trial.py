"""Candidate attended hosted trial entrypoint. Not in preparation-only ZIP.

A reviewed, short-lived approval must be pinned in source after actual local
result-log custody and exact isolated runtime deployment are verified. No
command-line override, secret output, unattended execution or retry.
Default build stops before credentials or network. No customer activation.
"""
import hashlib, json, os, re, secrets, sys, uuid
from pathlib import Path
from bounded_qa_operator_core import require, Hold, integer, digest
from bounded_qa_operator_assembly import qualify_local_session, run_attended
from bounded_qa_provider_readback import strict_json

# Deliberately absent until independent review of real evidence. A CLI flag,
# owner confirmation or arbitrary file cannot substitute for a reviewed pin.
APPROVAL_SHA256=None
PROJECT="plymigufepnnlzgybpuh"
EDGE="bfit-mixed-workout-qa"
BUNDLE="a56d656dc28efd52aa108727f5a9de3570a4c1a82afb2caf916df5fcada325d9"
BASE_BLOB="d6252127953d040ee28bf1fcec211f5a3cb961ab"

def approved_evidence(raw,pin,now):
    require(digest(pin) and isinstance(raw,bytes) and len(raw)<=16384 and hashlib.sha256(raw).hexdigest()==pin,"reviewed evidence pin required")
    v=strict_json(raw)
    fields={"schema","project","function","bundle","runtimeVersion","custodyEvidence","deploymentEvidence","reviewedAtMs","expiresAtMs","activation","scope"}
    require(isinstance(v,dict) and set(v)==fields and v["schema"]==1,"approval shape")
    require((v["project"],v["function"],v["bundle"],v["scope"])==(PROJECT,EDGE,BUNDLE,"single-disposable-hosted-trial") and v["activation"] is True,"exact approval scope")
    require(type(v["runtimeVersion"]) is int and v["runtimeVersion"]>=1 and all(digest(v[k]) for k in ("custodyEvidence","deploymentEvidence")),"reviewed evidence references")
    start,end=v["reviewedAtMs"],v["expiresAtMs"]
    require(all(integer(x) for x in (now,start,end)) and start<=now<end and 0<end-start<=3600000,"fresh bounded approval")
    return v

def execute(db,api,opener,token,approval_raw,journal,*,confirmed=False):
    """Use only approved caller context; recheck approval against DB clock.
    Does not establish external evidence itself. No automatic retry.
    """
    require(confirmed is True and digest(APPROVAL_SHA256),"reviewed attended approval")
    session,readback=qualify_local_session(db,opener,token,api)
    approval=approved_evidence(approval_raw,APPROVAL_SHA256,readback.now())
    # A short-lived reviewed approval must cover the entire bounded lease.
    def custody(lease):
        now=readback.now()
        return approval["reviewedAtMs"]<=now<approval["expiresAtMs"] and lease.deadline<=approval["expiresAtMs"] and approval["activation"] is True
    require(custody(session.lease),"approval window too short")
    device=str(uuid.uuid4())
    # Fictional observation only: server review does not prove local destination.
    observation=hashlib.sha256(("bfit-fictional-empty-review:"+device).encode()).hexdigest()
    return run_attended(session,readback,api,device,observation,custody,journal,confirmed=True)

def main():
    # No credential or network path can execute while the reviewed pin is absent.
    if APPROVAL_SHA256 is None:
        print("HOLD: independent hosted custody/runtime approval not pinned; no credentials or network",flush=True)
        return 2
    # The future reviewed activation package must pin the exact source and
    # approval bytes, and pass its own full local package integrity gate.
    # Do not activate directly from a mutable checkout.
    print("HOLD: live activation package admission not implemented; no credentials or network",flush=True)
    return 2

if __name__=="__main__":sys.exit(main())
