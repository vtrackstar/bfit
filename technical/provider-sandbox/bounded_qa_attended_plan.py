"""Pinned fictional plan reader. No credential handling or provider calls."""
import hashlib
from pathlib import Path
from bounded_qa_operator_core import require,BATCH
from bounded_qa_mutation_transport import command_seal
from bounded_qa_provider_readback import strict_json
PLAN_BLOB="ef1f9abebcb103b447bbfedb641528a51124c0cf"
def load_plan(path=None):
    path=Path(path) if path is not None else Path(__file__).with_name("attended-qa-fictional-plan.json")
    raw=path.read_bytes()
    require(len(raw)<16384 and hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\0"+raw).hexdigest()==PLAN_BLOB,"fictional plan integrity")
    v=strict_json(raw)
    require(isinstance(v,dict) and set(v)=={"transition","append"},"plan scope")
    plans={}
    for op,p in v.items():
        require(isinstance(p,list) and len(p)==2 and BATCH.fullmatch(p[0]),"plan shape")
        plans[op]=(p[0],p[1])
    require(plans["transition"][0]!=plans["append"][0],"distinct plans")
    return plans,{op:command_seal(p[1]) for op,p in plans.items()}
