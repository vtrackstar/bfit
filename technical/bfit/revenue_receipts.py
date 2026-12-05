"""Offline fixture receipt reconciliation against historical accepted terms, not today's price."""
from dataclasses import dataclass,asdict
from contextlib import closing
from datetime import date
from .product_lifecycle import sid,integer,Hold,require
from .revenue_planning import BASIS
import json

# Only the existing three lifecycle commitment models have accepted-term fixtures.
# Prospective streams need their own independent provider/contract/entitlement evidence.
@dataclass(frozen=True)
class Receipt:
    event_id:str
    payment_ref:str
    commitment_id:str
    revision:int
    period:str|None # monthly invoice period, absent for one-time
    gross_cents:int
    refunds_cents:int
    fees_cents:int|None

def reconcile(db,rows,manifest,*,schema_version="fixture-receipts-v1",fictional=False):
    require(fictional is True and schema_version=="fixture-receipts-v1","schema_or_environment")
    require(isinstance(rows,(list,tuple)) and len(rows)<=10000,"batch_limit")
    event_ids=set();refs=set();charges=set();out=[]
    for r in rows:
        require(isinstance(r,Receipt) and all(sid(x) for x in (r.event_id,r.payment_ref,r.commitment_id)) and integer(r.revision,1),"invalid_identity")
        require(r.event_id not in event_ids and r.payment_ref not in refs,"duplicate_receipt")
        event_ids.add(r.event_id);refs.add(r.payment_ref)
        c=db.execute("""SELECT c.*,p.model,p.terms_json FROM commitments c
            JOIN product_revisions p USING(product_key,revision) WHERE c.commitment_id=?""",(r.commitment_id,)).fetchone()
        require(c is not None and c["revision"]==r.revision and c["locked_terms_json"]==c["terms_json"],"unverified_historical_quote")
        require(c["model"] in ("individual_program","video_pack","individual_coaching"),"unsupported_receipt_model")
        terms=json.loads(c["locked_terms_json"])
        if c["model"]=="individual_coaching":
            try:valid=isinstance(r.period,str) and date.fromisoformat(r.period+"-01").strftime("%Y-%m")==r.period
            except ValueError:valid=False
            require(valid,"invoice_period_required")
        else:require(r.period is None,"one_time_period_not_allowed")
        key=(r.commitment_id,r.period)
        require(key not in charges,"duplicate_commitment_charge");charges.add(key)
        require(integer(r.gross_cents,1) and r.gross_cents==terms["price_cents"]*c["units"] and integer(r.refunds_cents) and r.refunds_cents<=r.gross_cents and (r.fees_cents is None or integer(r.fees_cents)),"amount_or_quote_mismatch")
        out.append(dict(asdict(r),product_key=c["product_key"],model=c["model"],locked_price_cents=terms["price_cents"],
            net_cents=None if r.fees_cents is None else r.gross_cents-r.refunds_cents-r.fees_cents))
    totals=dict(count=len(out),gross_cents=sum(r["gross_cents"] for r in out),refunds_cents=sum(r["refunds_cents"] for r in out),
        known_fee_cents=sum(r["fees_cents"] for r in out if r["fees_cents"] is not None),unknown_fees=sum(r["fees_cents"] is None for r in out))
    require(isinstance(manifest,dict) and all(integer(v) for v in manifest.values()) and manifest==totals,"manifest_mismatch")
    known=sum(r["net_cents"] for r in out if r["net_cents"] is not None)
    return dict(environment="synthetic",status="historical_fixture_receipts_reconciled",manifest=totals,
        known_net_cents=known,complete_net_cents=known if not totals["unknown_fees"] else None,rows=out,
        actual_metrics=None,auto_action=False)
