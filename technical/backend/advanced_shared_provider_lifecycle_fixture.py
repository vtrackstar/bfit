"""Synthetic provider-compatible read/export/restore review.
No public route, actual provider identity, device restore or live writes.
Uses the existing reader, initial receipt and restore review tables."""
import json,hashlib,secrets
from psycopg.types.json import Jsonb
from .nine_family_server_preflight import raw_digest,hex_digest
from .initial_nine_link_durable import hash_value
from .advanced_shared_provider_storage_fixture import SCHEMA
from .test_provider_sandbox_schema import A,B,X,Y

def qualify_reader(db,*,read,head,legacy,target,receipts):
    # Called only by the guarded provider storage CI qualification.
    if db.info.dbname!="bfit_synthetic" or db.info.host not in ("127.0.0.1","::1"):raise ValueError("isolated only")
    if db.execute("SELECT current_user").fetchone()[0]!="bfit_training_reader":raise ValueError("reader role")
    session="fixture-reader-session";device="fixture-empty-device";observation="a"*64
    now=lambda:db.execute("SELECT floor(extract(epoch from clock_timestamp())*1000)::bigint").fetchone()[0]
    def binding():
        db.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s,58241029))",(X,))
        if db.execute("SELECT current_user,current_setting('bfit.training_subject',true),current_setting('bfit.training_account',true)").fetchone()!=("bfit_training_reader",A,X):raise ValueError("reader binding")
        i=db.execute("SELECT auth_subject::text,lifecycle,revision FROM bfit_account.identity WHERE account_id=%s",(X,)).fetchone()
        c=db.execute("SELECT enabled,revision,epoch FROM "+SCHEMA+".consent WHERE account_id=%s",(X,)).fetchone()
        h=head()
        if not i or i[0]!=A or i[1] not in ("active","paused") or not c or not h:raise ValueError("reader context")
        return dict(account=X,session=session,identityRevision=i[2],lifecycle=i[1],enabled=c[0],consentRevision=c[1],epoch=c[2],revision=h[0],generation=h[1],digest=h[2])
    def verified():
        b=binding();s,rs=read()
        if not s or b["digest"]!=raw_digest(s):raise ValueError("head")
        initial=db.execute("SELECT revision,digest,fingerprint FROM "+SCHEMA+".initial_receipt WHERE account_id=%s",(X,)).fetchone()
        if not initial or initial[0:2]!=(1,legacy["digest"]) or not hex_digest(initial[2]):raise ValueError("initial receipt")
        return b,s,rs
    def export():
        with db.transaction():
            b,s,rs=verified()
            a=db.execute("SELECT revision,digest,body FROM "+SCHEMA+".anchor WHERE account_id=%s ORDER BY revision",(X,)).fetchall()
            es=db.execute("SELECT revision,intent,base_digest,next_digest,fingerprint,body FROM "+SCHEMA+".event WHERE account_id=%s ORDER BY revision LIMIT 402",(X,)).fetchall()
            if len(es)>401 or len(a)!=1:raise ValueError("bounded inventory")
            out=dict(format="fixture-provider-mixed-export-v1",scope="training-history-only",revision=b["revision"],generation=b["generation"],digest=b["digest"],anchors=a,events=es,receipts=rs,completeAccountExport=False,releaseAdmission=False)
            if len(json.dumps(out,ensure_ascii=False,separators=(",",":"),allow_nan=False).encode())>4*1024*1024 or binding()!=b:raise ValueError("export boundary")
            return out
    def review_context():
        b,s,rs=verified()
        if b["lifecycle"]!="active" or not b["enabled"]:raise ValueError("restore held")
        return dict(binding=b,device=device,observation=observation,nativeCount=len(s["native"]),advancedCount=len(s["advanced"]))
    def preview():
        with db.transaction():
            e=review_context();body=dict(context=e,issuedAt=now(),nonce=secrets.token_hex(16));handle=hash_value(body)
            db.execute("INSERT INTO "+SCHEMA+".restore_review VALUES (%s,%s,%s,false) ON CONFLICT(account_id) DO UPDATE SET review_digest=EXCLUDED.review_digest,body=EXCLUDED.body,consumed=false",(X,handle,Jsonb(body)))
            return dict(handle=handle,context=e,restoreAuthorized=False,releaseAdmission=False)
    def confirm(handle,explicit,observed):
        with db.transaction():
            if explicit is not True or observed!=observation or not hex_digest(handle):raise ValueError("explicit review")
            e=review_context()
            row=db.execute("SELECT review_digest,body,consumed FROM "+SCHEMA+".restore_review WHERE account_id=%s FOR UPDATE",(X,)).fetchone()
            if not row or row[0]!=handle or row[2] or hash_value(row[1])!=handle or row[1]["context"]!=e or not 0<=now()-row[1]["issuedAt"]<120000:raise ValueError("review stale or consumed")
            b,s,rs=verified()
            if b!=e["binding"] or not 0<=now()-row[1]["issuedAt"]<120000:raise ValueError("changed context")
            if db.execute("UPDATE "+SCHEMA+".restore_review SET consumed=true WHERE account_id=%s AND review_digest=%s AND NOT consumed",(X,handle)).rowcount!=1:raise ValueError("review consumption")
            return dict(state=s,receipts=rs,restoreAuthorized=False,applyAuthorized=False,releaseAdmission=False)
    def deny(fn,typ=ValueError):
        try:fn()
        except typ:return
        raise AssertionError("expected denial")
    from psycopg.errors import InsufficientPrivilege
    result=export()
    assert result["digest"]==raw_digest(target) and result["receipts"]==receipts and result["anchors"][0][2]==legacy
    assert head(Y) is None
    # SQL errors require a savepoint so no surrounding transaction is aborted.
    for sql in ("UPDATE "+SCHEMA+".head SET digest=repeat('0',64)","DELETE FROM "+SCHEMA+".event"):
        with db.transaction(force_rollback=True):
            try:
                with db.transaction():db.execute(sql)
            except InsufficientPrivilege:pass
            else:raise AssertionError("reader mutation")
    p=preview();assert "state" not in p and p["restoreAuthorized"] is False
    newer=preview()
    deny(lambda:confirm(p["handle"],True,observation))
    deny(lambda:confirm(newer["handle"],False,observation))
    deny(lambda:confirm(newer["handle"],True,"b"*64))
    with db.transaction(force_rollback=True):
        db.execute("RESET ROLE")
        db.execute("UPDATE bfit_account.identity SET lifecycle='paused',revision=2 WHERE account_id=%s",(X,))
        db.execute("UPDATE "+SCHEMA+".consent SET enabled=false,revision=2,epoch=2 WHERE account_id=%s",(X,))
        db.execute("SET LOCAL ROLE bfit_training_reader")
        assert export()["digest"]==result["digest"]
        deny(preview);deny(lambda:confirm(newer["handle"],True,observation))
    with db.transaction(force_rollback=True):
        db.execute("SELECT set_config('bfit.training_subject',%s,true)",(B,))
        deny(export);deny(preview)
    assert confirm(newer["handle"],True,observation)==dict(state=target,receipts=receipts,restoreAuthorized=False,applyAuthorized=False,releaseAdmission=False)
    deny(lambda:confirm(newer["handle"],True,observation))
    assert export()==result and read()==(target,receipts)
    print("Provider mixed lifecycle reader: exact full history export, paused export, metadata-only restore preview, exact copy confirmation and one-time consumption; reader writes denied; synthetic only")

