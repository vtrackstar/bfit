"""Synthetic PostgreSQL qualification of the attended provisioning script.
No real provider requests. Actual SCRAM login, role fences and failure cleanup.
"""
import os,runpy,types
from pathlib import Path
import psycopg
from psycopg import sql
assert os.environ.get("CI")=="true" and os.environ.get("BFIT_LOCAL_PROVISION_FIXTURE")=="1"
p=runpy.run_path(str(Path(__file__).with_name("local-customer-runtime-provision.py")))
g=p["provision_locked"].__globals__
assert g["PROJECT"]=="plymigufepnnlzgybpuh"
lanes=p["LANES"]; names=p["NAMES"]
def connect(ca,user,password,port):
 assert port==6543 and user in [x[0] for x in lanes.values()]
 return psycopg.connect(host="127.0.0.1",port=5432,dbname="bfit_synthetic",user=user,password=password,connect_timeout=5,autocommit=True)
g["connect"]=connect
class API:
 def __init__(self,fail=False):self.data={};self.fail=fail
 def names(self):return set(self.data)
 def create(self,v):
  assert not set(v)&self.names()
  self.data.update(v)
  if self.fail and "BFIT_CUSTOMER_RUNTIME_PROBE" in v:raise p["Hold"]("synthetic ambiguous response")
 def remove(self,n):
  for k in n:self.data.pop(k)
with psycopg.connect("postgresql://bfit_fixture:local_fixture_only@127.0.0.1:5432/bfit_synthetic",autocommit=True) as db:
 assert db.execute("SELECT current_database()").fetchone()==("bfit_synthetic",)
 with db.transaction():
  db.execute("CREATE SCHEMA bfit_account; CREATE SCHEMA bfit_customer_state")
  db.execute("CREATE TABLE bfit_account.customer_release_gate(singleton boolean primary key,enabled boolean not null); INSERT INTO bfit_account.customer_release_gate VALUES(true,false)")
  db.execute("CREATE TABLE bfit_account.qa_native_subject(subject uuid primary key); INSERT INTO bfit_account.qa_native_subject VALUES('11111111-1111-4111-8111-111111111111')")
  for name in ("credential","confirmation","pkce_flow"):db.execute(sql.SQL("CREATE TABLE bfit_customer_state.{}(id int)").format(sql.Identifier(name)))
  for login,role in lanes.values():
   db.execute(sql.SQL("CREATE ROLE {} NOLOGIN NOINHERIT").format(sql.Identifier(role)))
   db.execute(sql.SQL("CREATE ROLE {} NOLOGIN NOINHERIT").format(sql.Identifier(login)))
   db.execute(sql.SQL("GRANT {} TO {} WITH ADMIN FALSE, INHERIT FALSE, SET TRUE").format(sql.Identifier(role),sql.Identifier(login)))
 a=API()
 p["provision_locked"](db,a,None,"fictional-ca")
 assert a.names()==names
 assert db.execute("SELECT count(*) FROM pg_roles WHERE rolname=ANY(%s) AND rolcanlogin",([x[0] for x in lanes.values()],)).fetchone()==(5,)
 for k,(login,role) in lanes.items():p["test_connection"](None,login,role,a.data["BFIT_CUSTOMER_DB_"+k])
 try:p["provision_locked"](db,a,None,"fictional-ca")
 except p["Hold"]:pass
 else:raise AssertionError("overwrite allowed")
 p["cleanup"](db,a)
 assert not a.names()
 assert db.execute("SELECT count(*) FROM pg_roles WHERE rolname=ANY(%s) AND rolcanlogin",([x[0] for x in lanes.values()],)).fetchone()==(0,)
 b=API(fail=True)
 try:p["provision_locked"](db,b,None,"fictional-ca")
 except p["Hold"]:pass
 else:raise AssertionError("ambiguous response accepted")
 assert not b.names()
 assert db.execute("SELECT count(*) FROM pg_roles WHERE rolname=ANY(%s) AND rolcanlogin",([x[0] for x in lanes.values()],)).fetchone()==(0,)
 assert db.execute("SELECT enabled FROM bfit_account.customer_release_gate").fetchone()==(False,)
 # Probe HTTP contract, exact synthetic result, local logout on success/hold.
 g["getpass"]=types.SimpleNamespace(getpass=lambda _: "fictional-only")
 seen=[]
 def request(url,method,headers,payload=None,status=200):
  seen.append((url,status))
  if "/token?" in url:return {"access_token":"fictional.fake.token"}
  if "/logout?" in url:return None
  return {"status":"hosted-runtime-connections-verified","lanes":5,"releaseAdmission":False,"trainingWrites":False}
 g["request"]=request
 p["probe"]()
 assert len(seen)==3 and "/logout?scope=local" in seen[-1][0] and seen[-1][1]==204
 print("BFIT_LOCAL_CUSTOMER_RUNTIME_PROVISION_PASS; actual_scram=true; five_logins=true; cleanup=true; probe_mock=true; hosted=false")
