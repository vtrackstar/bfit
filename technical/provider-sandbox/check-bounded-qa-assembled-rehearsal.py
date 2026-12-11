"""Full assembled synthetic journey with actual Python adapters, simulated DB,
management API and HTTP. No sockets, credentials, or provider calls.
"""
import copy,hashlib,json,tempfile
from pathlib import Path
from bounded_qa_operator_core import Lease,Head,Hold,SIGNING_NAMES,CONTEXT_NAMES
from bounded_qa_operator_session import OperatorSession,LOCK_HELD,LOCK,ACTIVE,PINS,EXPECTED,STATE as SESSION_STATE
from bounded_qa_activation_db import STATE,CLOCK
from bounded_qa_retirement_db import GATE,KEYS,SCOPE
from bounded_qa_finalization import SESSION_COUNT,MIXED_COUNT,LOGOUT
from bounded_qa_provider_readback import Readback,CONTROL,EDGE,HOLD
from bounded_qa_runtime_probe import VERIFIED
from bounded_qa_runtime_retirement import MODE,PRIVACY,ALL
from bounded_qa_provisioner import GENERATE
from bounded_qa_operator_assembly import run_attended
from bounded_qa_attended_plan import load_plan
from bounded_qa_journey import run_journey
a="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";s="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";sid="cccccccc-cccc-4ccc-8ccc-cccccccccccc";device="dddddddd-dddd-4ddd-8ddd-dddddddddddd"
l=Lease.plan(a,s,Head(2,0,"1"*64),1796950000000,240000,"a"*24)
plans,seals=load_plan()
prefix={"anchors":[{"revision":1,"body":{}}],"events":[{"revision":2,"body":{}}]}
def hashraw(raw):return hashlib.sha256(raw.encode()).hexdigest()
class Rows:
    def __init__(self,rows=(),count=0):self.rows=list(rows);self.rowcount=count
    def fetchall(self):return self.rows
    def fetchone(self):return self.rows[0]
class DB:
    def __init__(self,fault):
        self.fault=fault;self.gate=[];self.keys=[];self.head=l.baseline;self.state=("active",1,False,1,1);self.active=1
        self.held=False;self.closed=False;self.mode=None;self.saved=None;self.events=copy.deepcopy(prefix["events"]);self.receipts={};self.payload="";self.calls=[]
    def rollback(self):
        if self.saved is not None:self.gate,self.keys=self.saved
        self.saved=None;self.mode=None
    def commit(self):assert self.mode=="write";self.saved=None;self.mode=None
    def close(self):self.closed=True
    def execute(self,q,args=()):
        if q.startswith("SET TRANSACTION"):
            assert self.mode is None
            self.mode="read" if q.endswith("ONLY") else "write";self.saved=(copy.deepcopy(self.gate),copy.deepcopy(self.keys));return Rows()
        assert self.mode is not None
        if q.startswith("SET LOCAL"):return Rows()
        if q=="SHOW transaction_read_only":return Rows([("on" if self.mode=="read" else "off",)])
        if q==LOCK_HELD:return Rows([(42,self.held)])
        if "pg_try_advisory_lock" in q:
            assert args==LOCK;self.held=True;return Rows([(42,True)])
        if "pg_advisory_unlock" in q:
            assert args==LOCK;self.held=False;return Rows([(True,)])
        if q==PINS:return Rows([EXPECTED])
        if q==SCOPE:return Rows([(1,)])
        if q==ACTIVE:return Rows([(self.active,)])
        if q==SESSION_COUNT:return Rows([(self.active,)])
        if q==MIXED_COUNT:return Rows([(self.head.revision-2,)])
        h=self.head;life,ir,en,cr,ep=self.state
        if q==STATE:return Rows([(*self.state,h.revision,h.generation,h.digest)])
        if q==SESSION_STATE:return Rows([(life,en,h.revision,h.generation,h.digest)])
        if q==CLOCK:return Rows([(l.start,)])
        if q==GATE:return Rows(copy.deepcopy(self.gate))
        if q==KEYS:return Rows(copy.deepcopy(self.keys))
        if q.startswith("SELECT h.revision"):return Rows([(h.revision,h.generation,h.digest)])
        if "jsonb_agg" in q:return Rows([(copy.deepcopy(prefix["anchors"]),copy.deepcopy(self.events))])
        if q.startswith("SELECT pg_advisory_xact_lock"):return Rows()
        assert self.mode=="write"
        if q==GENERATE:
            kid,start,issue,deadline,purpose=args
            self.keys.append((kid,purpose,start,issue,deadline,True));self.calls.append("generate")
            return Rows([(bytes([len(self.keys)])*32,)])
        if q.startswith("INSERT INTO bfit_mixed_gate_fixture"):
            self.gate=[(a,s,True,False,False)];return Rows(count=1)
        if "SET revoked=false" in q or "SET revoked=true" in q:
            val="SET revoked=true" in q
            self.keys=[(*k[:5],val) if k[:5]==args else k for k in self.keys];return Rows(count=1)
        if "SET write_enabled=true" in q:
            self.gate=[(a,s,True,True,False)];self.calls.append("open");return Rows(count=1)
        if "SET write_enabled=false" in q:
            if self.fault=="gate-close":raise OSError("synthetic")
            self.gate=[(a,s,True,False,self.gate[0][4])];return Rows(count=1)
        if "SET restore_enabled" in q:
            self.gate=[(a,s,True,False,args[0])];return Rows(count=1)
        raise AssertionError(q)
