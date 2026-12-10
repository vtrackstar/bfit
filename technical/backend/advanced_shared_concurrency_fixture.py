"""Disposable loopback PG17 only; no hosted account or production writer."""
import json,os,uuid
import psycopg
from psycopg import sql
from psycopg.errors import LockNotAvailable
from .advanced_shared_pg17_fixture import DSN
from .advanced_shared_history_fixture import reconstruct
from .nine_family_server_preflight import raw_digest

def qualify_concurrent(base,winner,contender,rival):
    if os.environ.get("CI")!="true" or os.environ.get("BFIT_ADVANCED_PG17")!="1":raise RuntimeError("isolated CI only")
    schema_name="fixture_race_"+uuid.uuid4().hex
    schema=sql.Identifier(schema_name)
    head=sql.SQL("{}.head").format(schema);event=sql.SQL("{}.event").format(schema)
    enc=lambda v:json.dumps(v,ensure_ascii=False,separators=(",",":"),allow_nan=False)
    key=lambda s:(s["tenant"],s["subject"])
    def get(db,s,lock=False):
        r=db.execute(sql.SQL("SELECT body,digest FROM {} WHERE tenant=%s AND subject=%s").format(head)+(sql.SQL(" FOR UPDATE NOWAIT") if lock else sql.SQL("")),key(s)).fetchone()
        if not r:raise ValueError("missing scope")
        a=json.loads(r[0])
        if a["scope"]!=s or raw_digest(a)!=r[1]:raise ValueError("head mismatch")
        return a
    def append(db,s,e,digest):
        a=get(db,s,True)
        if e["scope"]!=s or e["generation"]!=a["generation"] or raw_digest(e)!=digest:raise ValueError("scope or digest")
        intent=e["domain"]+":"+(e["command"]["id"] if e["domain"]=="advanced-command" else e["intent"])
        old=db.execute(sql.SQL("SELECT body,digest FROM {} WHERE tenant=%s AND subject=%s AND intent=%s").format(event),(*key(s),intent)).fetchone()
        if old:
            if old!=(enc(e),digest):raise ValueError("changed retry")
            return "exact-retry"
        b=reconstruct(a,e,expected_event_digest=digest)
        db.execute(sql.SQL("INSERT INTO {} VALUES (%s,%s,%s,%s,%s,%s)").format(event),(*key(s),e["revision"],intent,enc(e),digest))
        assert db.execute(sql.SQL("UPDATE {} SET body=%s,digest=%s WHERE tenant=%s AND subject=%s AND digest=%s").format(head),(enc(b),raw_digest(b),*key(s),raw_digest(a))).rowcount==1
        return "appended"
    with psycopg.connect(DSN,autocommit=True) as admin:
        assert admin.execute("SHOW server_version_num").fetchone()[0].startswith("17")
        admin.execute(sql.SQL("CREATE SCHEMA {}").format(schema))
        try:
            admin.execute(sql.SQL("CREATE TABLE {} (tenant text,subject text,body text NOT NULL,digest text NOT NULL,PRIMARY KEY(tenant,subject))").format(head))
            admin.execute(sql.SQL("CREATE TABLE {} (tenant text,subject text,revision bigint,intent text NOT NULL,body text NOT NULL,digest text NOT NULL,PRIMARY KEY(tenant,subject,revision),UNIQUE(tenant,subject,intent),FOREIGN KEY(tenant,subject) REFERENCES {} )").format(event,head))
            for a in (base,rival):admin.execute(sql.SQL("INSERT INTO {} VALUES (%s,%s,%s,%s)").format(head),(*key(a["scope"]),enc(a),raw_digest(a)))
            s=base["scope"]
            with psycopg.connect(DSN,autocommit=True) as a,psycopg.connect(DSN,autocommit=True) as b:
                for db in (a,b):db.execute("SET statement_timeout='10s'")
                assert a.execute("SELECT pg_backend_pid()").fetchone()!=b.execute("SELECT pg_backend_pid()").fetchone()
                with a.transaction():
                    assert append(a,s,winner,raw_digest(winner))=="appended"
                    assert get(b,s)==base
                    try:
                        with b.transaction():append(b,s,contender,raw_digest(contender))
                    except LockNotAvailable:pass
                    else:raise AssertionError("competing write did not encounter owner lock")
                    with b.transaction():assert get(b,rival["scope"],True)==rival
                # First connection committed; second command was reviewed against the same former head.
                try:
                    with b.transaction():append(b,s,contender,raw_digest(contender))
                except ValueError:pass
                else:raise AssertionError("stale competing write accepted")
            # No response from the original connection is needed to recover the exact receipt.
            with psycopg.connect(DSN,autocommit=True) as fresh:
                with fresh.transaction():assert append(fresh,s,winner,raw_digest(winner))=="exact-retry"
                assert get(fresh,s)==reconstruct(base,winner,expected_event_digest=raw_digest(winner))
                assert get(fresh,rival["scope"])==rival
                assert fresh.execute(sql.SQL("SELECT count(*) FROM {}").format(event)).fetchone()[0]==1
        finally:admin.execute(sql.SQL("DROP SCHEMA {} CASCADE").format(schema))
        assert admin.execute("SELECT to_regnamespace(%s)",(schema_name,)).fetchone()[0] is None
    print("PG17 independent connections: uncommitted isolation, owner lock observed, rival lock available, stale mixed command held, committed retry after reconnect, one event, cleanup passed")
