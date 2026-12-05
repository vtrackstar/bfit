"""Local, disposable owner review console. No server, network, live writes or credentials.
Run python -m technical.bfit.product_manager --interactive or --demo.
"""
import argparse, json, hmac
from contextlib import closing
from hashlib import sha256
from .product_lifecycle import (MODELS,GATES,NEXT,Terms,Hold,require,canon,integer,sid,
    database,seed,current,report,validate_terms,add,change,accept,resolve)
from .product_impact import COMMON,MODEL_IMPACTS,preview as impact_preview
from .revenue_planning import demo as economics_demo

OPERATIONS={"add","revise","review_ready","simulate_available","pause","resume_review","retire","finalize_retirement"}
TARGETS={"revise":"proposed","review_ready":"review_ready","simulate_available":"simulated_available",
    "pause":"paused","resume_review":"review_ready","retire":"retiring","finalize_retirement":"retired"}
FIELDS={"operation","key","expected_revision","model","terms","reason","gates","obligations_verified"}
def fingerprint(db,key):
    # Bind the preview to the complete local product history and obligations, not just their count.
    h=sha256()
    for q in ("SELECT * FROM product_revisions WHERE product_key=? ORDER BY revision",
              "SELECT * FROM commitments WHERE product_key=? ORDER BY commitment_id",
              "SELECT r.* FROM resolutions r JOIN commitments c USING(commitment_id) WHERE c.product_key=? ORDER BY commitment_id"):
        h.update(canon([dict(x) for x in db.execute(q,(key,))]).encode())
    return h.hexdigest()
def terms_from(raw):
    require(isinstance(raw,dict) and set(raw)=={"label","price_cents","weeks","credits","source_version"},"invalid_terms_fields")
    return Terms(**raw)
def prepare(db,command,*,fictional=False):
    require(fictional is True and isinstance(command,dict) and set(command)==FIELDS,"fictional_command_contract")
    op=command["operation"];key=command["key"];rev=command["expected_revision"]
    require(isinstance(op,str) and op in OPERATIONS and isinstance(key,str) and 1<=len(key)<=120 and integer(rev),"invalid_command")
    require(isinstance(command["reason"],str) and 0<len(command["reason"].strip())<=500,"reason_required")
    require(type(command["obligations_verified"]) is bool,"invalid_obligation_flag")
    gates=command["gates"];require(isinstance(gates,dict) and all(type(v) is bool for v in gates.values()) and set(gates)<=GATES,"invalid_gate_fields")
    blockers=[];diff={};row=current(db,key);t=None
    if op=="add":
        model=command["model"]
        require(rev==0 and row is None and sid(key) and isinstance(model,str) and model in MODELS,"new_key_or_model")
        t=terms_from(command["terms"]);validate_terms(model,t);target="proposed"
        diff={k:{"before":None,"after":v} for k,v in vars(t).items()}
    else:
        require(command["model"] is None and row is not None and rev==row["revision"],"stale_or_unknown_revision")
        model=row["model"];target=TARGETS[op];before=Terms(**json.loads(row["terms_json"]))
        if op=="revise":
            t=terms_from(command["terms"])
            d=impact_preview(db,key,rev,operation="revise",proposed_terms=t,fictional=True)
            diff=d["differences"]
        else:
            require(command["terms"] is None and target in NEXT[row["state"]],"invalid_transition")
            if op in ("pause","resume_review","retire","finalize_retirement"):
                d=impact_preview(db,key,rev,operation=op,fictional=True);blockers+=d["blockers"]
        if target in ("review_ready","simulated_available") and (set(gates)!=GATES or not all(gates.values())):
            blockers.append("missing_fixture_gates")
        if target=="simulated_available" and not MODELS[model][3]:blockers.append("adapter_not_implemented")
        if target=="retired" and command["obligations_verified"] is not True:blockers.append("obligations_not_verified")
    # A blocked preview is useful to the operator, but is never applicable.
    r=dict(environment="synthetic",command=json.loads(canon(command)),source_fingerprint=fingerprint(db,key),
        model=model,target_state=target,differences=diff,affected_systems=list(dict.fromkeys(COMMON+MODEL_IMPACTS[model])),
        blockers=blockers,production_enabled=False,sales_enabled=False,auto_action=False)
    return r|{"preview_digest":sha256(canon(r).encode()).hexdigest()}
