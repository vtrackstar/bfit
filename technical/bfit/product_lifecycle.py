"""Disposable, synthetic-only product/revenue lifecycle. No sales or provider actions."""
from dataclasses import asdict,dataclass
from hashlib import sha256
from contextlib import closing
import json,re,sqlite3
from .core import ROOT
from .portfolio import inventory

# Model describes billing, fulfillment and workload separately; new adapters require implementation.
MODELS={
 "individual_program":("one_time","manual_program","per_order",True),
 "video_pack":("one_time","manual_credit","per_credit",True),
 "individual_coaching":("monthly","manual_coaching","per_client_week",True),
 "digital_download":("one_time","digital_access","per_order_plus_maintenance",False),
 "course":("one_time","course_access","per_order_plus_maintenance",False),
 "membership":("monthly","member_access","per_member_week_plus_maintenance",False),
 "affiliate":("commission","external_referral","per_conversion_plus_maintenance",False),
 "licensing":("contract","licensed_access","per_contract_plus_maintenance",False),
 "group_coaching":("monthly","group_delivery","per_group_plus_member",False),
}
FAMILY_MODEL={"program":"individual_program","video":"video_pack","coaching":"individual_coaching"}
NEXT={
 "proposed":{"review_ready","retiring"},"review_ready":{"simulated_available","proposed","retiring"},
 "simulated_available":{"paused","retiring"},"paused":{"review_ready","retiring"},
 "retiring":{"retired"},"retired":set()
}
GATES={"scope","safety","terms","payment","delivery","capacity","privacy","failure_tests","history"}
class Hold(ValueError):pass
def require(ok,code):
    if not ok:raise Hold(code)
def canon(x):return json.dumps(x,sort_keys=True,separators=(",",":"),allow_nan=False)
def integer(x,minimum=0):return type(x) is int and minimum<=x<=10**9
def sid(x):return isinstance(x,str) and re.fullmatch(r"SYN-[A-Za-z0-9-]{1,80}",x) is not None
def database():
    db=sqlite3.connect(":memory:")
    db.row_factory=sqlite3.Row
    db.executescript((ROOT/"technical/sql/015_product_lifecycle.sql").read_text())
    return db
@dataclass(frozen=True)
class Terms:
    label:str
    price_cents:int|None
    weeks:int|None=None
    credits:int|None=None
    source_version:str="fictional-v1"
def validate_terms(model,t):
    require(isinstance(model,str) and model in MODELS and isinstance(t,Terms),"unknown_model_or_terms")
    require(isinstance(t.label,str) and 0<len(t.label.strip())<=120 and isinstance(t.source_version,str) and 0<len(t.source_version)<=120,"invalid_terms")
    require(t.price_cents is None if model in ("affiliate","licensing") else integer(t.price_cents,1),"invalid_price")
    require(integer(t.weeks,1) if model=="individual_program" else t.weeks is None,"invalid_duration")
    require(integer(t.credits,1) if model=="video_pack" else t.credits is None,"invalid_credits")
def current(db,key):
    r=db.execute("SELECT * FROM product_revisions WHERE product_key=? ORDER BY revision DESC LIMIT 1",(key,)).fetchone()
    return dict(r) if r else None
def write(db,key,rev,model,state,t,reason):
    validate_terms(model,t)
    require(isinstance(reason,str) and 0<len(reason.strip())<=500,"reason_required")
    payload=dict(product_key=key,revision=rev,model=model,state=state,terms=asdict(t),reason=reason)
    digest=sha256(canon(payload).encode()).hexdigest()
    db.execute("INSERT INTO product_revisions VALUES(?,?,?,?,?,?,?)",(key,rev,model,state,canon(asdict(t)),reason,digest))
    return payload|{"digest":digest,"sales_enabled":False,"auto_action":False}
def seed(db):
    # Projection of existing catalogs, not a replacement authority or a real product approval.
    with db:
        for key,r in inventory().items():
            require(current(db,key) is None,"already_seeded")
            write(db,key,1,FAMILY_MODEL[r["family"]],"proposed",
                  Terms(r["product_key"],r["price_cents"],r["weeks"],r["credits"],r.get("catalog_version") or r.get("source_version") or "planning-snapshot"),"existing catalog projection only")
def add(db,key,model,terms,*,reason,fictional=False):
    require(fictional is True and sid(key),"fictional_new_key_required")
    with db:
        require(current(db,key) is None,"duplicate_product")
        return write(db,key,1,model,"proposed",terms,reason)
