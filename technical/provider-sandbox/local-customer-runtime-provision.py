"""Attended dormant runtime credential provisioning; no customer activation.
Run locally only, with previously verified scoped PAT, DB password and CA.
No credentials printed, persisted locally, included in process arguments,
or sent to GitHub. Default is plan-only. Do not retry an ambiguous failure.
"""
import argparse,base64,getpass,hashlib,hmac,json,re,secrets,ssl,sys
from pathlib import Path
from urllib.request import Request,build_opener,ProxyHandler,HTTPSHandler,HTTPRedirectHandler
PROJECT="plymigufepnnlzgybpuh"
POOL="aws-2-us-east-1.pooler.supabase.com"
BASE="https://"+PROJECT+".supabase.co"
API="https://api.supabase.com/v1/projects/"+PROJECT+"/secrets"
PUBLIC_KEY="sb_publishable_Yxmfhv1caCkF68bmulXYEA_jkvaxCuA"
LANES={"CONTROL":("bfit_customer_control_login","bfit_customer_control_gateway"),"RECEIPT":("bfit_customer_receipt_login","bfit_customer_receipt_gateway"),"HISTORY":("bfit_customer_history_login","bfit_customer_history_gateway"),"WRITER":("bfit_customer_native_write_login","bfit_customer_native_write_gateway"),"STATE":("bfit_customer_state_login","bfit_customer_state_gateway")}
NAMES={*("BFIT_CUSTOMER_DB_"+k for k in LANES),"BFIT_CUSTOMER_DB_CA","BFIT_CUSTOMER_VAULT_KEY","BFIT_CUSTOMER_FLOW_KEY","BFIT_CUSTOMER_PUBLISHABLE_KEY","BFIT_CUSTOMER_PROBE_SUBJECT","BFIT_CUSTOMER_RUNTIME_PROBE"}
class Hold(Exception):pass
class NoRedirect(HTTPRedirectHandler):
 def redirect_request(self,*args,**kwargs):return None
def opener():
 ctx=ssl.create_default_context();ctx.minimum_version=ssl.TLSVersion.TLSv1_2
 return build_opener(ProxyHandler({}),HTTPSHandler(context=ctx),NoRedirect())
def request(url,method,headers,payload=None,status=200):
 raw=None if payload is None else json.dumps(payload,separators=(",",":")).encode()
 req=Request(url,data=raw,method=method,headers={**headers,"accept":"application/json","content-type":"application/json"})
 try:
  with opener().open(req,timeout=25) as r:
   if r.geturl()!=url or r.status!=status:raise Hold("unexpected response")
   out=r.read(262145)
   if len(out)>262144:raise Hold("response bound")
   return json.loads(out) if out and (method=="GET" or url!=API) else None
 except Exception:raise Hold("private request failed; no retry") from None
class SecretAPI:
 def __init__(self,pat):
  if not re.fullmatch(r"sbp_fc[A-Za-z0-9_-]{12,500}",pat):raise Hold("use existing scoped PAT")
  self.headers={"authorization":"Bearer "+pat}
 def names(self):
  r=request(API,"GET",self.headers)
  if not isinstance(r,list) or len(r)>1000:raise Hold("secret metadata")
  names=[x.get("name") for x in r if isinstance(x,dict)]
  if len(names)!=len(r) or any(not isinstance(n,str) for n in names) or len(set(names))!=len(names):raise Hold("secret metadata")
  return set(names)
 def create(self,values):request(API,"POST",self.headers,[{"name":k,"value":v} for k,v in values.items()],201)
 def remove(self,names):request(API,"DELETE",self.headers,sorted(names))
def connect(ca,user,password,port):
 import psycopg
 return psycopg.connect(host=POOL,port=port,dbname="postgres",user=user+"."+PROJECT,password=password,sslmode="verify-full",sslrootcert=str(ca),connect_timeout=8,prepare_threshold=None,autocommit=True)
def verifier(password):
 salt=secrets.token_bytes(16);rounds=4096
 key=hashlib.pbkdf2_hmac("sha256",password.encode(),salt,rounds)
 client=hmac.digest(key,b"Client Key","sha256");stored=hashlib.sha256(client).digest();server=hmac.digest(key,b"Server Key","sha256")
 b64=lambda b:base64.b64encode(b).decode()
 return f"SCRAM-SHA-256${rounds}:{b64(salt)}${b64(stored)}:{b64(server)}"