def apply(db,command,preview_digest,*,fictional=False):
    require(fictional is True and isinstance(preview_digest,str),"confirmation_required")
    p=prepare(db,command,fictional=True)
    require(hmac.compare_digest(p["preview_digest"],preview_digest),"stale_or_changed_preview")
    require(not p["blockers"],"preview_blocked")
    c=p["command"];key=c["key"]
    if c["operation"]=="add":
        return add(db,key,c["model"],terms_from(c["terms"]),reason=c["reason"],fictional=True)
    return change(db,key,c["expected_revision"],state=p["target_state"],
        terms=terms_from(c["terms"]) if c["operation"]=="revise" else None,gates=c["gates"],reason=c["reason"],
        obligations_verified=c["obligations_verified"],fictional=True)
def command(operation,key,revision,*,model=None,terms=None,reason="fictional demonstration",gates=None,verified=False):
    return dict(operation=operation,key=key,expected_revision=revision,model=model,terms=vars(terms) if terms else None,
        reason=reason,gates=gates or {},obligations_verified=verified)
def show(obj):print(json.dumps(obj,indent=2))
def demo():
    with closing(database()) as db:
        seed(db)
        c=command("add","SYN-template",0,model="digital_download",terms=Terms("Fictional template",1900))
        p=prepare(db,c,fictional=True);a=apply(db,c,p["preview_digest"],fictional=True)
        c2=command("review_ready","SYN-template",1,gates={k:True for k in GATES})
        p2=prepare(db,c2,fictional=True);apply(db,c2,p2["preview_digest"],fictional=True)
        blocked=prepare(db,command("simulate_available","SYN-template",2,gates={k:True for k in GATES}),fictional=True)
        return dict(preview=p,result=a,unsupported_activation=blocked,registry=report(db),economics=economics_demo())
def interactive():
    print("BFit synthetic product console — local session only; no real data. Changes disappear on exit.")
    with closing(database()) as db:
        seed(db)
        while True:
            try:
                choice=input("\n1 List products | 2 Add | 3 Revise | 4 Review/availability/pause/retire | 5 Compare fictional revenue mixes | 0 Exit\nChoose: ").strip()
                if choice=="0":return
                if choice=="1":
                    for r in report(db)["products"]:
                        print(r["product_key"],"|",r["state"],"| revision",r["revision"],"|",r["terms"]["price_cents"],"cents")
                    continue
                if choice=="5":show(economics_demo());continue
                if choice not in ("2","3","4"):print("Choose a listed option.");continue
                key=input("Product key (new keys must start SYN-): ").strip();r=current(db,key)
                if choice=="2":
                    print("Models:",", ".join(MODELS));model=input("Model: ").strip();op="add";rev=0
                else:
                    require(r is not None,"unknown_product");model=r["model"];rev=r["revision"]
                    op="revise" if choice=="3" else input("Operation (review_ready/simulate_available/pause/resume_review/retire/finalize_retirement): ").strip()
                    require(op in OPERATIONS-{"add","revise"} or choice=="3","unknown_operation")
                terms=None
                if choice in ("2","3"):
                    label=input("Fictional label: ");price=None if model in ("affiliate","licensing") else int(input("Price in integer cents: "))
                    weeks=int(input("Program weeks: ")) if model=="individual_program" else None
                    credits=int(input("Pack credits: ")) if model=="video_pack" else None
                    terms=Terms(label,price,weeks,credits,input("Fictional source version: "))
                gates={}
                if op in ("review_ready","simulate_available","resume_review"):
                    print("Fictional test flags only; this does not verify real approvals.")
                    gates={g:input("Fixture "+g+" passed? (yes/no): ").strip()=="yes" for g in sorted(GATES)}
                verified=op=="finalize_retirement" and input("All fictional obligations independently reconciled? (yes/no): ").strip()=="yes"
                c=command(op,key,rev,model=model if op=="add" else None,terms=terms,reason=input("Fictional reason: "),gates=gates,verified=verified)
                p=prepare(db,c,fictional=True);show(p)
                if not p["blockers"] and input("Apply to disposable fixture only? Type APPLY: ").strip()=="APPLY":
                    show(apply(db,c,p["preview_digest"],fictional=True))
                else:print("No changes applied.")
            except (EOFError,KeyboardInterrupt):print("\nSession closed.");return
            except (Hold,ValueError):print("Held: invalid or unverified fictional change. No action taken.")
def main():
    p=argparse.ArgumentParser(description=__doc__);g=p.add_mutually_exclusive_group(required=True)
    g.add_argument("--interactive",action="store_true");g.add_argument("--demo",action="store_true")
    a=p.parse_args()
    if a.interactive:interactive()
    else:show(demo())
if __name__=="__main__":main()
