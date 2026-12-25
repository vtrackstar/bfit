// Real disposable GoTrue Auth + local mail capture + actual auth.sessions checks.
// Synthetic BFIT account binding, historical SQLite vault and flow. No hosted calls.
import {randomUUID,randomBytes,createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {DatabaseSync} from "node:sqlite";
import {createCustomerCredentialVault} from "./fixtures/historical-credential-vault.mjs";
import {createCustomerPkceFlowStore} from "./fixtures/historical-pkce-flow-store.mjs";
import {createConnectedSessionLifecycle} from "./session-lifecycle.mjs";
import {createProviderCurrentUser} from "./provider-current-user.mjs";
import {createVaultIdentityInspection} from "./vault-identity-inspection.mjs";
import {inspectConnectedIdentity} from "./identity-inspection.mjs";
import {qualifyEnrollment} from "./real-enrollment.test.mjs";
import {qualifyRealConnected} from "./real-connected-stack.test.mjs";
import {createHostedAccountComposition} from "./hosted-account-composition.mjs";
import {connectNativeRealFixtureLane as connectRealFixtureLane} from "./fixtures/native-pg-transport.mjs";
import {createConnectedAuthRoutes} from "./connected-auth-routes.mjs";
const local="http://bfit-real-auth:9999",issuer="https://fictional.supabase.co/auth/v1",mail="http://bfit-real-auth-mail:8025";
const key="sb_publishable_disposable_fixture_only",callback=local+"/callback";
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const must=(v,label)=>{if(!v)throw Error(label);};
const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const claims=t=>JSON.parse(Buffer.from(t.split(".")[1],"base64url").toString("utf8"));
const header=t=>JSON.parse(Buffer.from(t.split(".")[0],"base64url").toString("utf8"));
const refHash=t=>createHash("sha256").update(t).digest("hex");
let count=0,diagnose=false;
const passed=label=>{count++;console.log("PASS "+label);};
// Fixed internal fixture transport only; production issuer validation is unchanged.
// Does not emulate or verify gateway API-key behavior.
const fetcher=(url,o)=>{
 must(typeof url==="string"&&url.startsWith(issuer+"/"),"unexpected fixture issuer");
 const suffix=url.slice(issuer.length);
 must(["/user","/token?grant_type=pkce","/token?grant_type=refresh_token"].includes(suffix),"unexpected provider path");
 return fetch(local+suffix,{...o,redirect:"error"}).then(r=>{
  if(diagnose)console.log("Auth transport check",JSON.stringify({endpoint:suffix,status:r.status,json:r.headers.get("content-type")?.split(";")[0].trim().toLowerCase()==="application/json",cookie:r.headers.has("set-cookie"),redirected:r.redirected}));
  return r;
 });
};
async function api(path,body,token){
 must(path.startsWith("/")&&!path.startsWith("//"),"unexpected local endpoint");
 return fetch(local+path,{method:"POST",headers:{"content-type":"application/json",...(token?{authorization:"Bearer "+token}:{})},body:JSON.stringify(body),redirect:"manual",signal:AbortSignal.timeout(8000)});
}
async function json(r,label){must(r.ok,label+" HTTP "+r.status);return r.json();}
async function messageAfter(seen,email){
 for(let i=0;i<35;i++){
  const list=await json(await fetch(mail+"/api/v1/messages",{signal:AbortSignal.timeout(3000)}),"mail list");
  const m=list.messages?.find(x=>!seen.has(x.ID)&&x.To?.some(v=>v.Address===email));
  if(m){seen.add(m.ID);return json(await fetch(mail+"/api/v1/message/"+encodeURIComponent(m.ID),{signal:AbortSignal.timeout(3000)}),"mail message");}
  await wait(300);
 }
 throw Error("local confirmation mail not received");
}
async function followLocalEmail(message){
 const raw=(message.Text??"")+" "+(message.HTML??"");
 const link=raw.match(/http:\/\/bfit-real-auth:9999\/verify\?[^\s"'<>]+/)?.[0]?.replaceAll("&amp;","&");
 must(link,"missing internal fixture verification link");
 const u=new URL(link);must(u.origin===local&&u.pathname==="/verify","nonlocal verification link refused");
 const r=await fetch(u,{redirect:"manual",signal:AbortSignal.timeout(8000)});
 must(r.status>=300&&r.status<400,"verify redirect expected");
 const loc=r.headers.get("location");must(loc,"missing verification redirect");
 const target=new URL(loc,local);must(target.origin===local&&target.pathname==="/callback","unexpected callback");
 must(!target.searchParams.has("error")&&!new URLSearchParams(target.hash.slice(1)).has("error"),"provider verification error");
 return target;
}
function actualSession(subject,session){
 must(uid(subject)&&uid(session),"invalid database binding");
 // Values are validated UUIDs; fixed SELECT, no caller SQL, on fixture container only.
 must(process.env.BFIT_DISPOSABLE_AUTH_FIXTURE==="1","nonfixture DB refused");
 const sql="SELECT EXISTS(SELECT 1 FROM auth.sessions s JOIN auth.users u ON u.id=s.user_id WHERE s.id='"+session+"'::uuid AND s.user_id='"+subject+"'::uuid AND u.role='authenticated' AND u.is_anonymous IS FALSE AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp()) AND (s.not_after IS NULL OR s.not_after>clock_timestamp()))";
 return execFileSync("psql",["-U","postgres","-At","-v","ON_ERROR_STOP=1","-c",sql],{encoding:"utf8",timeout:5000,stdio:["ignore","pipe","pipe"]}).trim()==="t";
}
must(process.env.BFIT_DISPOSABLE_AUTH_FIXTURE==="1","fixture execution only");
const db=new DatabaseSync(":memory:");
const storage={sql:{exec(s,...a){return {toArray:()=>db.prepare(s).all(...a)}}},transactionSync(fn){db.exec("BEGIN IMMEDIATE");try{const r=fn();db.exec("COMMIT");return r;}catch(e){db.exec("ROLLBACK");throw e;}}};
try{
 const email="fixture-"+randomUUID()+"@example.com",password=randomUUID()+"!A9",seen=new Set();
 const signup=await json(await api("/signup",{email,password}),"signup");
 must(!signup.access_token,"unconfirmed signup unexpectedly issued token");
 const before=await api("/token?grant_type=password",{email,password});
 must(!before.ok,"unconfirmed password login unexpectedly accepted");passed("real signup held until email verification");
 await followLocalEmail(await messageAfter(seen,email));
 const pair=await json(await api("/token?grant_type=password",{email,password}),"verified password sign-in");
 must(typeof pair.access_token==="string"&&header(pair.access_token).alg==="ES256","actual ES256 token required");
 const p=claims(pair.access_token);must(p.iss===issuer&&uid(p.sub)&&uid(p.session_id),"unexpected real claims");
 const subject=p.sub,account=randomUUID();
 const gate=async b=>b.subject===subject&&actualSession(b.subject,b.sessionId)?{subject:b.subject,sessionId:b.sessionId,active:true,restrictedTrial:true,accountId:account,identityRevision:1,lifecycle:"active"}:null;
 const verify=createProviderCurrentUser({enabled:true,issuer,publishableKey:key,fetcher});
 const inspect=t=>inspectConnectedIdentity(t,{isolatedEnabled:true,issuer,verifyProvider:verify,inspectSession:gate});
 // Emit only fixed booleans and status codes, never credentials or PII.
 diagnose=true;
 const proof=await verify(pair.access_token),t=Math.floor(Date.now()/1000);
 console.log("Auth claims check",JSON.stringify({issuer:p.iss===issuer,audience:p.aud==="authenticated",role:p.role==="authenticated",notAnonymous:p.is_anonymous===false,nbfPresent:Object.hasOwn(p,"nbf"),issued:p.iat<=t,unexpired:p.exp>t,proof:!!proof}));
 if(proof){const u=proof.user,confirmed=Date.parse(u.email_confirmed_at);
  console.log("Auth user check",JSON.stringify({sameSubject:u.id===subject,role:u.role==="authenticated",notAnonymous:u.is_anonymous===false,confirmationFinite:Number.isFinite(confirmed),confirmationBeforeNextSecond:confirmed<(t+1)*1000,confirmationAfterFloor:confirmed>t*1000}));
 }
 try{console.log("Auth session check",JSON.stringify({active:actualSession(subject,p.session_id)}));}catch{console.log("Auth session check failed (database query)");throw Error("disposable Auth schema/session check failed");}
 must((await inspect(pair.access_token)).status==="identity-inspected","actual provider identity held");
 diagnose=false;
 passed("real email confirmation, ES256 token and database session accepted");
 const parts=pair.access_token.split(".");const bad=parts[0]+"."+parts[1]+"."+(parts[2][0]==="A"?"B":"A")+parts[2].slice(1);
 must((await inspect(bad)).status==="identity-review-required","forged signature accepted");passed("real Auth rejects modified signature");
 const anonymous=await json(await api("/signup",{}),"anonymous sign-in");
 must((await inspect(anonymous.access_token)).status==="identity-review-required","anonymous user accepted");passed("real anonymous identity excluded");
 const vault=createCustomerCredentialVault({storage,key:await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"])});
 const flows=createCustomerPkceFlowStore({storage,key:await crypto.subtle.generateKey({name:"HMAC",hash:"SHA-256",length:256},false,["sign"])});
 const lifecycle=createConnectedSessionLifecycle({enabled:true,issuer,publishableKey:key,vault,flows,inspectSession:gate,fetcher});
 const flow=await flows.begin({explicit:true,kind:"established-sign-in"});must(flow,"flow creation failed");
 await wait(1200);
 await json(await api("/otp",{email,create_user:false,code_challenge:flow.challenge,code_challenge_method:"s256"}),"PKCE email start");
 const target=await followLocalEmail(await messageAfter(seen,email)),code=target.searchParams.get("code");
 must(uid(code),"actual PKCE code missing");
 const input={code,flowRef:flow.state,browserProof:flow.cookie.split(";")[0].split("=")[1]};
 must((await lifecycle.signIn({...input,browserProof:"b".repeat(64)})).status==="review-required","wrong browser proof accepted");
 const signed=await lifecycle.signIn(input);must(signed.status==="established-sign-in","real PKCE sign-in held");
 must(signed.uploadAuthorized===false&&signed.releaseAdmission===false,"unexpected release authority");
 const ref=refHash(signed.cookie.split(";")[0].split("=")[1]);
 const saved=await vault.get(ref);must(saved&&saved.binding.subject===subject&&saved.binding.account===account,"opaque cookie binding missing");
 must((await lifecycle.signIn(input)).status==="review-required","PKCE replay accepted");
 passed("real PKCE exchange, wrong browser rejection and one-use replay fence");
 const read=createVaultIdentityInspection({enabled:true,vault,issuer,verifyProvider:verify,inspectSession:gate});
 must((await read(ref)).status==="identity-inspected","vault read held");
 passed("encrypted vault resolves real Auth session");
 await wait(2200);
 const refreshed=await lifecycle.renew(saved.binding,{foreground:true,online:true});
 must(refreshed.status==="renewed","real foreground refresh held");
 const current=await vault.get(ref);
 must(current&&current.binding.generation===1&&current.binding.session===saved.binding.session&&current.authorization!==saved.authorization,"rotation binding failed");
 passed("real refresh token rotation preserves identity and advances vault generation");
 const routeOrigin="https://fixture.example.invalid",routeBase=routeOrigin+"/bfit/api/customer-auth/";
 const routeCookie=signed.cookie.split(";")[0];
 const retired=async r=>{const x=db.prepare("SELECT state,nonce,ciphertext FROM customer_credential WHERE ref=?").get(r);return !!x&&x.state==="retired"&&x.nonce===null&&x.ciphertext===null;};
 const routes=createConnectedAuthRoutes({enabled:true,origin:routeOrigin,signIn:lifecycle.signIn,vault,flows,
  verifyRetired:retired,verifyFlowAbsent:async tok=>!db.prepare("SELECT 1 FROM customer_pkce_flow_v1 WHERE browser_hash=?").get(refHash(tok)),
  confirmations:{revokeSession:async r=>r===ref&&await retired(r)},admit:async()=>true,allowStart:async()=>true,
  beginProvider:async()=>false,
  revokeProvider:async a=>{must(await retired(ref),"provider logout before local retirement");return (await api("/logout?scope=local",{},a.slice(7))).ok;}});
 const routeReq=(path,body)=>new Request(routeBase+path,{method:"POST",headers:{origin:routeOrigin,"sec-fetch-site":"same-origin",cookie:routeCookie,...(body?{"content-type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})});
 must((await routes(routeReq("start",{email,explicit:true,kind:"established-sign-in"}))).status===409,"existing session silently replaced");
 const logout=await routes(routeReq("logout"));
 must(logout.status===204&&await retired(ref),"real local/provider logout failed");
 must(!actualSession(current.binding.subject,current.binding.session),"revoked provider session remains active");
 must((await read(ref)).status==="identity-review-required","revoked session still admitted");
 passed("real logout revokes database session and blocks existing credential");
 console.log("PASS "+count+" real Auth scenarios; disposable GoTrue + local SMTP + actual auth tables + encrypted fixture vault; synthetic BFIT account only");
 // Two confirmed real users plus anonymous and previously revoked sessions.
 const email2="fixture-"+randomUUID()+"@example.com",password2=randomUUID()+"!B9";
 await json(await api("/signup",{email:email2,password:password2}),"second signup");
 await followLocalEmail(await messageAfter(seen,email2));
 const secondPair=await json(await api("/token?grant_type=password",{email:email2,password:password2}),"second sign-in");
 const secondProof=await verify(secondPair.access_token);must(secondProof,"second real Auth proof held");
 // Refresh first user's independent password session for predictable freshness.
 const firstPair=await json(await api("/token?grant_type=password",{email,password}),"first fresh sign-in");
 const firstProof=await verify(firstPair.access_token);must(firstProof,"first real Auth proof held");
 // The revoked test uses a third subject, to demonstrate no account created.
 const email3="fixture-"+randomUUID()+"@example.com",password3=randomUUID()+"!C9";
 await json(await api("/signup",{email:email3,password:password3}),"revoked signup");
 await followLocalEmail(await messageAfter(seen,email3));
 const revokedPair=await json(await api("/token?grant_type=password",{email:email3,password:password3}),"revoked sign-in");
 const revokedProof=await verify(revokedPair.access_token);must(revokedProof,"third real Auth proof held");
 must((await api("/logout?scope=local",{},revokedPair.access_token)).ok,"third logout failed");
 await qualifyEnrollment({first:firstProof.claims,second:secondProof.claims,anonymous:claims(anonymous.access_token),revoked:revokedProof.claims,recover:async()=>{
  // Provider capability qualification only; BFIT's own recovery route is not mounted.
  // PKCE verifier stays in this test process, and no token/password is logged.
  const verifier=randomBytes(32).toString("base64url");
  const challenge=createHash("sha256").update(verifier).digest("base64url");
  await wait(1200);
  await json(await api("/recover",{email,code_challenge:challenge,code_challenge_method:"s256"}),"recovery start");
  const target=await followLocalEmail(await messageAfter(seen,email)),code=target.searchParams.get("code");
  must(uid(code),"recovery PKCE code missing");
  const pair=await json(await api("/token?grant_type=pkce",{auth_code:code,code_verifier:verifier}),"recovery code exchange");
  const proof=await verify(pair.access_token);
  must(proof&&proof.claims.sub===subject&&actualSession(subject,proof.claims.session_id),"recovery identity not verified");
  const replay=await api("/token?grant_type=pkce",{auth_code:code,code_verifier:verifier});
  must(!replay.ok,"recovery code replay accepted");
  const replacement=randomUUID()+"!R9";
  const updated=await json(await fetch(local+"/user",{method:"PUT",headers:{"content-type":"application/json",authorization:"Bearer "+pair.access_token},body:JSON.stringify({password:replacement}),redirect:"error",signal:AbortSignal.timeout(8000)}),"password reset");
  must(updated.id===subject,"password reset changed identity");
  must(!(await api("/token?grant_type=password",{email,password})).ok,"old password accepted");
  const recovered=await json(await api("/token?grant_type=password",{email,password:replacement}),"recovered password sign-in");
  const fresh=await verify(recovered.access_token);
  must(fresh&&fresh.claims.sub===subject&&actualSession(subject,fresh.claims.session_id),"recovered session invalid");
  return fresh.claims;
 },qualifyConnected:async binding=>qualifyRealConnected({...binding,issuer,publishableKey:key,fetcher,beginEmail:async challenge=>{
  await wait(1200);
  await json(await api("/otp",{email,create_user:false,code_challenge:challenge,code_challenge_method:"s256"}),"connected stack OTP");
  const target=await followLocalEmail(await messageAfter(seen,email));return target.searchParams.get("code");
 },revokeProvider:async authorization=>(await api("/logout?scope=local",{},authorization.slice(7))).ok,
 revokeAllProvider:async authorization=>(await api("/logout?scope=global",{},authorization.slice(7))).ok,
 createIndependentSession:async()=>{
  // Pinned disposable provider only; never log or persist raw credentials.
  const verifier=randomBytes(32).toString("base64url"),challenge=createHash("sha256").update(verifier).digest("base64url");
  await wait(1200);
  await json(await api("/otp",{email,create_user:false,code_challenge:challenge,code_challenge_method:"s256"}),"independent deletion fixture OTP");
  const target=await followLocalEmail(await messageAfter(seen,email));
  const pair=await json(await api("/token?grant_type=pkce",{auth_code:target.searchParams.get("code"),code_verifier:verifier}),"independent deletion fixture session");
  const proof=await verify(pair.access_token);must(proof&&proof.claims.sub===subject&&actualSession(subject,proof.claims.session_id),"independent deletion session not verified");
  return {claims:proof.claims,refreshRejected:async()=>!(await api("/token?grant_type=refresh_token",{refresh_token:pair.refresh_token})).ok,logout:async()=>(await api("/logout?scope=global",{},pair.access_token)).ok};
 }})});
 // Real first enrollment through the mounted public host after the restricted
 // trial tests. Only this disposable database gate is opened and restored.
 const regEmail="fixture-"+randomUUID()+"@example.com",regOrigin="https://fixture.example.invalid";
 const gateSql=q=>execFileSync("psql",["-U","postgres","-Atq","-v","ON_ERROR_STOP=1","-c",q],{encoding:"utf8",timeout:10000,stdio:["ignore","pipe","pipe"]}).trim();
 const stateKey=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]),flowKey=await crypto.subtle.generateKey({name:"HMAC",hash:"SHA-256",length:256},false,["sign"]);
 let regCallback=null,providerRequests=0;
 const providerTransport=async(url,options)=>{
  const u=new URL(url);
  if(u.pathname.endsWith("/otp")){
   const v=JSON.parse(options.body);must(v.email===regEmail&&v.create_user===true&&v.code_challenge_method==="s256","wrong enrollment provider intent");
   regCallback=new URL(u.searchParams.get("redirect_to"));providerRequests++;
   // Disposable GoTrue allows its internal callback only. Preserve the
   // application state separately, just as the established sign-in fixture.
   return api("/otp",v);
  }
  if(u.pathname.endsWith("/logout"))return api("/logout?scope=local",{},options.headers.authorization.slice(7));
  return fetcher(url,options);
 };
 const config={enabled:true,origin:regOrigin,issuer,publishableKey:key,admissionMode:"public",enrollmentEnabled:true,connectLane:connectRealFixtureLane,key:stateKey,flowKey,fetcher:providerTransport,admit:async()=>gateSql("SELECT enabled FROM bfit_account.customer_release_gate WHERE singleton")==="t",allowStart:async()=>true,allowRenew:async()=>true};
 const make=()=>createHostedAccountComposition(config).mount({catalog:{},openHistory:async()=>null});
 let host=make();
 const call=(path,cookie,body)=>host.fetch(new Request(regOrigin+"/bfit/api/customer-auth/"+path,{method:"POST",headers:{origin:regOrigin,"sec-fetch-site":"same-origin",...(cookie?{cookie}:{}),...(body?{"content-type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})}),{});
 const status=cookie=>host.fetch(new Request(regOrigin+"/bfit/api/connected-account",{headers:cookie?{cookie}:{}}),{});
 must(!(await (await status()).json()).enrollmentAvailable,"closed gate advertised signup");
 must((await call("browser")).status===503,"closed gate bootstrap");
 gateSql("UPDATE bfit_account.customer_release_gate SET enabled=true");
 try{
  must((await (await status()).json()).enrollmentAvailable===true,"open gate missing signup");
  const bootstrap=await call("browser");must(bootstrap.status===204,"registration browser setup");
  const browserCookie=bootstrap.headers.get("set-cookie").split(";")[0];
  const start=await call("start",browserCookie,{email:regEmail,explicit:true,kind:"first-enrollment"});must(start.status===202&&providerRequests===1,"registration mail start");
  const flowCookie=start.headers.get("set-cookie").split(";")[0];
  const target=await followLocalEmail(await messageAfter(seen,regEmail));regCallback.searchParams.set("code",target.searchParams.get("code"));
  host=make();
  const callback=()=>host.fetch(new Request(regCallback,{headers:{cookie:browserCookie+"; "+flowCookie}}),{});
  const signed=await callback();must(signed.status===303,"registration callback");
  const customerCookie=signed.headers.getSetCookie().find(c=>c.startsWith("__Host-bfit-customer=")).split(";")[0];
  const both=browserCookie+"; "+customerCookie;
  must((await (await status(both)).json()).status==="account-ready","registration account readback");
  must(gateSql("SELECT count(*) FROM bfit_account.identity i JOIN auth.users u ON u.id=i.auth_subject JOIN bfit_training_candidate.consent c USING(account_id) WHERE u.email='"+regEmail+"' AND i.revision=1 AND NOT c.enabled AND c.revision=0 AND c.epoch=1")==="1","registration consent defaults");
  must((await callback()).status===409,"registration replay");
  must((await call("logout",both)).status===204,"registration logout");
  passed("mounted first-enrollment email PKCE creates one independent account, no sync or payment, rejects replay and signs out");
 }finally{gateSql("UPDATE bfit_account.customer_release_gate SET enabled=false");}
}finally{db.close();}