def gate(db):
 if db.execute("SELECT enabled FROM bfit_account.customer_release_gate WHERE singleton").fetchall()!=[(False,)]:raise Hold("customer gate not dormant")
def preflight(db):
 gate(db)
 if db.execute("SELECT (SELECT count(*) FROM bfit_customer_state.credential)+(SELECT count(*) FROM bfit_customer_state.confirmation)+(SELECT count(*) FROM bfit_customer_state.pkce_flow)").fetchone()!=(0,):raise Hold("runtime state already in use")
 for login,gateway in LANES.values():
  row=db.execute("SELECT NOT (rolcanlogin OR rolinherit OR rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls), (SELECT count(*) FROM pg_auth_members WHERE member=r.oid), EXISTS(SELECT 1 FROM pg_auth_members m JOIN pg_roles g ON g.oid=m.roleid WHERE m.member=r.oid AND g.rolname=%s AND NOT m.admin_option AND NOT m.inherit_option AND m.set_option) FROM pg_roles r WHERE rolname=%s",(gateway,login)).fetchone()
  if row!=(True,1,True):raise Hold("dormant login membership drift")
 rows=db.execute("SELECT subject::text FROM bfit_account.qa_native_subject").fetchall()
 if len(rows)!=1 or not re.fullmatch(r"[0-9a-f-]{36}",rows[0][0]):raise Hold("disposable QA subject unavailable")
 return rows[0][0]
def test_connection(ca,login,gateway,password):
 from psycopg import sql
 with connect(ca,login,password,6543) as db,db.transaction():
  db.execute("SET TRANSACTION READ ONLY")
  if db.execute("SELECT current_user::text,session_user::text").fetchone()!=(login,login):raise Hold("runtime identity mismatch")
  db.execute(sql.SQL("SET LOCAL ROLE {}").format(sql.Identifier(gateway)))
  if db.execute("SELECT current_user::text").fetchone()!=(gateway,):raise Hold("runtime gateway mismatch")
def cleanup(db,api):
 from psycopg import sql
 # Never change a role or remove a secret if real customer admission changed.
 gate(db)
 with db.transaction():
  for login,_ in LANES.values():db.execute(sql.SQL("ALTER ROLE {} NOLOGIN PASSWORD NULL").format(sql.Identifier(login)))
 # Runtime flag removed with the rest; disabled DB logins are primary fence.
 found=api.names()&NAMES
 if found:api.remove(found)
 if api.names()&NAMES:raise Hold("secret cleanup not verified")
def provision(args):
 from psycopg import sql
 ca=args.ca.resolve()
 pem=ca.read_text(encoding="ascii")
 if len(pem)>16384 or not pem.startswith("-----BEGIN CERTIFICATE-----") or not pem.strip().endswith("-----END CERTIFICATE-----"):raise Hold("official CA required")
 api=SecretAPI(getpass.getpass("Existing project-scoped Supabase PAT (local only): "))
 password=getpass.getpass("Existing database password (local only): ")
 with connect(ca,"postgres",password,5432) as db:
  password=None
  if not db.execute("SELECT pg_try_advisory_lock(58241029,41211)").fetchone()[0]:raise Hold("provision lease unavailable")
  try:provision_locked(db,api,ca,pem)
  finally:
   try:db.execute("SELECT pg_advisory_unlock(58241029,41211)")
   except Exception:pass