class API:
    def __init__(self,d):self.d=d;self.values={};self.calls=[]
    def names(self):return set(self.values)
    def create(self,v):
        self.calls.append(tuple(sorted(v)));self.values.update(v)
        if self.d.fault=="staging" and MODE not in v and len(v)>2:raise OSError("synthetic")
    def remove(self,names):
        assert set(names)<=set(self.values)
        for k in names:del self.values[k]
class Response:
    def __init__(self,url,status,v):self.url=url;self.status=status;self.headers={"Content-Type":"application/json","Cache-Control":"no-store"};self.raw=json.dumps(v).encode()
    def geturl(self):return self.url
    def read(self,n):return self.raw[:n]
    def __enter__(self):return self
    def __exit__(self,*_):pass
class HTTP:
    def __init__(self,d,api):self.d=d;self.api=api;self.writes=[];self.control=[];self.preview=False;self.used=False
    def open(self,req,timeout):
        d=self.d;url=req.full_url
        assert d.mode is None and d.held and not d.closed
        def reply(code,v):return Response(url,code,v)
        if url==LOGOUT:
            d.active=0;return reply(204,{})
        assert url in (CONTROL,EDGE) and d.active==1
        q=json.loads(req.data)
        if url==CONTROL:
            op=q["p_operation"]
            life,ir,en,cr,ep=d.state
            if op!="inspect":
                self.control.append(op)
                assert q["p_explicit"] and (q["p_identity_revision"],q["p_consent_revision"],q["p_epoch"])==(ir,cr,ep)
                if op=="enable-sync":assert all(k[5] for k in d.keys) and not d.gate[0][3]
                else:assert not d.gate[0][3] and all(k[5] for k in d.keys)
                d.state=("paused" if op=="pause" else "active",ir+1,op=="enable-sync",cr+1,ep+1)
                life,ir,en,cr,ep=d.state
            return reply(200,{"status":"account-state" if op=="inspect" else "control-applied","lifecycle":life,"identityRevision":ir,"consentRevision":cr,"epoch":ep,"enabled":en,"uploadAuthorized":False,"releaseAdmission":False})
        op=q["operation"];mode=self.api.values.get(MODE,"disabled")
        if op=="qa-runtime-status":
            if mode=="disabled":return reply(503,HOLD)
            expected=q["expected"];actual="read-only-review" if mode=="read-only" and self.api.values.get(PRIVACY)=="enabled" else mode
            if expected["mode"]!=actual:return reply(409,HOLD)
            if mode=="qa-write":
                for field,suffix in (("appendCommitment","APPEND_KEY_HEX"),("transitionCommitment","TRANSITION_KEY_HEX")):
                    assert expected[field]==hashlib.sha256(bytes.fromhex(self.api.values["BFIT_MIXED_QA_"+suffix])).hexdigest()
            return reply(200,VERIFIED)
        if op.endswith("-intent"):
            intent=q["intent"];rec=d.receipts.get(intent["batchId"])
            if not rec or rec[0]!=intent:return reply(409,HOLD)
            return reply(200,rec[1])
        if op in ("transition","append"):
            if not q.get("commands"):return reply(409,HOLD)
            assert mode=="qa-write" and d.gate[0][3] and d.state[2] and all(not k[5] for k in d.keys)
            batch=q["batchId"];assert batch not in self.writes;self.writes.append(batch)
            if d.fault=="append-denied" and op=="append":return reply(409,HOLD)
            h=d.head;assert q["baseRevision"]==h.revision and q["baseDigest"]==h.digest
            end=h.revision+len(q["commands"])+(op=="transition")
            d.payload=json.dumps({"fictional":True,"revision":end});dig=hashraw(d.payload)
            d.head=Head(end,0,dig)
            d.events.extend({"revision":i,"body":{"format":"mixed-history-v1"}} for i in range(h.revision+1,end+1))
            rec={"batchId":batch,"baseRevision":h.revision,"baseDigest":h.digest,"finalRevision":end,"finalDigest":dig,"bundleDigest":"3"*64}
            intent={k:q[k] for k in ("batchId","baseRevision","baseDigest","commands")}
            v={"status":"fixture-receipt-verified","batchId":batch,"revision":end,"digest":dig,"writeAuthorized":False,"releaseAdmission":False,"receipt":rec}
            d.receipts[batch]=(intent,v)
            if d.fault=="lost-transition" and op=="transition":raise OSError("synthetic lost response")
            return reply(200,v)
        if op=="restore-review":
            assert mode=="read-only" and self.api.values[PRIVACY]=="enabled" and d.gate[0][4] and all(k[5] for k in d.keys)
            r=q["review"];h=d.head
            common={"revision":h.revision,"digest":h.digest,"historyVerified":True,"destinationVerified":False,"restoreAuthorized":False,"releaseAdmission":False}
            if r["operation"]=="preview":
                assert not self.preview;self.preview=True
                return reply(200,{**common,"status":"restore-preview","reviewDigest":"2"*64,"expiresInSeconds":120})
            assert self.preview and r["handle"]=="2"*64
            if self.used:return reply(409,HOLD)
            self.used=True
            if d.fault=="restore-lost":raise OSError("synthetic")
            return reply(200,{**common,"status":"restore-copy-reviewed","localRecordsChanged":False,"applyAuthorized":False,"trainingAuthorized":False,"record":{"revision":h.revision,"digest":h.digest,"payload":d.payload}})
        assert op=="training-export" and d.state[0]=="paused" and not d.state[2]
        h=d.head
        return reply(200,{"status":"training-export-reviewed","releaseAdmission":False,"export":{"format":"mixed-history-v1","scope":"training-history-only","head":{"revision":h.revision,"generation":0,"digest":h.digest},"anchors":prefix["anchors"],"events":d.events,"receipts":{k:v[1]["receipt"] for k,v in d.receipts.items()},"completeAccountExport":False,"restoreAuthorized":False,"releaseAdmission":False}})
