// Test-only psql bridge. Fixed localhost fixture and credentials, no host
// routing, no production parameter binding. Never use with live SQL or data.
import {spawn} from "node:child_process";
import {createInterface} from "node:readline";
import {randomUUID} from "node:crypto";
const literal=v=>{
 if(v===null)return "NULL";
 if(typeof v==="boolean")return v?"TRUE":"FALSE";
 if(typeof v==="number"&&Number.isSafeInteger(v))return String(v);
 if(typeof v==="string"&&v.length<=20000&&!/[\u0000\r\n\\]/.test(v))return "'"+v.replaceAll("'","''")+"'";
 // Nested JSON contains backslashes. Encode fixture strings as hex rather
 // than interpolating SQL escape sequences; still bounded local-only.
 if(typeof v==="string"&&v.length<=20000&&!v.includes("\u0000"))return "convert_from(decode('"+Buffer.from(v,"utf8").toString("hex")+"','hex'),'UTF8')";
 throw Error("unsupported fixture SQL parameter");
};
export function connectFixtureState(lane){
 if(process.env.BFIT_DISPOSABLE_STATE_FIXTURE!=="1"||lane!=="state")throw Error("fixture only");
 return connect("bfit_customer_state_login","bfit_connected_identity_fixture","disposable_state_fixture_only");
}
export function connectFixtureBillingInbox(lane){
 if(process.env.BFIT_DISPOSABLE_STATE_FIXTURE!=="1"||lane!=="billing-inbox")throw Error("billing fixture only");
 return connect("bfit_billing_inbox_login","bfit_connected_identity_fixture","disposable_billing_inbox_only");
}
export function connectFixtureBillingRuntime(lane){
 if(process.env.BFIT_DISPOSABLE_STATE_FIXTURE!=="1"||!["reader","worker","device"].includes(lane))throw Error("billing runtime fixture only");
 return connect("bfit_billing_runtime_"+lane+"_login","bfit_connected_identity_fixture","disposable_billing_runtime_"+lane+"_only");
}
export function connectRealFixtureLane(lane){
 if(process.env.BFIT_DISPOSABLE_AUTH_FIXTURE!=="1"||!["control","state","history","writer","receipt"].includes(lane))throw Error("real fixture only");
 if(lane==="writer")return connect("bfit_customer_native_write_login","postgres","disposable_writer_fixture_only");
 if(lane==="receipt")return connect("bfit_customer_receipt_login","postgres","disposable_receipt_fixture_only");
 if(lane==="history")return connect("bfit_customer_history_login","postgres","disposable_history_fixture_only");
 return connect(lane==="control"?"bfit_customer_control_login":"bfit_customer_state_login","postgres",lane==="control"?"disposable_control_fixture_only":"disposable_state_fixture_only");
}
function connect(user,database,password){
 const proc=spawn("psql",["-X","-h","127.0.0.1","-p","5432","-U",user,"-d",database,"-Atq","-v","ON_ERROR_STOP=1"],{env:{PATH:process.env.PATH,PGPASSWORD:password,PGCONNECT_TIMEOUT:"3"},stdio:["pipe","pipe","pipe"]});
 let pending=null,closed=false;
 const reject=()=>{closed=true;if(pending){clearTimeout(pending.timer);const p=pending;pending=null;p.reject(Error("fixture SQL transport failed"));}};
 proc.on("error",reject);proc.on("exit",reject);proc.stdin.on("error",reject);proc.stderr.resume();
 const reader=createInterface({input:proc.stdout,crlfDelay:Infinity});
 reader.on("line",line=>{
  if(!pending)return;
  if(line!==pending.marker){pending.lines.push(line);return;}
  const p=pending;pending=null;clearTimeout(p.timer);
  try{p.resolve(p.rows?JSON.parse(p.lines.join("\n")):[]);}catch{p.reject(Error("fixture SQL output invalid"));}
 });
 return {async query(statement,args=[]){
  if(closed||pending||typeof statement!=="string"||!Array.isArray(args)||statement.includes(";")||statement.includes("\\")||/[\r\n]/.test(statement))throw Error("fixture query held");
  const sql=statement.replace(/\$(\d+)/g,(_,n)=>{const i=Number(n)-1;if(i<0||i>=args.length)throw Error("missing fixture parameter");return literal(args[i]);});
  let command=sql,rows=false;
  if(/^SELECT /i.test(sql)){rows=true;command="SELECT coalesce(json_agg(row_to_json(bfit_result)),'[]'::json)::text FROM ("+sql+") bfit_result";}
  else if(/^(INSERT|UPDATE|DELETE) /i.test(sql)&&/ RETURNING /i.test(sql)){rows=true;command="WITH bfit_result AS ("+sql+") SELECT coalesce(json_agg(row_to_json(bfit_result)),'[]'::json)::text FROM bfit_result";}
  else if(!/^(BEGIN|COMMIT|ROLLBACK|SET LOCAL |RESET ROLE|INSERT |UPDATE |DELETE )/i.test(sql))throw Error("unexpected fixture statement");
  return new Promise((resolve,rejectPromise)=>{const marker="BFIT_DONE_"+randomUUID().replaceAll("-","");const timer=setTimeout(()=>{reject();proc.kill();},8000);pending={marker,lines:[],rows,resolve,reject:rejectPromise,timer};proc.stdin.write(command+";\n\\echo "+marker+"\n");});
 },async close(){if(!closed){closed=true;proc.stdin.end();proc.kill();}reader.close();}};
}
