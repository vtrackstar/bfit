"""Fixed-target local operator readback adapter. No activation, signing or database writes.
The caller owns verified TLS, the authenticated disposable session and a dedicated
database connection. This file has no credential prompts, executable CLI or
automatic network action. Provider connections remain subject to attended review.
"""
import json,re
from urllib.request import Request
from urllib.error import HTTPError
from bounded_qa_operator_core import Head, Hold, require, UUID, BATCH

BASE="https://plymigufepnnlzgybpuh.supabase.co"
EDGE=BASE+"/functions/v1/bfit-mixed-workout-qa"
CONTROL=BASE+"/rest/v1/rpc/bfit_account_control"
EMAIL="bfit-qa-test@example.com"
PUBLIC="sb_publishable_Yxmfhv1caCkF68bmulXYEA_jkvaxCuA"
JWT=re.compile(r"[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\Z")
HOLD={"status":"review-required","releaseAdmission":False}
LIMIT=4194304

def strict_json(raw):
    def pairs(items):
        result={}
        for k,v in items:
            if k in result:raise ValueError("duplicate JSON key")
            result[k]=v
        return result
    return json.loads(raw,object_pairs_hook=pairs,parse_constant=lambda _:(_ for _ in ()).throw(ValueError("nonfinite")))

class Readback:
    def __init__(self,db,opener,account,subject,token):
        require(isinstance(account,str) and UUID.fullmatch(account) and isinstance(subject,str) and UUID.fullmatch(subject) and account!=subject,"QA scope")
        require(isinstance(token,str) and len(token)<=8192 and JWT.fullmatch(token),"local JWT")
        self.db=db;self.opener=opener;self.account=account;self.subject=subject;self._token=token
    def _read(self,sql,args=()):
        # Always fresh read-only transaction; caller uses an exclusive connection.
        # No raw database exception, row or query parameter is printed.
        try:
            self.db.rollback()
            self.db.execute("SET TRANSACTION READ ONLY")
            require(self.db.execute("SHOW transaction_read_only").fetchone()==("on",),"read-only fence")
            return self.db.execute(sql,args).fetchall()
        except Hold:raise
        except Exception:raise Hold("database readback failed") from None
        finally:self.db.rollback()
    def head(self):
        rows=self._read("""SELECT h.revision,h.generation,h.digest
          FROM bfit_training_candidate.head h JOIN bfit_account.identity i USING(account_id)
          JOIN bfit_account.qa_native_subject q ON q.subject=i.auth_subject
          JOIN auth.users u ON u.id=q.subject
          WHERE h.account_id=%s::uuid AND q.subject=%s::uuid AND u.email=%s
          AND u.email_confirmed_at IS NOT NULL""",(self.account,self.subject,EMAIL))
        require(len(rows)==1,"unique QA head")
        return Head(*rows[0])
    def now(self):
        rows=self._read("SELECT floor(extract(epoch FROM clock_timestamp())*1000)::bigint")
        require(len(rows)==1 and len(rows[0])==1 and type(rows[0][0]) is int,"server time")
        return rows[0][0]
    def native_prefix(self):
        # One snapshot, exact API outer names; no customer data, no stdout.
        rows=self._read("""SELECT
          coalesce((SELECT jsonb_agg(jsonb_build_object('revision',a.revision,'digest',a.digest,'body',a.body) ORDER BY a.revision) FROM bfit_training_candidate.anchor a WHERE a.account_id=i.account_id),'[]'::jsonb),
          coalesce((SELECT jsonb_agg(jsonb_build_object('revision',e.revision,'intent',e.intent,'baseDigest',e.base_digest,'nextDigest',e.next_digest,'fingerprint',e.fingerprint,'body',e.body) ORDER BY e.revision) FROM bfit_training_candidate.event e WHERE e.account_id=i.account_id),'[]'::jsonb)
          FROM bfit_account.identity i JOIN bfit_account.qa_native_subject q ON q.subject=i.auth_subject
          JOIN auth.users u ON u.id=q.subject WHERE i.account_id=%s::uuid AND q.subject=%s::uuid AND u.email=%s AND u.email_confirmed_at IS NOT NULL""",(self.account,self.subject,EMAIL))
        require(len(rows)==1 and len(rows[0])==2,"native inventory scope")
        anchors,events=rows[0]
        require(isinstance(anchors,list) and len(anchors)==1 and isinstance(events,list) and len(events)==1 and all(isinstance(e,dict) for e in anchors+events),"initial native prefix")
        require(events[0].get("body",{}).get("format")!="mixed-history-v1","not initial native history")
        return {"anchors":anchors,"events":events}
    def _post(self,url,payload,with_status=False):
        require(url in (EDGE,CONTROL),"fixed QA target")
        try:
            raw=json.dumps(payload,separators=(",",":"),allow_nan=False).encode()
            require(len(raw)<=1048576,"request bound")
            req=Request(url,data=raw,method="POST",headers={"apikey":PUBLIC,"Authorization":"Bearer "+self._token,"Content-Type":"application/json","Accept":"application/json"})
            try:r=self.opener.open(req,timeout=20)
            except HTTPError as e:r=e
            with r:
                require(r.geturl()==url,"redirect")
                require("application/json" in r.headers.get("Content-Type","").lower(),"response type")
                if url==EDGE:require(r.headers.get("Cache-Control","").lower()=="no-store","cache policy")
                body=r.read(LIMIT+1)
                require(len(body)<=LIMIT,"response bound")
                v=strict_json(body)
                require(isinstance(v,dict),"response object")
                if r.status in (409,503):
                    require(v==HOLD,"hold shape")
                    return (r.status,v) if with_status else v
                require(r.status==200,"HTTP held")
                return (r.status,v) if with_status else v
        except Hold:raise
        except Exception:raise Hold("provider readback failed") from None
    def inspect(self):
        return self._post(CONTROL,{"p_account":self.account,"p_operation":"inspect","p_identity_revision":None,"p_consent_revision":None,"p_epoch":None,"p_explicit":False})
    def lookup(self,request):
        require(isinstance(request,dict) and set(request)=={"operation","intent"} and request["operation"] in ("transition-intent","append-intent"),"receipt-only operation")
        intent=request["intent"]
        require(isinstance(intent,dict) and set(intent)=={"batchId","baseRevision","baseDigest","commands"} and isinstance(intent["batchId"],str) and BATCH.fullmatch(intent["batchId"]),"receipt intent")
        return self._post(EDGE,request)
    def export(self):
        return self._post(EDGE,{"operation":"training-export","explicit":True})