def qualify_erasure(db,*,head,read,target,receipts,legacy_head):
    # Reuse the existing separately privileged eraser, exact review contract,
    # receipt and deletion-review fence. No format-specific parallel erasure.
    from unittest.mock import patch
    from psycopg.rows import dict_row,tuple_row
    from .provider_history_erasure_candidate import erase,TABLES
    from .contracts import Hold
    if db.info.dbname!="bfit_synthetic" or db.info.host not in ("127.0.0.1","::1"):raise ValueError("isolated only")
    def deny(fn):
        try:fn()
        except Hold:return
        raise AssertionError("expected erasure hold")
    db.execute("UPDATE bfit_account.identity SET lifecycle='deletion-review',revision=2 WHERE account_id=%s",(X,))
    db.execute("UPDATE "+SCHEMA+".consent SET enabled=false,revision=2,epoch=2 WHERE account_id=%s",(X,))
    db.execute("SELECT set_config('bfit.training_subject','',true),set_config('bfit.training_account','',true)")
    e=dict(account=X,identityRevision=2,consentRevision=2,epoch=2,verifiedOperator=True,fresh=True,requestVerified=True,retentionReviewed=True,retentionHold=False,scope="fictional-synchronized-training-only",reviewId="fixture-mixed-erasure")
    request=dict(account=X,identityRevision=2,consentRevision=2,epoch=2,reviewDigest=hash_value(e),confirmed=True)
    db.execute("SET LOCAL ROLE bfit_training_eraser")
    db.row_factory=dict_row
    try:
        with patch.dict("os.environ",{"BFIT_COMBINED_DURABLE_HTTP":"1","BFIT_NATIVE_DURABLE_REHEARSAL":"1"}):
            deny(lambda:erase(db,{**request,"confirmed":False},lambda:e,fictional=True))
            deny(lambda:erase(db,request,lambda:{**e,"retentionHold":True},fictional=True))
            deny(lambda:erase(db,request,lambda:e,fictional=True,interrupt=True))
            # Failed erase must have left all training and restore records intact.
            db.execute("RESET ROLE");db.row_factory=tuple_row
            assert head()[0]==target["revision"] and read()==(target,receipts)
            db.execute("SET LOCAL ROLE bfit_training_eraser");db.row_factory=dict_row
            result=erase(db,request,lambda:e,fictional=True)
            assert result["status"]=="fictional-training-erased" and result["counts"]["event"]==target["revision"]-1 and result["counts"]["initial_receipt"]==1 and result["counts"]["restore_review"]==1
            retry=erase(db,request,lambda:e,fictional=True)
            assert retry["status"]=="replay-noop" and retry["counts"]==result["counts"]
    finally:
        from psycopg.rows import tuple_row
        db.row_factory=tuple_row
        db.execute("RESET ROLE")
    for table in TABLES:
        assert db.execute("SELECT count(*) FROM "+SCHEMA+"."+table+" WHERE account_id=%s",(X,)).fetchone()[0]==0
    assert head(Y)==legacy_head and db.execute("SELECT lifecycle,revision FROM bfit_account.identity WHERE account_id=%s",(X,)).fetchone()==("deletion-review",2)
    assert db.execute("SELECT enabled,revision,epoch FROM "+SCHEMA+".consent WHERE account_id=%s",(X,)).fetchone()==(False,2,2)
    print("Provider mixed erasure: existing eraser removed exact shared history and embedded receipts, interrupted delete rolled back, retention/confirmation held, repeat no-op, rival and disabled lifecycle fence preserved; synthetic only")
