"""CI-only authenticated admission rehearsal, not a production credential or API.
The issuer's trusted review callback must independently validate native evidence.
The writer's observed envelope must be reconstructed from locked server state.
Consumption belongs to the SAME database transaction as the history write.
"""
import os,json,hmac,hashlib
from .hosted_increment_admission_contract import matches

DOMAIN=b"bfit-fixture-hosted-increment-admission-v1\x00"

def _guard(key):
    if os.environ.get("CI")!="true" or type(key) is not bytes or len(key)!=32:
        raise ValueError("isolated fixture key required")

def _mac(key,envelope):
    return hmac.new(key,DOMAIN+json.dumps(envelope,sort_keys=True,separators=(",",":"),ensure_ascii=True,allow_nan=False).encode("ascii"),hashlib.sha256).hexdigest()

def issue(key,envelope,now,*,review):
    _guard(key)
    if not matches(envelope,envelope,now) or not callable(review):
        raise ValueError("bound review required")
    # Review receives an independent copy. It cannot modify the signed fields.
    e=envelope.copy()
    if review(e.copy()) is not True:
        raise ValueError("independent review required")
    return {"envelope":e,"tag":_mac(key,e)}

def verify(key,ticket,observed,now):
    _guard(key)
    if type(ticket) is not dict or set(ticket)!={"envelope","tag"}:
        return False
    e=ticket["envelope"];tag=ticket["tag"]
    if not matches(e,observed,now) or type(tag) is not str or len(tag)!=64:
        return False
    try:return hmac.compare_digest(_mac(key,e),tag)
    except (TypeError,ValueError):return False

def consume_and_append(db,key,ticket,*,resolve_locked,clock,append):
    """Local PostgreSQL only. Callbacks are trusted fixture adapters.
    Resolve must acquire the common account lock and reconstruct current state.
    No general-purpose production transaction executor.
    """
    _guard(key)
    if db.info.dbname!="bfit_synthetic" or db.info.host not in ("127.0.0.1","::1"):
        raise ValueError("isolated database required")
    if not all(callable(x) for x in (resolve_locked,clock,append)):
        raise ValueError("trusted adapters required")
    with db.transaction():
        observed=resolve_locked(db)
        if not verify(key,ticket,observed,clock()):
            raise ValueError("admission rejected")
        e=ticket["envelope"]
        # Shared fixture ledger; same transaction as the simulated effect.
        row=db.execute("INSERT INTO bfit_admission_fixture.consumed(account,intent,tag) VALUES (%s,%s,%s) ON CONFLICT DO NOTHING RETURNING intent",(e["account"],e["intent"],ticket["tag"])).fetchone()
        if row is None:raise ValueError("admission consumed")
        result=append(db)
        if not verify(key,ticket,resolve_locked(db),clock()):
            raise ValueError("admission changed")
        return result