def open_commitments(db,key):
    return db.execute("SELECT COUNT(*) FROM commitments c LEFT JOIN resolutions r USING(commitment_id) WHERE c.product_key=? AND r.commitment_id IS NULL",(key,)).fetchone()[0]
def change(db,key,expected_revision,*,state=None,terms=None,gates=None,reason,fictional=False,obligations_verified=False):
    require(fictional is True and integer(expected_revision,1),"fictional_revision_required")
    # Single writer in-memory fixture; production must use row lock/transactional compare-and-swap.
    with db:
        r=current(db,key)
        require(r is not None and r["revision"]==expected_revision,"stale_or_unknown_revision")
        old=Terms(**json.loads(r["terms_json"]))
        require(state is None or isinstance(state,str),"invalid_state")
        target=state if state is not None else r["state"]
        if terms is not None:
            require(r["state"] in ("proposed","review_ready","simulated_available","paused") and target=="proposed","revisions_require_new_review")
            require(terms!=old,"no_terms_change")
        else:
            require(target in NEXT[r["state"]],"invalid_transition")
            terms=old
        if target in ("review_ready","simulated_available"):
            require(isinstance(gates,dict) and set(gates)==GATES and all(v is True for v in gates.values()),"missing_fixture_gates")
        if target=="simulated_available":
            require(MODELS[r["model"]][3],"adapter_not_implemented")
        if target=="retired":
            require(obligations_verified is True and open_commitments(db,key)==0,"outstanding_obligations")
        return write(db,key,expected_revision+1,r["model"],target,terms,reason)
def accept(db,key,expected_revision,commitment_id,units=1,*,fictional=False):
    require(fictional is True and sid(commitment_id) and integer(units,1) and integer(expected_revision,1),"invalid_fictional_commitment")
    with db:
        r=current(db,key)
        require(r is not None and r["revision"]==expected_revision and r["state"]=="simulated_available","not_available_or_stale")
        require(db.execute("SELECT 1 FROM commitments WHERE commitment_id=?",(commitment_id,)).fetchone() is None,"duplicate_commitment")
        db.execute("INSERT INTO commitments VALUES(?,?,?,?,?)",(commitment_id,key,expected_revision,units,r["terms_json"]))
    return {"status":"fictional_commitment_only","auto_action":False}
def resolve(db,commitment_id,disposition,evidence_ref,*,fictional=False,verified=False):
    require(fictional is True and verified is True and sid(commitment_id) and sid(evidence_ref),"resolution_evidence_required")
    with db:
        r=db.execute("SELECT p.model FROM commitments c JOIN product_revisions p USING(product_key,revision) WHERE c.commitment_id=?",(commitment_id,)).fetchone()
        require(r is not None and db.execute("SELECT 1 FROM resolutions WHERE commitment_id=?",(commitment_id,)).fetchone() is None,"unknown_or_resolved_commitment")
        allowed={"individual_program":{"fulfilled","refunded","released"},"video_pack":{"fulfilled","refunded","released"},"individual_coaching":{"contract_ended","refunded","released"}}
        require(disposition in allowed.get(r["model"],set()),"invalid_resolution")
        db.execute("INSERT INTO resolutions VALUES(?,?,?)",(commitment_id,disposition,evidence_ref))
def report(db):
    rows=[dict(r) for r in db.execute("SELECT p.* FROM product_revisions p JOIN (SELECT product_key,MAX(revision) revision FROM product_revisions GROUP BY product_key) q USING(product_key,revision) ORDER BY p.product_key")]
    for r in rows:
        r["terms"]=json.loads(r.pop("terms_json"))
        r["open_commitments"]=open_commitments(db,r["product_key"])
        r["sales_enabled"]=False
        r["adapter_fixture_available"]=MODELS[r["model"]][3]
    return {"environment":"synthetic","products":rows,"production_enabled":False,"auto_action":False}
def demo():
    with closing(database()) as db:
        seed(db)
        add(db,"SYN-download","digital_download",Terms("Fictional template",1900),reason="test new revenue category",fictional=True)
        return {"registry":report(db),"revenue_models":{k:{"billing":v[0],"fulfillment":v[1],"workload":v[2],"fixture_adapter":v[3]} for k,v in MODELS.items()}}
if __name__=="__main__":print(json.dumps(demo(),indent=2))
