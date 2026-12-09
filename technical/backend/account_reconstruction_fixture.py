"""Fictional-only account reconstruction, not a live backup or restore utility.
No provider credentials, Auth rows, or remote connection. Caller uses guarded loopback DB.
"""
from pathlib import Path
from hashlib import sha1,sha256
from datetime import datetime,timezone
import json
from .provider_identity_candidate import canonical_uuid
ROOT=Path(__file__).resolve().parents[1]/"provider-sandbox"
SOURCES=("supabase/migrations/20261208000100_account_identity.sql","supabase/migrations/20261208000200_account_enrollment.sql","candidates/enrollment_policy_initplan.sql")
FIELDS=("account_id","auth_subject","lifecycle","revision","created_at")
MAX_ROWS=1000
MAX_BYTES=1048576

def canonical(obj):
    return json.dumps(obj,sort_keys=True,separators=(",",":"),ensure_ascii=True,allow_nan=False).encode("ascii")

def sources():
    manifest=json.loads((ROOT/"hosted-history.json").read_text())
    if manifest["schemaVersion"]!=2 or tuple(x["source"] for x in manifest["applied"])!=SOURCES:raise ValueError("Source inventory mismatch")
    result=[]
    for item in manifest["applied"]:
        raw=(ROOT/item["source"]).read_bytes()
        if sha1(("blob "+str(len(raw))+"\0").encode()+raw).hexdigest()!=item["gitBlob"]:raise ValueError("Applied source digest mismatch")
        result.append(raw.decode("utf-8"))
    return result

def check_db(db,fictional):
    if fictional is not True or db.info.dbname!="bfit_synthetic" or db.info.host not in ("127.0.0.1","::1"):raise ValueError("Local fictional database required")

def project_rows(db):
    rows=db.execute("SELECT account_id,auth_subject,lifecycle,revision,created_at FROM bfit_account.identity ORDER BY account_id LIMIT 1001").fetchall()
    if len(rows)>MAX_ROWS:raise ValueError("Fixture capacity exceeded")
    return [dict(account_id=str(x["account_id"]),auth_subject=str(x["auth_subject"]),lifecycle=x["lifecycle"],revision=x["revision"],created_at=x["created_at"].astimezone(timezone.utc).isoformat()) for x in rows]

def make_backup(db,*,fictional=False):
    check_db(db,fictional)
    payload={"schema":"bfit-account-fictional-v1","sourceHashes":[sha256(x.encode()).hexdigest() for x in sources()],"rows":project_rows(db)}
    raw=canonical({"payload":payload,"digest":sha256(canonical(payload)).hexdigest()})
    if len(raw)>MAX_BYTES:raise ValueError("Fixture capacity exceeded")
    return raw

def reject_dupes(pairs):
    out={}
    for k,v in pairs:
        if k in out:raise ValueError("Duplicate field")
        out[k]=v
    return out

def parse_backup(raw):
    if type(raw) is not bytes or len(raw)>MAX_BYTES:raise ValueError("Invalid archive size")
    wrapper=json.loads(raw,object_pairs_hook=reject_dupes)
    if canonical(wrapper)!=raw or type(wrapper) is not dict or set(wrapper)!={"payload","digest"}:raise ValueError("Invalid archive")
    p=wrapper["payload"]
    if wrapper["digest"]!=sha256(canonical(p)).hexdigest() or type(p) is not dict or set(p)!={"schema","sourceHashes","rows"} or p["schema"]!="bfit-account-fictional-v1" or p["sourceHashes"]!=[sha256(x.encode()).hexdigest() for x in sources()] or type(p["rows"]) is not list or len(p["rows"])>MAX_ROWS:raise ValueError("Archive integrity or source mismatch")
    accounts=set();subjects=set()
    for row in p["rows"]:
        if type(row) is not dict or set(row)!=set(FIELDS) or not canonical_uuid(row["account_id"]) or not canonical_uuid(row["auth_subject"]) or row["account_id"] in accounts or row["auth_subject"] in subjects or row["lifecycle"] not in ("active","paused","deletion-review") or type(row["revision"]) is not int or not 1<=row["revision"]<=9007199254740991:raise ValueError("Invalid identity record")
        dt=datetime.fromisoformat(row["created_at"])
        if dt.tzinfo is None or dt.astimezone(timezone.utc).isoformat()!=row["created_at"]:raise ValueError("Invalid record timestamp")
        accounts.add(row["account_id"]);subjects.add(row["auth_subject"])
    if [r["account_id"] for r in p["rows"]]!=sorted(accounts):raise ValueError("Noncanonical row order")
    return p["rows"]

def restore_backup(db,raw,*,fictional=False):
    check_db(db,fictional)
    rows=parse_backup(raw)
    with db.transaction():
        db.execute("LOCK TABLE bfit_account.identity IN ACCESS EXCLUSIVE MODE")
        if project_rows(db):raise ValueError("Restore target must be empty")
        with db.cursor() as cur:
            cur.executemany("INSERT INTO bfit_account.identity(account_id,auth_subject,lifecycle,revision,created_at) VALUES (%s,%s,%s,%s,%s)",[tuple(r[k] for k in FIELDS) for r in rows])
        if make_backup(db,fictional=True)!=raw:raise ValueError("Restore readback mismatch")
    return {"restored":len(rows),"productionEnabled":False,"uploadAuthorized":False}
