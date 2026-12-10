"""Read-only backup admission rehearsal, not a backup or recovery authority.
Independent current ledger and minimum generation are trusted inputs, never
derived from the restored candidate. Only local rollback fixtures.
"""
import hmac,json
from psycopg import sql
from .contracts import require
from .provider_identity_candidate import canonical_uuid
from .nine_family_server_preflight import exact,integer,hex_digest
from .initial_nine_link_durable import hash_value
from .history_shadow_rehearsal import ci_only
from .provider_history_erasure_candidate import TABLES

MAX_ACCOUNTS=10000
MAX_BYTES=8*1024*1024

def verify(db,ledger,seal,minimum_generation,now,*,fictional=False):
    ci_only()
    require(fictional is True and db.info.dbname=="bfit_synthetic" and db.info.host in ("127.0.0.1","::1") and db.execute("SELECT current_user AS role").fetchone()["role"]=="bfit_fixture","local recovery operator only")
    require(exact(ledger,("scope","generation","observedAt","fences","erasures")) and ledger["scope"]=="fictional-provider-deletion-ledger-v1" and all(integer(v) for v in (ledger["generation"],ledger["observedAt"],minimum_generation,now)) and ledger["generation"]>=minimum_generation and 0<=now-ledger["observedAt"]<=120 and hex_digest(seal),"current independent ledger required")
    require(all(isinstance(ledger[k],list) and len(ledger[k])<=MAX_ACCOUNTS for k in ("fences","erasures")),"ledger inventory budget")
    require(len(json.dumps(ledger,separators=(",",":"),ensure_ascii=False).encode())<=MAX_BYTES and hmac.compare_digest(hash_value(ledger),seal),"ledger seal mismatch")
    fences=ledger["fences"];erasures=ledger["erasures"]
    for f in fences:
        require(exact(f,("account","identityRevision","consentRevision","epoch")) and canonical_uuid(f["account"]) and all(integer(f[k]) for k in ("identityRevision","consentRevision","epoch")) and f["identityRevision"]>=1,"invalid fence")
    indexed={f["account"]:f for f in fences}
    require(len(indexed)==len(fences) and list(indexed)==sorted(indexed),"duplicate or unordered fences")
    seen=set()
    for e in erasures:
        require(exact(e,("account","identityRevision","consentRevision","epoch","evidenceDigest","counts")) and e["account"] in indexed and e["account"] not in seen and all(e[k]==indexed[e["account"]][k] for k in ("identityRevision","consentRevision","epoch")) and hex_digest(e["evidenceDigest"]) and exact(e["counts"],TABLES) and all(integer(v) for v in e["counts"].values()),"invalid erasure ledger")
        seen.add(e["account"])
    require([e["account"] for e in erasures]==sorted(seen),"unordered erasures")
    # This rehearsal runs in an exclusive offline fixture; real recovery must
    # exclude every live writer before scanning. No repair or destructive action.
    with db.transaction():
        # An erased account must remain fenced even if its receipt and identity
        # are inconsistent. All comparisons run in the exclusive offline fixture.
        actual=db.execute("""SELECT i.account_id::text AS account,i.revision AS "identityRevision",c.revision AS "consentRevision",c.epoch
          FROM bfit_account.identity i LEFT JOIN bfit_training_candidate.consent c USING(account_id)
          WHERE i.lifecycle='deletion-review' ORDER BY i.account_id LIMIT %s""",(MAX_ACCOUNTS+1,)).fetchall()
        require(actual==fences,"deletion fence inventory mismatch")
        for f in fences:
            c=db.execute("SELECT enabled FROM bfit_training_candidate.consent WHERE account_id=%s",(f["account"],)).fetchone()
            require(c==dict(enabled=False),"deletion consent fence missing")
        actual=db.execute("""SELECT account_id::text AS account,identity_revision AS "identityRevision",consent_revision AS "consentRevision",epoch,evidence_digest AS "evidenceDigest",counts
          FROM bfit_training_candidate.erasure_receipt ORDER BY account_id LIMIT %s""",(MAX_ACCOUNTS+1,)).fetchall()
        require(actual==erasures,"erasure receipt inventory mismatch")
        for e in erasures:
            for t in TABLES:
                require(not db.execute(sql.SQL("SELECT 1 FROM bfit_training_candidate.{} WHERE account_id=%s LIMIT 1").format(sql.Identifier(t)),(e["account"],)).fetchone(),"erased history reappeared")
    return dict(status="fictional-deletion-ledger-reconciled",fences=len(fences),erasures=len(erasures),restoreAdmission=False,productionRecoveryVerified=False)
