"""Mock connections only. No credentials or network."""
import importlib.util,sys,json
from pathlib import Path
root=Path(__file__).parent
def load(name,file):
    s=importlib.util.spec_from_file_location(name,root/file);m=importlib.util.module_from_spec(s);sys.modules[name]=m;s.loader.exec_module(m);return m
c=load("bounded_qa_operator_core","bounded-qa-operator-core.py")
a=load("readback","bounded_qa_provider_readback.py")
n=0
def check(v):
    global n
    assert v;n+=1
def hold(f):
    try:f()
    except c.Hold:check(True)
    else:raise AssertionError("failed open")
account="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";subject="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
class Rows:
    def __init__(self,rows):self.rows=rows
    def fetchone(self):return self.rows[0]
    def fetchall(self):return self.rows
class DB:
    def __init__(self):self.ro=False;self.fault=None;self.rollbacks=0
    def rollback(self):self.ro=False;self.rollbacks+=1
    def execute(self,q,args=()):
        if q=="SET TRANSACTION READ ONLY":self.ro=True;return
        assert self.ro
        if q=="SHOW transaction_read_only":return Rows([("off" if self.fault=="ro" else "on",)])
        assert q.startswith("SELECT")
        if "h.revision,h.generation" in q:
            assert args==(account,subject,a.EMAIL)
            return Rows([] if self.fault=="head" else [(2,0,"1"*64)])
        if "clock_timestamp" in q:return Rows([(1796950000000,)])
        if "jsonb_agg" in q:
            assert args==(account,subject,a.EMAIL)
            return Rows([([{"revision":1}],[{"body":{"format":"native"}}])])
        raise AssertionError("unexpected SQL")
class Response:
    def __init__(self,url,body,status=200,headers=None):
        self.url=url;self.body=body;self.status=status;self.headers=headers or {"Content-Type":"application/json","Cache-Control":"no-store"}
    def __enter__(self):return self
    def __exit__(self,*_):pass
    def geturl(self):return self.url
    def read(self,n):return self.body[:n]
class Opener:
    def __init__(self):self.fault=None;self.calls=[]
    def open(self,req,timeout):
        self.calls.append((req.full_url,json.loads(req.data)))
        assert req.full_url in (a.EDGE,a.CONTROL) and req.get_method()=="POST"
        assert req.get_header("Authorization")=="Bearer x.y.z"
        status=503 if self.fault=="hold" else 200
        raw=b'{"x":1,"x":2}' if self.fault=="duplicate" else b'{"x":NaN}' if self.fault=="nan" else b' '*(a.LIMIT+1) if self.fault=="bound" else json.dumps(a.HOLD if self.fault=="hold" else {"status":"mock"}).encode()
        return Response("https://other.invalid" if self.fault=="redirect" else req.full_url,raw,status,{"Content-Type":"application/json","Cache-Control":"public"} if self.fault=="cache" else None)
db=DB();op=Opener();r=a.Readback(db,op,account,subject,"x.y.z")
check(r.head()==c.Head(2,0,"1"*64));check(not db.ro)
check(r.now()==1796950000000);check(r.native_prefix()["events"][0]["body"]["format"]=="native")
check(r.inspect()=={"status":"mock"});check(op.calls[-1][1]["p_operation"]=="inspect")
check(r.export()=={"status":"mock"});check(op.calls[-1][1]=={"operation":"training-export","explicit":True})
intent={"batchId":"fixture-provider-qa","baseRevision":2,"baseDigest":"1"*64,"commands":[{}]}
check(r.lookup({"operation":"transition-intent","intent":intent})=={"status":"mock"})
before=len(op.calls);hold(lambda:r.lookup({"operation":"append","intent":intent}));check(len(op.calls)==before)
for fault in ("ro","head"):db.fault=fault;hold(r.head);check(not db.ro)
db.fault=None
for fault in ("redirect","duplicate","nan","bound","cache"):op.fault=fault;hold(r.export)
op.fault="hold";check(r.export()==a.HOLD)
hold(lambda:a.Readback(db,op,account,account,"x.y.z"))
hold(lambda:a.Readback(db,op,account,subject,"bad"))
print(f"BOUNDED_QA_READBACK_PASS; assertions={n}; mock_only=true; live_writes=false")