n=0
def check(v):
    global n
    assert v;n+=1
def run(fault):
    d=DB(fault);api=API(d);http=HTTP(d,api);session=OperatorSession(d,l,sid)
    r=Readback(d,http,a,s,"x.y.z")
    result=None
    with tempfile.TemporaryDirectory() as tmp:
        journal=Path(tmp)/"operator.jsonl"
        try:result=run_attended(session,r,api,device,"5"*64,lambda _:fault!="custody",journal,confirmed=True)
        except Hold:pass
        check(d.closed and not d.held)
        check(journal.is_file())
        events=[json.loads(line) for line in journal.read_text().splitlines()]
        check(events[0]["event"]=="begin")
        check((events[-1]["event"]=="verified-retirement")==bool(result))
        if result:check(events[-1]["outcome"]==result[1])
        check(all(x.get("event") in ("begin","attempt","verified-retirement") for x in events))
    return d,api,http,result
for fault in (None,"lost-transition"):
    d,api,http,result=run(fault)
    check(result==("JOURNEY_VERIFIED","RETIRED_READ_ONLY"));check(d.head.revision==5 and len(http.writes)==2)
    check(http.control==["enable-sync","pause"] and d.active==0);check(set(api.values)==set(CONTEXT_NAMES));check(all(k[5] for k in d.keys) and d.gate==[(a,s,True,False,False)])
