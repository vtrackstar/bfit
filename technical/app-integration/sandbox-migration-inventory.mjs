// Offline exact migration inventory only: no credentials, database or deployment.
import {createHash} from "node:crypto";
import {readFileSync,readdirSync} from "node:fs";
import {fileURLToPath} from "node:url";
const root=new URL("../provider-sandbox/supabase/migrations/",import.meta.url);
const names=["20261208000100_account_identity.sql","20261208000200_account_enrollment.sql"];
const sha=b=>createHash("sha256").update(b).digest("hex");
export function inventoryProviderSandbox(){
 const actual=readdirSync(fileURLToPath(root)).sort();
 if(JSON.stringify(actual)!==JSON.stringify(names))throw Error("Unreviewed migration inventory");
 const migrations=names.map(name=>{const b=readFileSync(new URL(name,root));return {name,bytes:b.length,sha256:sha(b)};});
 return {migrations,digest:sha(JSON.stringify(migrations)),network:false,deploy:false,productionEnabled:false};
}
