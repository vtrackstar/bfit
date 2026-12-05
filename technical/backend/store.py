"""PostgreSQL local fixture store. Single database dedicated to disposable BFit data."""
import os,json
from pathlib import Path
from hashlib import sha256
import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from psycopg import sql
from psycopg.conninfo import conninfo_to_dict
from .contracts import FIELDS,KEYS,Hold,validate,require,fixture
from technical.bfit.portfolio import inventory

def connect(*,reader=False):
    dsn=os.environ.get("BFIT_SYNTHETIC_READER_DSN" if reader else "BFIT_SYNTHETIC_DSN")
    if not dsn:raise RuntimeError("Set dedicated local synthetic DSN")
    config=conninfo_to_dict(dsn)
    # Reject service/hostaddr overrides before opening a connection.
    if set(config)-{"host","port","dbname","user","password","connect_timeout"} or config.get("dbname")!="bfit_synthetic" or config.get("host") not in ("127.0.0.1","::1"):
        raise RuntimeError("Only dedicated local synthetic database allowed")
    # Explicit hostaddr prevents libpq environment from redirecting the connection.
    db=psycopg.connect(**config,hostaddr=config["host"],row_factory=dict_row,autocommit=True)
    if reader:
        try:
            r=db.execute("""SELECT pg_has_role(current_user,'bfit_fixture_reader','MEMBER') member,
              rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls elevated
              FROM pg_roles WHERE rolname=current_user""").fetchone()
            write=db.execute("""SELECT EXISTS(SELECT 1 FROM information_schema.tables
              WHERE table_schema='bfit_synthetic' AND
              has_table_privilege(current_user,quote_ident(table_schema)||'.'||quote_ident(table_name),'INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER')) AS allowed""").fetchone()
            if not r or not r["member"] or r["elevated"] or write["allowed"]:
                raise RuntimeError("Restricted reader required")
            db.execute("SET default_transaction_read_only=on")
        except Exception:
            db.close();raise
    return db
def migrate(db):
    changed=False
    with db.transaction():
        db.execute("SELECT pg_advisory_xact_lock(58241001)")
        db.execute("CREATE TABLE IF NOT EXISTS public.bfit_synthetic_migrations(version integer PRIMARY KEY,digest text NOT NULL)")
        paths=sorted((Path(__file__).parent/"migrations").glob("*.sql"))
        known={int(p.name.split("_")[0]) for p in paths}
        applied={r["version"] for r in db.execute("SELECT version FROM public.bfit_synthetic_migrations")}
        require(applied<=known and applied==set(range(1,len(applied)+1)),"migration_history_conflict")
        for path in paths:
            version=int(path.name.split("_")[0]);body=path.read_text();digest=sha256(body.encode()).hexdigest()
            row=db.execute("SELECT digest FROM public.bfit_synthetic_migrations WHERE version=%s",(version,)).fetchone()
            if row:
                require(row["digest"]==digest,"migration_checksum_conflict");continue
            db.execute(body)
            db.execute("INSERT INTO public.bfit_synthetic_migrations VALUES (%s,%s)",(version,digest))
            changed=True
    return "applied" if changed else "already_applied"
def summarize(db,revision=None):
    if revision is None:revision=db.execute("SELECT MAX(revision) AS n FROM bfit_synthetic.batches").fetchone()["n"]
    if revision is None:return {"status":"no_snapshot","actual_metrics":None}
    b=db.execute("SELECT manifest,digest FROM bfit_synthetic.batches WHERE revision=%s",(revision,)).fetchone()
    if not b:return {"status":"no_snapshot","actual_metrics":None}
    counts={k:db.execute(sql.SQL("SELECT COUNT(*) n FROM bfit_synthetic.{} WHERE revision=%s").format(sql.Identifier(k)),(revision,)).fetchone()["n"] for k in FIELDS}
    r=db.execute("""SELECT COALESCE(SUM(gross_cents),0) gross_cents, COALESCE(SUM(refund_cents),0) refunds_cents,
      COALESCE(SUM(fee_cents),0) known_fee_cents, COUNT(*)-COUNT(fee_cents) unknown_fees,
      SUM(gross_cents-refund_cents-fee_cents) known_net FROM bfit_synthetic.receipts WHERE revision=%s""",(revision,)).fetchone()
    e=db.execute("SELECT COALESCE(SUM(cents),0) n FROM bfit_synthetic.expenses WHERE revision=%s",(revision,)).fetchone()["n"]
    m=db.execute("SELECT COALESCE(SUM(spend_cents),0) n FROM bfit_synthetic.marketing WHERE revision=%s",(revision,)).fetchone()["n"]
    actual=dict(counts=counts,**{k:int(r[k]) for k in ("gross_cents","refunds_cents","known_fee_cents","unknown_fees")},expense_cents=int(e),marketing_known_spend_cents=int(m))
    require(actual==b["manifest"],"sql_manifest_mismatch")
    # Exact normalized source payload checksum, not merely aggregate control totals.
    records={}
    for k,fields in FIELDS.items():
        q=sql.SQL("SELECT {} FROM bfit_synthetic.{} WHERE revision=%s ORDER BY {}").format(
            sql.SQL(",").join(map(sql.Identifier,fields)),sql.Identifier(k),
            sql.SQL(",").join(map(sql.Identifier,KEYS[k])))
        records[k]=[dict(r) for r in db.execute(q,(revision,))]
        records[k].sort(key=lambda r:tuple(r[f] for f in KEYS[k]))
    payload=dict(environment="synthetic",schema="bfit-snapshot-v2",revision=revision,records=records,manifest=actual)
    require(sha256(json.dumps(payload,sort_keys=True,separators=(",",":")).encode()).hexdigest()==b["digest"],"snapshot_digest_mismatch")
    locked=db.execute("SELECT COALESCE(SUM(locked_monthly_cents),0) n FROM bfit_synthetic.subscriptions WHERE revision=%s AND status='active'",(revision,)).fetchone()["n"]
    return dict(status="synthetic_snapshot",revision=revision,manifest=actual,known_net_cents=int(r["known_net"]) if r["known_net"] is not None else None,
        complete_net_cents=int(r["known_net"] or 0) if r["unknown_fees"]==0 else None,locked_list_mrr_cents=int(locked),actual_metrics=None)

