"""Strict fictional full-snapshot adapters. No network or actual source access."""
import json
from hashlib import sha256
from technical.bfit.ingestion import fictional_id,number
from technical.bfit.portfolio import inventory

FIELDS={
 "orders":("order_id","service_key","payment_ref","gross_cents","refund_cents","fee_cents"),
 "subscriptions":("subscription_id","service_key","locked_monthly_cents","status"),
 "invoices":("invoice_id","subscription_id","payment_ref","gross_cents","refund_cents","fee_cents"),
 "credit_events":("event_id","order_id","sequence","kind","units"),
 "marketing":("campaign_id","qualified","minutes","spend_cents"),
 "training":("case_id","plan_version","order_id","planned_minutes","actual_minutes"),
 "expenses":("expense_id","category","cents")
}
KEYS={k:(v[0],) for k,v in FIELDS.items()}
KEYS["training"]=("case_id","plan_version")
class Hold(ValueError):pass
def require(ok,code):
    if not ok:raise Hold(code)
def manifest(data):
    receipts=data["orders"]+data["invoices"]
    return dict(counts={k:len(data[k]) for k in FIELDS},gross_cents=sum(r["gross_cents"] for r in receipts),
        refunds_cents=sum(r["refund_cents"] for r in receipts),known_fee_cents=sum(r["fee_cents"] for r in receipts if r["fee_cents"] is not None),
        unknown_fees=sum(r["fee_cents"] is None for r in receipts),expense_cents=sum(r["cents"] for r in data["expenses"]),
        marketing_known_spend_cents=sum(r["spend_cents"] for r in data["marketing"] if r["spend_cents"] is not None))
def validate(b):
    require(isinstance(b,dict) and set(b)=={"environment","schema","revision","records","manifest"},"schema")
    require(b["environment"]=="synthetic" and b["schema"]=="bfit-snapshot-v2" and number(b["revision"],1),"environment_or_revision")
    d=b["records"];require(isinstance(d,dict) and set(d)==set(FIELDS),"record_groups")
    inv=inventory()
    for k,fields in FIELDS.items():
        require(isinstance(d[k],list) and len(d[k])<=10000,"batch_limit")
        seen=set()
        for r in d[k]:
            require(isinstance(r,dict) and set(r)==set(fields),"field_contract")
            for f in KEYS[k]:require(fictional_id(r[f]),"fictional_id")
            identity=tuple(r[f] for f in KEYS[k]);require(identity not in seen,"duplicate_record");seen.add(identity)
    orders={r["order_id"]:r for r in d["orders"]};subs={r["subscription_id"]:r for r in d["subscriptions"]}
    payments=set()
    for r in d["orders"]+d["invoices"]:
        require(fictional_id(r["payment_ref"]) and r["payment_ref"] not in payments,"duplicate_payment")
        payments.add(r["payment_ref"])
        require(number(r["gross_cents"],1) and number(r["refund_cents"]) and r["refund_cents"]<=r["gross_cents"] and (r["fee_cents"] is None or number(r["fee_cents"])),"money")
    for r in d["orders"]:
        k=r["service_key"];require(isinstance(k,str) and k in inv and inv[k]["billing"]=="one_time","one_time_service")
        # This version only imports fixture purchases at current catalog prices.
        require(r["gross_cents"]==inv[k]["price_cents"],"quote_mismatch")
    for r in d["subscriptions"]:
        k=r["service_key"];require(isinstance(k,str) and k in inv and inv[k]["billing"]=="monthly" and number(r["locked_monthly_cents"],1) and r["status"] in ("active","ended","paused"),"subscription")
    for r in d["invoices"]:
        k=r["subscription_id"];require(fictional_id(k) and k in subs and r["gross_cents"]==subs[k]["locked_monthly_cents"],"invoice_or_locked_rate")
    event_groups={}
    for r in d["credit_events"]:
        k=r["order_id"];require(fictional_id(k) and k in orders and inv[orders[k]["service_key"]]["family"]=="video","credit_order")
        require(number(r["sequence"],1) and number(r["units"],1) and r["kind"] in ("reserve","release","consume"),"credit_event")
        event_groups.setdefault(k,[]).append(r)
    for k,events in event_groups.items():
        available=inv[orders[k]["service_key"]]["credits"];reserved=0
        require(orders[k]["refund_cents"]==0,"refunded_credit_review")
        for seq,r in enumerate(sorted(events,key=lambda r:r["sequence"]),1):
            require(r["sequence"]==seq,"credit_sequence")
            u=r["units"]
            if r["kind"]=="reserve":require(u<=available,"credit_overreserve");available-=u;reserved+=u
            else:
                require(u<=reserved,"credit_not_reserved");reserved-=u
                if r["kind"]=="release":available+=u
    for r in d["marketing"]:
        require(number(r["qualified"]) and number(r["minutes"]) and (r["spend_cents"] is None or number(r["spend_cents"])),"marketing")
    for r in d["training"]:
        k=r["order_id"];require(fictional_id(k) and k in orders and inv[orders[k]["service_key"]]["family"]=="program" and number(r["planned_minutes"]) and (r["actual_minutes"] is None or number(r["actual_minutes"])),"training")
    for r in d["expenses"]:
        require(r["category"] in ("software","insurance","admin","other") and number(r["cents"]),"expense")
    m=manifest(d);given=b["manifest"]
    require(isinstance(given,dict) and json.dumps(given,sort_keys=True)==json.dumps(m,sort_keys=True),"manifest")
    canonical={k:sorted(d[k],key=lambda r:tuple(r[f] for f in KEYS[k])) for k in FIELDS}
    digest=sha256(json.dumps(b|{"records":canonical},sort_keys=True,separators=(",",":")).encode()).hexdigest()
    return canonical,digest,m

def fixture(revision=1):
    d=dict(orders=[dict(order_id="SYN-p",service_key="program:mobility",payment_ref="SYN-pay-p",gross_cents=3999,refund_cents=0,fee_cents=None),
        dict(order_id="SYN-v",service_key="video:video-exercise-3",payment_ref="SYN-pay-v",gross_cents=8000,refund_cents=0,fee_cents=250)],
        subscriptions=[dict(subscription_id="SYN-sub",service_key="coaching:S10",locked_monthly_cents=19900,status="active")],
        invoices=[dict(invoice_id="SYN-inv",subscription_id="SYN-sub",payment_ref="SYN-pay-inv",gross_cents=19900,refund_cents=0,fee_cents=600)],
        credit_events=[dict(event_id="SYN-e1",order_id="SYN-v",sequence=1,kind="reserve",units=2),dict(event_id="SYN-e2",order_id="SYN-v",sequence=2,kind="consume",units=1)],
        marketing=[dict(campaign_id="SYN-camp",qualified=10,minutes=20,spend_cents=None)],
        training=[dict(case_id="SYN-case",plan_version="SYN-v1",order_id="SYN-p",planned_minutes=30,actual_minutes=None)],
        expenses=[dict(expense_id="SYN-exp",category="software",cents=1000)])
    return dict(environment="synthetic",schema="bfit-snapshot-v2",revision=revision,records=d,manifest=manifest(d))
