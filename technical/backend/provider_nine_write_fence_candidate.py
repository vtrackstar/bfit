"""Bind the existing nine-family transaction to the provider-account model.

Local PostgreSQL only; injected fictional signature verification. No hosted
role grants or customer authority. The same locked check runs at preflight
and immediately before the existing writer commits. Consent defaults to deny.
The mapped account (not email or browser account selector) is the durable
scope. Synthetic storage IDs are deliberately not a production data format.
"""
from psycopg.pq import TransactionStatus
from .provider_identity_candidate import verify_provider_proof,canonical_uuid
from .contracts import Hold

SQL="""SELECT i.account_id::text AS account,i.revision AS identity_revision,
        c.revision AS consent_revision,c.epoch AS epoch,
        floor(extract(epoch FROM clock_timestamp()))::bigint AS now
    FROM auth.sessions s JOIN auth.users u ON u.id=s.user_id
    JOIN bfit_account.identity i ON i.auth_subject=u.id
    JOIN bfit_training_candidate.consent c ON c.account_id=i.account_id
    WHERE s.id=%s::uuid AND s.user_id=%s::uuid
      AND (s.not_after IS NULL OR s.not_after>clock_timestamp())
      AND u.email_confirmed_at IS NOT NULL AND u.is_anonymous IS FALSE
      AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp())
      AND i.lifecycle='active' AND c.enabled IS TRUE
    FOR SHARE OF s,u,i,c"""
def require(v):
    if not v:raise Hold("provider account or consent changed")
def locked(db,p,max_age):
    require(db.info.dbname=="bfit_synthetic" and db.info.host in ("127.0.0.1","::1") and db.info.transaction_status==TransactionStatus.INTRANS)
    rows=db.execute(SQL,(p["session_id"],p["sub"])).fetchall()
    require(len(rows)==1)
    row=dict(rows[0])
    t=row.pop("now")
    require(type(t) is int and p["iat"]<=t<p["exp"] and t-p["iat"]<=max_age)
    require(canonical_uuid(row["account"]) and row["account"]!=p["sub"] and all(type(row[k]) is int and 1<=row[k]<=9007199254740991 for k in ("identity_revision","consent_revision","epoch")))
    return row
def prepare_nine_session(db,token,config,verify,now,*,explicit=False,fictional=False):
    """Trusted server preflight, not an HTTP endpoint or a new enrollment.
    Call inside an isolated transaction; never accept a requested account ID.
    Returns a fixed scope and guard compatible with existing local writers.
    """
    require(fictional is True and explicit is True)
    p=verify_provider_proof(token,config,verify,now,fictional=True)
    require(p is not None)
    p=dict(p);age=config["maxAgeSeconds"];initial=locked(db,p,age)
    account=initial["account"].replace("-","")
    identity={"tenant":"fixture-account-"+account,"subject":"fixture-owner-"+account,"epoch":initial["epoch"],"verified":True,"fresh":True,"sessionActive":True}
    def guard(tx):
        # Read actual locked rows, not a cached browser consent assertion.
        require(locked(tx,p,age)==initial)
        return dict(identity)
    return dict(identity),guard