for fault in ("custody","staging"):
    d,api,http,result=run(fault)
    check(result is None and d.head==l.baseline and not http.writes and not d.state[2])
    check(not api.values and d.active==0 and all(k[5] for k in d.keys))
for fault,revision in (("append-denied",4),("restore-lost",5)):
    d,api,http,result=run(fault)
    check(result is None and d.head.revision==revision and len(http.writes)==2)
    check(d.active==0 and not d.state[2] and d.gate==[(a,s,True,False,False)])
    check(set(api.values)==set(CONTEXT_NAMES) and all(k[5] for k in d.keys))
d,api,http,result=run("gate-close")
check(result is None and d.gate[0][3] and all(k[5] for k in d.keys))
check(set(api.values)==ALL and d.active==1)
# Invalid attendance or existing journal must stop before acquiring a DB lock
# or invoking any provider operation. Never overwrite recovery evidence.
with tempfile.TemporaryDirectory() as tmp:
    d=DB(None);api=API(d);http=HTTP(d,api);session=OperatorSession(d,l,sid)
    r=Readback(d,http,a,s,"x.y.z")
    journal=Path(tmp)/"existing.jsonl"
    for confirmed,occupied in ((False,False),(True,True)):
        if occupied:journal.write_text("existing evidence")
        try:run_attended(session,r,api,device,"5"*64,lambda _:True,journal,confirmed=confirmed)
        except Hold:check(True)
        else:raise AssertionError("unqualified execution accepted")
        check(not d.held and not d.closed and not d.calls and not api.calls and not http.writes)
    check(journal.read_text()=="existing evidence")
with tempfile.TemporaryDirectory() as tmp:
    bad=Path(tmp)/"plan.json";bad.write_text("{}")
    try:load_plan(bad)
    except Hold:check(True)
    else:raise AssertionError("tampered plan accepted")

