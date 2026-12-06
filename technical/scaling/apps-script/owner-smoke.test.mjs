import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const source=readFileSync(new URL("./OwnerSmokeTest.gs",import.meta.url),"utf8");
function fixture({email="trainwithbfit@gmail.com",quota=1,locked=true,fail=false}={}){
 const props=new Map(),calls=[],logs=[];
 const c=vm.createContext({
 Session:{getEffectiveUser:()=>({getEmail:()=>email})},
 LockService:{getScriptLock:()=>({tryLock:()=>locked,releaseLock:()=>calls.push("unlock")})},
 PropertiesService:{getScriptProperties:()=>({getProperty:k=>props.get(k),setProperty:(k,v)=>props.set(k,v)})},
 MailApp:{getRemainingDailyQuota:()=>quota,sendEmail:args=>{calls.push(args);if(fail)throw Error("provider");}},
 console:{log:message=>logs.push(message)}
 });
 vm.runInContext(source,c);
 return {run:()=>c.bfitOwnerEmailSmokeTest(),status:()=>c.bfitOwnerEmailSmokeStatus(),props,calls,logs};
}
test("only business owner receives one message",()=>{
 const f=fixture();assert.match(f.run(),/submitted/);assert.equal(f.calls[0].to,"trainwithbfit@gmail.com");
 assert.equal(f.calls[0].name,"Coach Bryan");assert.throws(f.run,/earlier test/);
 assert.equal(f.calls.filter(x=>typeof x==="object").length,1);
});
test("wrong account, quota, or lock sends nothing",()=>{
 for(const opts of [{email:"other@example.invalid"},{quota:0},{locked:false}]){
  const f=fixture(opts);assert.throws(f.run);assert.equal(f.calls.filter(x=>typeof x==="object").length,0);
 }
});
test("uncertain send cannot be repeated",()=>{
 const f=fixture({fail:true});assert.throws(f.run,/uncertain/);
 assert.equal(f.props.get("BFIT_OWNER_EMAIL_SMOKE_V1"),"uncertain");assert.throws(f.run,/earlier test/);
 assert.equal(f.calls.filter(x=>typeof x==="object").length,1);
});
test("owner status reports quota and reservation without sending or writing",()=>{
 const f=fixture({quota:12});
 assert.equal(f.status().state,"unused");
 assert.equal(f.props.size,0);
 f.props.set("BFIT_OWNER_EMAIL_SMOKE_V1","uncertain");
 f.status();
 assert.deepEqual(JSON.parse(f.logs.at(-1)),{state:"uncertain",remainingDailyRecipients:12});
 assert.deepEqual([...f.props.values()],["uncertain"]);
 assert.deepEqual(f.calls,[]);
 const other=fixture({email:"other@example.invalid"});
 assert.throws(other.status,/BFit business account/);
 assert.deepEqual(other.logs,[]);
});
