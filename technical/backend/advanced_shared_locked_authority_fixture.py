"""CI-only shared writer fence. Reuses the single mixed-history writer and
head in advanced_shared_pg17_fixture. Synthetic sessions/keys, NOT hosted auth.
No separate training table, public endpoint, or release authority."""
import hashlib,hmac,json,os,secrets
from .nine_family_server_preflight import raw_digest
from .advanced_shared_admission_fixture import PIN

DOMAIN=b"bfit-fixture-mixed-batch-admission-v1\x00"
def mac(key,body):
    return hmac.new(key,DOMAIN+json.dumps(body,sort_keys=True,separators=(",",":"),ensure_ascii=True,allow_nan=False).encode("ascii"),hashlib.sha256).hexdigest()
def qualify_locked(db,anchor,events,state,rival,*,head,append_batch,count,receipts):
    if os.environ.get("CI")!="true" or os.environ.get("BFIT_ADVANCED_PG17")!="1" or db.info.dbname!="bfit_synthetic" or db.info.host not in ("127.0.0.1","::1"):raise ValueError("isolated only")
    scope=anchor["scope"]; key=secrets.token_bytes(32); batch="fixture-mixed-authorized"
    digests=[raw_digest(e) for e in events]
    now=lambda:db.execute("SELECT floor(extract(epoch from clock_timestamp())*1000)::bigint").fetchone()[0]
    with db.transaction(force_rollback=True):
        db.execute("CREATE TEMP TABLE mixed_authority (tenant text,subject text,session_id text NOT NULL,identity_revision bigint NOT NULL,consent_revision bigint NOT NULL,epoch bigint NOT NULL,active boolean NOT NULL,consent boolean NOT NULL,safety_clear boolean NOT NULL,session_until bigint NOT NULL,PRIMARY KEY(tenant,subject))")
        db.execute("CREATE TEMP TABLE mixed_key (kid text PRIMARY KEY,material bytea NOT NULL,revoked boolean NOT NULL,verify_until bigint NOT NULL)")
        stamp=now()
        db.execute("INSERT INTO mixed_key VALUES ('fixture-append',%s,false,%s)",(key,stamp+120000))
        for s in (scope,rival["scope"]):
            db.execute("INSERT INTO mixed_authority VALUES (%s,%s,%s,1,1,1,true,true,true,%s)",(s["tenant"],s["subject"],"fixture-session-"+s["subject"],stamp+120000))
        def context(s,items,batch_id,issued,expires,*,lock=False):
            row=db.execute("SELECT session_id,identity_revision,consent_revision,epoch,active,consent,safety_clear,session_until FROM mixed_authority WHERE tenant=%s AND subject=%s"+(" FOR UPDATE" if lock else ""),(s["tenant"],s["subject"])).fetchone()
            a=head(s,lock)
            if row is None or row[4:7]!=(True,True,True) or row[3]!=s["epoch"] or row[7]<=now():raise ValueError("account authority held")
            return dict(scope=s,session=row[0],identityRevision=row[1],consentRevision=row[2],generation=a["generation"],revision=a["revision"],headDigest=raw_digest(a),batchId=batch_id,eventDigests=[raw_digest(e) for e in items],build=PIN,purpose="mixed-append",issuedAt=issued,expiresAt=expires)
        def issue(s=scope,items=events,batch_id=batch,issued=None,expires=None):
            t=now() if issued is None else issued
            e=context(s,items,batch_id,t,t+60000 if expires is None else expires)
            return {"kid":"fixture-append","body":e,"tag":mac(key,e)}
        def transact(ticket,items=events,batch_id=batch,*,interrupt=False):
            # Trust only the private signer, then derive all current authority
            # from DB locks. No supplied account context or client clock.
            with db.transaction():
                if type(ticket) is not dict or set(ticket)!={"kid","body","tag"} or ticket["kid"]!="fixture-append":raise ValueError("ticket")
                e=ticket["body"]; t=now()
                k=db.execute("SELECT material,revoked,verify_until FROM mixed_key WHERE kid=%s FOR SHARE",(ticket["kid"],)).fetchone()
                if not k or k[1] or t>=k[2] or not hmac.compare_digest(mac(bytes(k[0]),e),ticket["tag"]):raise ValueError("signature")
                if type(e.get("issuedAt")) is not int or type(e.get("expiresAt")) is not int or not e["issuedAt"]<=t<e["expiresAt"]<=k[2] or not 0<e["expiresAt"]-e["issuedAt"]<=120000:raise ValueError("expiry")
                s=e["scope"]
                if e!=context(s,items,batch_id,e["issuedAt"],e["expiresAt"],lock=True):raise ValueError("stale locked context")
                result=append_batch(s,batch_id,items,e["eventDigests"])
                # Same transaction: verify session/key clock after actual write;
                # head is now advanced, so recheck only unchanged authority.
                if interrupt:raise RuntimeError("interrupted after receipt")
                final=now()
                row=db.execute("SELECT session_until FROM mixed_authority WHERE tenant=%s AND subject=%s",(s["tenant"],s["subject"])).fetchone()
                if final>=min(e["expiresAt"],k[2],row[0]):raise ValueError("final expiry")
                return result
        def deny(fn,typ=ValueError):
            try:fn()
            except typ:return
            raise AssertionError("expected authority denial")
        original=issue()
        deny(lambda:transact({**original,"tag":"0"*64}))
        deny(lambda:transact({**original,"kid":"fixture-other"}))
        deny(lambda:transact(original,events[:-1]))
        deny(lambda:transact(original,batch_id="fixture-other"))
        deny(lambda:transact(issue(rival["scope"])))
        deny(lambda:transact(issue(issued=stamp-2000,expires=stamp-1000)))
        for sql in ("active=false","consent=false","safety_clear=false","identity_revision=2","consent_revision=2","epoch=2","session_id='fixture-other-session'","session_until=0"):
            with db.transaction(force_rollback=True):
                db.execute("UPDATE mixed_authority SET "+sql+" WHERE tenant=%s AND subject=%s",(scope["tenant"],scope["subject"]))
                deny(lambda:transact(original))
        with db.transaction(force_rollback=True):
            db.execute("UPDATE mixed_key SET revoked=true")
            deny(lambda:transact(original))
        deny(lambda:transact(original,interrupt=True),RuntimeError)
        assert head(scope)==anchor and count(scope)==0 and receipts(scope)==0
        assert transact(original)=="batch-appended"
        assert head(scope)==state and count(scope)==len(events) and receipts(scope)==1
        deny(lambda:transact(original)) # no stale write ticket reused as receipt
        assert head(rival["scope"])==rival and count(rival["scope"])==0
    assert head(scope)==anchor and count(scope)==0 and receipts(scope)==0
    print("Locked mixed authority: exact signed 11-event batch, 17 denials, consent/session/safety/key/head fencing, atomic receipt rollback, rival isolated; synthetic only")
