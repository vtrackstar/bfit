"""Independent deletion-ledger admission for an offline synthetic restore.
No repair, data retrieval, hosted connection or production restore admission.
A real external ledger and exclusive recovery environment remain required.
"""
import hashlib,hmac,json
from .contracts import require
from .history_shadow_rehearsal import ci_only
from .nine_family_server_preflight import exact,integer,hex_digest
from .provider_identity_candidate import canonical_uuid

P="bfit_private_fence_fixture"
ROLE="bfit_fixture_backup_review"
MAX=10000
DOMAIN=b"bfit-fixture-independent-erasure-ledger-v1\x00"
COUNTS=("restore_review","event","anchor")

def canonical(ledger):
    return json.dumps(ledger,sort_keys=True,separators=(",",":"),ensure_ascii=True,allow_nan=False).encode("ascii")

def reconcile(db,ledger,tag,*,key,minimum_generation):
    ci_only()
    require(db.info.dbname=="bfit_synthetic" and db.info.host in ("127.0.0.1","::1"),"local recovery only")
    require(db.execute("SELECT current_user AS role").fetchone()["role"]==ROLE,"restricted backup reviewer required")
    require(type(key) is bytes and len(key)==32 and hex_digest(tag) and integer(minimum_generation),"independent trust required")
    require(exact(ledger,("scope","generation","issuedAt","expiresAt","fences","erasures")) and ledger["scope"]=="fictional-private-deletion-ledger-v1" and all(integer(ledger[k]) for k in ("generation","issuedAt","expiresAt")) and ledger["generation"]>=minimum_generation,"ledger generation invalid")
    require(all(type(ledger[k]) is list and len(ledger[k])<=MAX for k in ("fences","erasures")),"ledger inventory limit")
    raw=canonical(ledger)
    require(len(raw)<=8388608 and hmac.compare_digest(hmac.new(key,DOMAIN+raw,hashlib.sha256).hexdigest(),tag),"ledger signature mismatch")
    # Review only the exact signed bytes, not the caller-owned object.
    # Database reads can yield to a concurrently changing input; its
    # signature cannot authorize a different deletion inventory.
    ledger=json.loads(raw)
    require(exact(ledger,("scope","generation","issuedAt","expiresAt","fences","erasures")) and ledger["scope"]=="fictional-private-deletion-ledger-v1" and all(integer(ledger[k]) for k in ("generation","issuedAt","expiresAt")) and ledger["generation"]>=minimum_generation,"signed ledger generation invalid")
    require(all(type(ledger[k]) is list and len(ledger[k])<=MAX for k in ("fences","erasures")),"signed ledger inventory limit")
    require(0<ledger["expiresAt"]-ledger["issuedAt"]<=120000,"ledger lifetime invalid")
    def fresh():
        now=db.execute("SELECT floor(extract(epoch from clock_timestamp())*1000)::bigint t").fetchone()["t"]
        require(ledger["issuedAt"]<=now<ledger["expiresAt"],"ledger expired or future")
        return now
    started=fresh()
    fences=ledger["fences"];erasures=ledger["erasures"]
    for f in fences:
        require(exact(f,("account","identityRevision","consentRevision","epoch")) and canonical_uuid(f["account"]) and all(integer(f[k]) for k in ("identityRevision","consentRevision","epoch")) and f["identityRevision"]>=1 and f["epoch"]>=1,"invalid fence")
    index={f["account"]:f for f in fences}
    require(len(index)==len(fences) and list(index)==sorted(index),"fence order or duplicate")
    seen=set()
    for e in erasures:
        require(exact(e,("account","identityRevision","consentRevision","epoch","reviewDigest","counts")) and e["account"] in index and e["account"] not in seen and all(e[k]==index[e["account"]][k] for k in ("identityRevision","consentRevision","epoch")) and hex_digest(e["reviewDigest"]) and exact(e["counts"],COUNTS) and all(integer(v) for v in e["counts"].values()),"invalid receipt")
        seen.add(e["account"])
    require([e["account"] for e in erasures]==sorted(seen),"receipt order")
    # This function is deliberately not callable in a live recovery process.
    # The harness must hold the disposable database offline; no writer races.
    with db.transaction():
        actual=db.execute('SELECT account_id::text AS account,identity_revision AS "identityRevision",consent_revision AS "consentRevision",epoch FROM '+P+'.account_state WHERE lifecycle=\'deletion-review\' ORDER BY account_id LIMIT %s',(MAX+1,)).fetchall()
        require(actual==fences,"deletion fence mismatch")
        actual=db.execute('SELECT account_id::text AS account,identity_revision AS "identityRevision",consent_revision AS "consentRevision",epoch,review_digest AS "reviewDigest",counts FROM '+P+'.erasure_receipt ORDER BY account_id LIMIT %s',(MAX+1,)).fetchall()
        require(actual==erasures,"erasure receipt mismatch")
        for f in fences:
            a=f["account"]
            state=db.execute("SELECT consent_enabled,generation,revision,digest FROM "+P+".account_state WHERE account_id=%s",(a,)).fetchone()
            require(state is not None and state["consent_enabled"] is False,"consent fence absent")
            if a in seen:
                require(state==dict(consent_enabled=False,generation=1,revision=0,digest="0"*64),"erasure tombstone mismatch")
                for t in COUNTS:
                    require(db.execute("SELECT 1 FROM "+P+"."+t+" WHERE account_id=%s LIMIT 1",(a,)).fetchone() is None,"erased records reappeared")
        require(fresh()>=started,"clock moved backwards")
    return dict(status="fixture-backup-reconciled",fences=len(fences),erasures=len(erasures),restoreAdmission=False,productionRecoveryVerified=False)