# Read-only session bootstrap: provider identity and database session must
# independently corroborate untrusted JWT lookup hints. No socket in rehearsal.
import base64
from bounded_qa_operator_assembly import qualify_local_session,LOCAL_SESSION_SQL,LOCAL_DORMANT_SQL
from bounded_qa_provider_readback import BASE,EMAIL
now=l.start
def local_token(**patch):
    claims={"sub":s,"session_id":sid,"role":"authenticated","aud":"authenticated",
            "iss":BASE+"/auth/v1","iat":now//1000-10,"exp":now//1000+3600}
    claims.update(patch)
    return "x."+base64.urlsafe_b64encode(json.dumps(claims).encode()).decode().rstrip("=")+".z"
class BootstrapDB(DB):
    def execute(self,q,args=()):
        if q==LOCAL_SESSION_SQL:
            assert self.mode=="read" and args==(sid,s,EMAIL)
            return Rows([(a,s,2,0,l.baseline.digest,now,now-(301000 if self.fault=="old-session" else 10000))])
        if q==LOCAL_DORMANT_SQL:
            assert self.mode=="read"
            return Rows([(1 if self.fault=="gate" else 0,0,0,0,0,2 if self.fault=="extra-session" else 1)])
        if q==PINS and self.fault=="pin":return Rows([("drift",)*3])
        return super().execute(q,args)
class BootstrapHTTP:
    def __init__(self,fault):self.fault=fault
    def open(self,req,timeout):
        assert req.full_url==BASE+"/auth/v1/user" and req.get_method()=="GET"
        return Response(req.full_url,401 if self.fault=="denied" else 200,
            {"id":a if self.fault=="foreign" else s,"email":"foreign@example.invalid" if self.fault=="email" else EMAIL})
d=BootstrapDB(None);api=API(d)
sess,readback=qualify_local_session(d,BootstrapHTTP(None),local_token(),api)
check(sess.pid is None and sess.lease.account==a and sess.auth_session==sid)
check(readback.subject==s and sess.lease.baseline==l.baseline)
check(d.mode is None and not d.held and not d.calls and not api.calls)
for fault,patch in [(x,{}) for x in ("old-session","gate","extra-session","pin","denied","foreign","email")]+[
    (None,{"iat":now//1000-301}),(None,{"exp":now//1000+90}),
    (None,{"iss":"https://foreign.example.invalid/auth/v1"}),(None,{"role":"service_role"}),
    (None,{"session_id":"invalid"})]:
    d=BootstrapDB(fault);api=API(d)
    try:qualify_local_session(d,BootstrapHTTP(fault),local_token(**patch),api)
    except Hold:check(True)
    else:raise AssertionError("unsafe bootstrap accepted")
    check(d.mode is None and not d.held and not d.calls and not api.calls)
d=BootstrapDB(None);api=API(d);api.values["BFIT_MIXED_QA_MODE"]="disabled"
try:qualify_local_session(d,BootstrapHTTP(None),local_token(),api)
except Hold:check(True)
else:raise AssertionError("occupied namespace accepted")
check(not d.held and not d.calls and not api.calls)

# Exercise the same attended local session command, with the provider held
# disabled and exact local logout independently confirmed in the DB.
import runpy
local_check=runpy.run_path(str(Path(__file__).with_name("local-qa-final-preflight.py")))
class SessionHTTP(BootstrapHTTP):
    def __init__(self,d,fault):
        super().__init__(fault);self.d=d;self.logout_attempts=0
    def open(self,req,timeout):
        if req.full_url==BASE+"/auth/v1/user":
            return super().open(req,timeout)
        assert self.d.held and self.d.mode is None
        if req.full_url==EDGE:
            return Response(EDGE,200 if self.fault=="runtime" else 503,HOLD)
        assert req.full_url==LOGOUT and req.get_method()=="POST"
        self.logout_attempts+=1
        if self.fault=="logout-unknown":raise OSError("synthetic")
        if self.fault!="session-residue":self.d.active=0
        return Response(LOGOUT,204,{})
for fault in (None,"foreign","runtime","logout-unknown","session-residue"):
    d=BootstrapDB(fault);api=API(d);http=SessionHTTP(d,fault)
    ok=False
    try:ok=local_check["check_local_session"](d,api,http,local_token())
    except (Hold,local_check["Hold"],OSError):pass
    check(ok is (fault is None))
    check(http.logout_attempts==(0 if fault in ("foreign","runtime") else 1))
    check(not d.held and not d.calls and not api.calls)
    check(d.active==(0 if fault is None else 1))
    check(d.closed is (fault!="foreign"))
print(f"BOUNDED_QA_ASSEMBLED_REHEARSAL_PASS; assertions={n}; full_adapter_flow=true; simulated_provider=true; hosted=false")
