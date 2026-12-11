"""CI-only PostgreSQL rehearsal. Never a hosted schema, endpoint or writer."""
import json, os
import psycopg
from .advanced_shared_history_fixture import reconstruct
from .nine_family_server_preflight import raw_digest,ident
DSN="postgresql://bfit_fixture:local_fixture_only@127.0.0.1:5432/bfit_synthetic"
def qualify(anchor,events,state,rival):
    if os.environ.get("CI")!="true" or os.environ.get("BFIT_ADVANCED_PG17")!="1":raise RuntimeError("isolated CI only")
    # text preserves exact serialized bytes and ordering for existing raw digest contract.
    def enc(v):return json.dumps(v,ensure_ascii=False,separators=(",",":"),allow_nan=False)
    with psycopg.connect(DSN) as db,db.transaction(force_rollback=True):
        assert db.execute("SHOW server_version_num").fetchone()[0].startswith("17")
        db.execute("SET LOCAL statement_timeout='10s'")
        db.execute("SET LOCAL lock_timeout='3s'")
        db.execute("CREATE TEMP TABLE fixture_head (tenant text, subject text, generation bigint NOT NULL, revision bigint NOT NULL, body text NOT NULL, digest text NOT NULL, PRIMARY KEY(tenant,subject))")
        db.execute("CREATE TEMP TABLE fixture_event (tenant text, subject text, revision bigint, intent text NOT NULL, body text NOT NULL, digest text NOT NULL, PRIMARY KEY(tenant,subject,revision), UNIQUE(tenant,subject,intent), FOREIGN KEY(tenant,subject) REFERENCES fixture_head)")
        db.execute("CREATE TEMP TABLE fixture_batch (tenant text, subject text, generation bigint, batch_id text, body text NOT NULL, digest text NOT NULL, final_revision bigint NOT NULL, PRIMARY KEY(tenant,subject,generation,batch_id), FOREIGN KEY(tenant,subject) REFERENCES fixture_head)")
        def key(s):return (s["tenant"],s["subject"])
        def seed(a):db.execute("INSERT INTO fixture_head VALUES (%s,%s,%s,%s,%s,%s)",(*key(a["scope"]),a["generation"],a["revision"],enc(a),raw_digest(a)))
        def head(s,lock=False):
            r=db.execute("SELECT generation,revision,body,digest FROM fixture_head WHERE tenant=%s AND subject=%s"+(" FOR UPDATE" if lock else ""),key(s)).fetchone()
            if not r:raise ValueError("scope")
            a=json.loads(r[2])
            if a["scope"]!=s or (a["generation"],a["revision"],raw_digest(a))!=(r[0],r[1],r[3]):raise ValueError("head")
            return a
        def append(s,e,trusted_digest,fail=False):
            # The event was independently reviewed in pinned semantic replay.
            # No inference of account authorization from these synthetic fixtures.
            with db.transaction():
                a=head(s,True)
                if e["scope"]!=s or e["generation"]!=a["generation"] or raw_digest(e)!=trusted_digest:raise ValueError("scope or digest")
                intent=e["domain"]+":"+ (e["command"]["id"] if e["domain"]=="advanced-command" else e["intent"])
                old=db.execute("SELECT body,digest FROM fixture_event WHERE tenant=%s AND subject=%s AND intent=%s",(*key(s),intent)).fetchone()
                if old:
                    if old!=(enc(e),trusted_digest):raise ValueError("changed retry")
                    return "exact-retry"
                b=reconstruct(a,e,expected_event_digest=trusted_digest)
                db.execute("INSERT INTO fixture_event VALUES (%s,%s,%s,%s,%s,%s)",(*key(s),e["revision"],intent,enc(e),trusted_digest))
                if fail:raise RuntimeError("simulated interrupted append")
                cur=db.execute("UPDATE fixture_head SET revision=%s,body=%s,digest=%s WHERE tenant=%s AND subject=%s AND generation=%s AND revision=%s AND digest=%s",(b["revision"],enc(b),raw_digest(b),*key(s),a["generation"],a["revision"],raw_digest(a)))
                if cur.rowcount!=1:raise ValueError("head changed")
                return "appended"
        def append_batch(s,batch_id,items,expected_digests,fail_at=None,fail_receipt=False):
            # Fixture-only sealed batch: independently reviewed exact events, no auto-rebase.
            if not ident(batch_id) or not isinstance(items,list) or not 1<=len(items)<=400 or len(items)!=len(expected_digests):raise ValueError("batch bounds")
            if any(raw_digest(e)!=d or e["scope"]!=s for e,d in zip(items,expected_digests)):raise ValueError("batch binding")
            if any(e["revision"]!=items[0]["revision"]+i or e["generation"]!=items[0]["generation"] for i,e in enumerate(items)):raise ValueError("batch sequence")
            intents=[e["domain"]+":"+(e["command"]["id"] if e["domain"]=="advanced-command" else e["intent"]) for e in items]
            if len(set(intents))!=len(items):raise ValueError("duplicate batch intent")
            with db.transaction():
                a=head(s,True)
                if a["generation"]!=items[0]["generation"]:raise ValueError("batch generation")
                existing=[db.execute("SELECT body,digest FROM fixture_event WHERE tenant=%s AND subject=%s AND intent=%s",(*key(s),i)).fetchone() for i in intents]
                sealed=dict(scope=s,generation=a["generation"],batchId=batch_id,baseDigest=items[0]["baseDigest"],eventDigests=expected_digests,firstRevision=items[0]["revision"],finalRevision=items[-1]["revision"])
                receipt=(enc(sealed),raw_digest(sealed),items[-1]["revision"])
                old=db.execute("SELECT body,digest,final_revision FROM fixture_batch WHERE tenant=%s AND subject=%s AND generation=%s AND batch_id=%s",(*key(s),a["generation"],batch_id)).fetchone()
                if old is not None:
                    if old!=receipt or existing!=[(enc(e),d) for e,d in zip(items,expected_digests)]:raise ValueError("changed batch receipt or event")
                    return "exact-batch-retry"
                if any(x is not None for x in existing):raise ValueError("events already committed under another intent")
                if items[0]["baseDigest"]!=raw_digest(a):raise ValueError("stale batch")
                # Validate entire chain before the first insert, then commit all or roll back all.
                for e,d in zip(items,expected_digests):a=reconstruct(a,e,expected_event_digest=d)
                for i,(e,d) in enumerate(zip(items,expected_digests)):
                    if append(s,e,d,fail=i==fail_at)!="appended":raise ValueError("batch append held")
                if head(s)!=a:raise ValueError("batch readback mismatch")
                db.execute("INSERT INTO fixture_batch VALUES (%s,%s,%s,%s,%s,%s,%s)",(*key(s),a["generation"],batch_id,*receipt))
                if fail_receipt:raise RuntimeError("interrupted batch receipt")
                assert db.execute("SELECT body,digest,final_revision FROM fixture_batch WHERE tenant=%s AND subject=%s AND generation=%s AND batch_id=%s",(*key(s),a["generation"],batch_id)).fetchone()==receipt
                return "batch-appended"
        def deny(fn,typ=ValueError):
            try:fn()
            except typ:return
            raise AssertionError("expected denial")
        def count(s):return db.execute("SELECT count(*) FROM fixture_event WHERE tenant=%s AND subject=%s",key(s)).fetchone()[0]
        def receipts(s):return db.execute("SELECT count(*) FROM fixture_batch WHERE tenant=%s AND subject=%s",key(s)).fetchone()[0]
        seed(anchor);seed(rival);s=anchor["scope"]
        from .advanced_shared_locked_authority_fixture import qualify_locked
        qualify_locked(db,anchor,events,state,rival,head=head,append_batch=append_batch,count=count,receipts=receipts)
        batch_id="fixture-batch-one"
        deny(lambda:append(s,events[0],raw_digest(events[0]),True),RuntimeError)
        assert head(s)==anchor and count(s)==0
        deny(lambda:append(rival["scope"],events[0],raw_digest(events[0])))
        deny(lambda:append(s,events[1],raw_digest(events[1])))
        first=events[:3];digests=[raw_digest(e) for e in first]
        deny(lambda:append_batch(s,batch_id,first,digests,fail_at=1),RuntimeError)
        assert head(s)==anchor and count(s)==0
        deny(lambda:append_batch(s,batch_id,first,[*digests[:2],"0"*64]))
        assert head(s)==anchor and count(s)==0
        deny(lambda:append_batch(s,batch_id,first,digests,fail_receipt=True),RuntimeError)
        assert head(s)==anchor and count(s)==0 and receipts(s)==0
        assert append_batch(s,batch_id,first,digests)=="batch-appended"
        assert receipts(s)==1
        deny(lambda:append_batch(s,batch_id,first[:2],digests[:2]))
        deny(lambda:append_batch(s,"fixture-batch-other",first,digests))
        deny(lambda:append_batch(s,"fixture-batch-subset",first[:2],digests[:2]))
        assert receipts(s)==1
        assert append_batch(s,batch_id,first,digests)=="exact-batch-retry"
        deny(lambda:append_batch(s,batch_id,events[:4],[raw_digest(e) for e in events[:4]]))
        assert count(s)==3
        for e in events[3:]:assert append(s,e,raw_digest(e))=="appended"
        assert append_batch(s,batch_id,first,digests)=="exact-batch-retry"
        assert head(s)==state and head(rival["scope"])==rival and count(s)==len(events) and count(rival["scope"])==0
        assert append(s,events[-1],raw_digest(events[-1]))=="exact-retry"
        changed={**events[-1],"nextDigest":"0"*64}
        deny(lambda:append(s,changed,raw_digest(changed)))
        deny(lambda:append(s,events[-1],"0"*64))
        saved=db.execute("SELECT body,digest FROM fixture_event WHERE tenant=%s AND subject=%s ORDER BY revision",key(s)).fetchall()
        restored=anchor
        for body,digest in saved:restored=reconstruct(restored,json.loads(body),expected_event_digest=digest)
        assert restored==state and restored["native"]==state["native"] and restored["native"][0]==anchor["native"][0] and count(s)==len(events)
        # Erasure is a separately confirmed lifecycle operation. No real account is touched.
        from .advanced_shared_erasure_fixture import erase_review,verify_tombstone
        observed=dict(scope=s,generation=state["generation"],revision=state["revision"],digest=raw_digest(state))
        account=dict(scope=s,generation=state["generation"],identityRevision=1,sessionActive=True,verified=True,lifecycle="deletion-review",syncEnabled=False,retentionHold=False)
        review=dict(head=observed,identityRevision=1,purpose="erase-training",confirmed=True)
        args=dict(trusted_head=observed,trusted_account=account,trusted_review=review,confirmed=True,fictional=True)
        for patch in (dict(confirmed=False),dict(fictional=False),dict(trusted_account={**account,"retentionHold":True}),dict(trusted_account={**account,"syncEnabled":True}),dict(trusted_account={**account,"sessionActive":False}),dict(trusted_account={**account,"scope":rival["scope"]}),dict(trusted_head={**observed,"revision":0}),dict(trusted_review={**review,"identityRevision":2})):
            deny(lambda:erase_review(state,**{**args,**patch}))
        def erase(fail=False):
            with db.transaction():
                old=head(s,True)
                empty=erase_review(old,**args)
                db.execute("DELETE FROM fixture_batch WHERE tenant=%s AND subject=%s",key(s))
                db.execute("DELETE FROM fixture_event WHERE tenant=%s AND subject=%s",key(s))
                if fail:raise RuntimeError("interrupted erasure")
                assert db.execute("UPDATE fixture_head SET generation=%s,revision=0,body=%s,digest=%s WHERE tenant=%s AND subject=%s AND generation=%s AND revision=%s AND digest=%s",(empty["generation"],enc(empty),raw_digest(empty),*key(s),old["generation"],old["revision"],raw_digest(old))).rowcount==1
                assert verify_tombstone(head(s),trusted_generation=empty["generation"])["trainingErased"] is True
        deny(lambda:erase(True),RuntimeError)
        assert head(s)==state and count(s)==len(events) and receipts(s)==1
        erase()
        assert count(s)==0 and receipts(s)==0 and head(rival["scope"])==rival
        deny(lambda:append(s,events[-1],raw_digest(events[-1])))
        deny(lambda:append_batch(s,batch_id,first,digests))
        deny(lambda:erase())
        assert verify_tombstone(head(s),trusted_generation=state["generation"]+1)["accountDeleted"] is False
        from .advanced_shared_recovery_fixture import recover
        empty=head(s)
        empty_head=dict(scope=s,generation=empty["generation"],revision=0,digest=raw_digest(empty))
        deny(lambda:recover(anchor,events,trusted_head=empty_head,trusted_chain=dict(anchorDigest=raw_digest(anchor),eventDigests=[raw_digest(e) for e in events])))
    print("PG17 erasure: mixed history removed, generation advanced, interrupted delete rolled back, old append/batch/recovery rejected, rival preserved; 13 denials")
    print("PG17 sealed batch: durable exact batch receipt, subset and new-ID retry rejected, receipt insertion rollback, erasure removes receipt")
    print("PG17 synthetic transaction: 11 mixed appends, exact retry, 5 denials, interrupted append rollback, isolated rival, exact reconstruction")
