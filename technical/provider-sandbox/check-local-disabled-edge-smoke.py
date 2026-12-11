"""Offline tests, no hosted requests, no real credential values."""
import importlib.util,io,json,pathlib,contextlib
spec=importlib.util.spec_from_file_location("smoke",pathlib.Path(__file__).with_name("local-disabled-edge-smoke.py"))
s=importlib.util.module_from_spec(spec);spec.loader.exec_module(s)
class Response(io.BytesIO):
    def __init__(self,status,body,url=s.URL,headers=None):
        super().__init__(body);self.status=status;self.url=url;self.headers=headers or {}
    def geturl(self):return self.url
class Fake:
    def __init__(self,*responses):self.responses=list(responses);self.requests=[]
    def open(self,request,timeout):
        assert timeout==10 and request.full_url==s.URL and request.get_method()=="POST" and request.data==b"{}"
        self.requests.append(request)
        return self.responses.pop(0)
def valid(status=503,body=None,headers=None):
    return Response(status,json.dumps(s.HOLD).encode() if body is None else body,headers={"Cache-Control":"no-store"} if headers is None else headers)
def deny(f,token=None,key=None):
    try:s.verify(f,token,key)
    except s.Hold:pass
    else:raise AssertionError("unexpected admission")
with contextlib.redirect_stdout(io.StringIO()):
    f=Fake(valid(401),valid())
    assert s.verify(f,"a.b.c","sb_publishable_synthetic")
    assert f.requests[0].get_header("Authorization") is None and f.requests[1].get_header("Authorization")=="Bearer a.b.c"
    assert not s.verify(Fake(valid(401)))
    deny(Fake(valid(200)))
    deny(Fake(valid(401),valid(200)),"a.b.c","sb_publishable_synthetic")
    deny(Fake(valid(401),valid(body=b'{"releaseAdmission":true}')),"a.b.c","sb_publishable_synthetic")
    deny(Fake(valid(401),valid(headers={})),"a.b.c","sb_publishable_synthetic")
    deny(Fake(valid(401),Response(503,b"x",url="https://fixture.invalid")),"a.b.c","sb_publishable_synthetic")
    deny(Fake(valid(401),valid(body=b"x"*2049)),"a.b.c","sb_publishable_synthetic")
    deny(Fake(valid(401)),"a.b.c","service_role_invalid")
print("LOCAL_DISABLED_EDGE_SMOKE_FIXTURE_PASS; no_network=true; no_real_credentials=true")
