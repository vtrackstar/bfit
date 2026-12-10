"""CI-only PostgreSQL rehearsal. Never a hosted schema, endpoint or writer."""
import json, os
import psycopg
from .advanced_shared_history_fixture import reconstruct
from .nine_family_server_preflight import raw_digest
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
        def append_batch(s,items,expected_digests,fail_at=None):
            # Fixture-only sealed batch: independently reviewed exact events, no auto-rebase.
            if not isinstance(items,list) or not 1<=len(items)<=400 or len(items)!=len(expected_digests):raise ValueError("batch bounds")
            if any(raw_digest(e)!=d or e["scope"]!=s for e,d in zip(items,expected_digests)):raise ValueError("batch binding")
            if any(e["revision"]!=items[0]["revision"]+i or e["generation"]!=items[0]["generation"] for i,e in enumerate(items)):raise ValueError("batch sequence")
            intents=[e["domain"]+":"+(e["command"]["id"] if e["domain"]=="advanced-command" else e["intent"]) for e in items]
            if len(set(intents))!=len(items):raise ValueError("duplicate batch intent")
            with db.transaction():
                a=head(s,True)
                if a["generation"]!=items[0]["generation"]:raise ValueError("batch generation")
                existing=[db.execute("SELECT body,digest FROM fixture_event WHERE tenant=%s AND subject=%s AND intent=%s",(*key(s),i)).fetchone() for i in intents]
                if any(x is not None for x in existing):
                    if existing!=[(enc(e),d) for e,d in zip(items,expected_digests)]:raise ValueError("partial or changed batch retry")
                    return "exact-batch-retry"
                if items[0]["baseDigest"]!=raw_digest(a):raise ValueError("stale batch")
                # Validate entire chain before the first insert, then commit all or roll back all.
                for e,d in zip(items,expected_digests):a=reconstruct(a,e,expected_event_digest=d)
                for i,(e,d) in enumerate(zip(items,expected_digests)):
                    if append(s,e,d,fail=i==fail_at)!="appended":raise ValueError("batch append held")
                if head(s)!=a:raise ValueError("batch readback mismatch")
                return "batch-appended"
        def deny(fn,typ=ValueError):
            try:fn()
            except typ:return
            raise AssertionError("expected denial")
        def count(s):return db.execute("SELECT count(*) FROM fixture_event WHERE tenant=%s AND subject=%s",key(s)).fetchone()[0]
        seed(anchor);seed(rival);s=anchor["scope"]
        deny(lambda:append(s,events[0],raw_digest(events[0]),True),RuntimeError)
        assert head(s)==anchor and count(s)==0
        deny(lambda:append(rival["scope"],events[0],raw_digest(events[0])))
        deny(lambda:append(s,events[1],raw_digest(events[1])))
        first=events[:3];digests=[raw_digest(e) for e in first]
        deny(lambda:append_batch(s,first,digests,fail_at=1),RuntimeError)
        assert head(s)==anchor and count(s)==0
        deny(lambda:append_batch(s,first,[*digests[:2],"0"*64]))
        assert head(s)==anchor and count(s)==0
        assert append_batch(s,first,digests)=="batch-appended"
        assert append_batch(s,first,digests)=="exact-batch-retry"
        deny(lambda:append_batch(s,events[:4],[raw_digest(e) for e in events[:4]]))
        assert count(s)==3
        for e in events[3:]:assert append(s,e,raw_digest(e))=="appended"
        assert append_batch(s,first,digests)=="exact-batch-retry"
        assert head(s)==state and head(rival["scope"])==rival and count(s)==len(events) and count(rival["scope"])==0
        assert append(s,events[-1],raw_digest(events[-1]))=="exact-retry"
        changed={**events[-1],"nextDigest":"0"*64}
        deny(lambda:append(s,changed,raw_digest(changed)))
        deny(lambda:append(s,events[-1],"0"*64))
        saved=db.execute("SELECT body,digest FROM fixture_event WHERE tenant=%s AND subject=%s ORDER BY revision",key(s)).fetchall()
        restored=anchor
        for body,digest in saved:restored=reconstruct(restored,json.loads(body),expected_event_digest=digest)
        assert restored==state and restored["native"]==state["native"] and restored["native"][0]==anchor["native"][0] and count(s)==len(events)
    print("PG17 sealed batch: all-or-nothing three events, exact retry after later commits, three batch denials")
    print("PG17 synthetic transaction: 11 mixed appends, exact retry, 5 denials, interrupted append rollback, isolated rival, exact reconstruction")