def ingest(db,b,*,fictional=False):
    if fictional is not True:raise Hold("fictional_only")
    rows,digest,m=validate(b);rev=b["revision"];inv=inventory()
    # Keep lock, revision checks and writes in one outermost transaction.
    with db.transaction():
        db.execute("SELECT pg_advisory_xact_lock(58241002)")
        prior=db.execute("SELECT digest FROM bfit_synthetic.batches WHERE revision=%s",(rev,)).fetchone()
        if prior:
            require(prior["digest"]==digest,"conflicting_revision");summarize(db,rev);return "replay_noop"
        last=db.execute("SELECT COALESCE(MAX(revision),0) n FROM bfit_synthetic.batches").fetchone()["n"]
        require(rev==last+1,"revision_gap")
        # Immutable historical facts; no silent disappearance or repricing.
        for k,fields in FIELDS.items():
            curr={tuple(r[f] for f in KEYS[k]):r for r in rows[k]}
            for p in db.execute(sql.SQL("SELECT * FROM bfit_synthetic.{} WHERE revision=%s").format(sql.Identifier(k)),(last,)):
                r=curr.get(tuple(p[f] for f in KEYS[k]));require(r is not None,"history_missing")
                for f in fields:
                    if k in ("orders","invoices") and f=="refund_cents":require(r[f]>=p[f],"refund_decrease")
                    elif (k in ("orders","invoices") and f=="fee_cents" or k=="training" and f=="actual_minutes") and p[f] is None:continue
                    elif k=="subscriptions" and f=="status":continue
                    else:require(r[f]==p[f],"history_conflict")
        db.execute("INSERT INTO bfit_synthetic.batches VALUES (%s,%s,%s)",(rev,digest,Jsonb(m)))
        with db.cursor() as cur:
            cur.executemany("INSERT INTO bfit_synthetic.offers VALUES (%s,%s,%s,%s,%s)",[(rev,k,r["family"],r["price_cents"],r["credits"]) for k,r in inv.items()])
            for k,fields in FIELDS.items():
                q=sql.SQL("INSERT INTO bfit_synthetic.{} ({}) VALUES ({})").format(sql.Identifier(k),sql.SQL(",").join(map(sql.Identifier,("revision",)+fields)),sql.SQL(",").join(sql.Placeholder() for _ in range(len(fields)+1)))
                cur.executemany(q,[(rev,)+tuple(r[f] for f in fields) for r in rows[k]])
        summarize(db,rev)
    return "fictional_snapshot_imported"

if __name__=="__main__":
    import argparse,json
    p=argparse.ArgumentParser();p.add_argument("action",choices=("migrate","fixture","summary","import-fictional"));p.add_argument("--file");a=p.parse_args()
    if a.action=="import-fictional":
        if not a.file:p.error("--file required")
        from .source_adapter import read_fixture
        try:batch=read_fixture(Path(a.file))
        except Hold as e:p.error(str(e))
    with connect() as db:
        if a.action=="migrate":print(migrate(db))
        elif a.action=="fixture":print(ingest(db,fixture(),fictional=True))
        elif a.action=="import-fictional":
            try:print(ingest(db,batch,fictional=True))
            except Hold as e:p.error(str(e))
        else:print(json.dumps(summarize(db),indent=2))