def provision_locked(db,api,ca,pem):
  from psycopg import sql
  with db.transaction():
   db.execute("SET TRANSACTION READ ONLY")
   subject=preflight(db)
  if api.names()&NAMES:raise Hold("runtime secret names already exist; do not overwrite")
  values={"BFIT_CUSTOMER_DB_"+k:secrets.token_hex(32) for k in LANES}
  values.update(BFIT_CUSTOMER_DB_CA=pem,BFIT_CUSTOMER_VAULT_KEY=secrets.token_hex(32),BFIT_CUSTOMER_FLOW_KEY=secrets.token_hex(32),BFIT_CUSTOMER_PUBLISHABLE_KEY=PUBLIC_KEY,BFIT_CUSTOMER_PROBE_SUBJECT=subject)
  attempted=False
  try:
   attempted=True;api.create(values)
   if api.names()&NAMES!=set(values):raise Hold("secret metadata mismatch")
   with db.transaction():
    preflight(db)
    for k,(login,_) in LANES.items():
     # SQL contains SCRAM verifier, not plaintext password. Never print either.
     db.execute(sql.SQL("ALTER ROLE {} LOGIN PASSWORD {}").format(sql.Identifier(login),sql.Literal(verifier(values["BFIT_CUSTOMER_DB_"+k]))))
   for k,(login,gateway) in LANES.items():test_connection(ca,login,gateway,values["BFIT_CUSTOMER_DB_"+k])
   gate(db)
   # Arm only the explicitly authenticated disposable operator probe.
   api.create({"BFIT_CUSTOMER_RUNTIME_PROBE":"enabled"})
   if api.names()&NAMES!=NAMES:raise Hold("probe secret metadata mismatch")
   print("CUSTOMER_RUNTIME_PROVISIONED; five_tls_logins=verified; customer_gate=disabled; hosted_edge_probe=pending",flush=True)
  except BaseException:
   if attempted:
    try:cleanup(db,api);print("CUSTOMER_RUNTIME_PROVISION_HOLD; cleanup=verified; customer_gate=disabled",flush=True)
    except BaseException:print("CUSTOMER_RUNTIME_PROVISION_HOLD; cleanup=unverified; do_not_retry",flush=True)
   raise Hold("provisioning stopped") from None
def probe():
 # Only the previously created fictional QA identity may run this check.
 # Always revoke the exact newly issued session on exit.
 token=None
 try:
  session=request(BASE+"/auth/v1/token?grant_type=password","POST",{"apikey":PUBLIC_KEY},{"email":"bfit-qa-test@example.com","password":getpass.getpass("Existing disposable QA account password (local only): ")})
  token=session.get("access_token") if isinstance(session,dict) else None
  if not isinstance(token,str) or len(token)>8192 or not re.fullmatch(r"[A-Za-z0-9_-]+[.][A-Za-z0-9_-]+[.][A-Za-z0-9_-]+",token):raise Hold("QA token format")
  result=request(BASE+"/functions/v1/bfit-customer-runtime","POST",{"apikey":PUBLIC_KEY,"authorization":"Bearer "+token},{"operation":"verify-connections"})
  if result!={"status":"hosted-runtime-connections-verified","lanes":5,"releaseAdmission":False,"trainingWrites":False}:raise Hold("hosted result held")
  print("HOSTED_CUSTOMER_RUNTIME_CONNECTIONS_PASS; five_lanes=true; customer_activation=false",flush=True)
 finally:
  if token and isinstance(token,str):
   request(BASE+"/auth/v1/logout?scope=local","POST",{"apikey":PUBLIC_KEY,"authorization":"Bearer "+token},status=204)
   print("DISPOSABLE_PROBE_SESSION_LOGOUT_PASS",flush=True)
def main():
 p=argparse.ArgumentParser();p.add_argument("--ca",type=Path,default=Path("prod-ca-2021.crt"));m=p.add_mutually_exclusive_group();m.add_argument("--provision",action="store_true");m.add_argument("--probe",action="store_true")
 args=p.parse_args()
 if args.probe:
  if not sys.stdin.isatty():raise Hold("interactive local terminal required")
  probe();return
 if not args.provision:
  # Offline known-vector sanity without secrets.
  v=verifier("fictional-only");assert v.startswith("SCRAM-SHA-256$4096:") and len(v.split("$"))==3
  print("PLAN ONLY; five dormant roles; local credential prompts; no network or changes");return
 if not sys.stdin.isatty():raise Hold("interactive local terminal required")
 provision(args)
if __name__=="__main__":
 try:main()
 except BaseException:
  print("CUSTOMER_RUNTIME_HOLD; no secret details printed; check previous marker; do not retry",file=sys.stderr);sys.exit(1)
