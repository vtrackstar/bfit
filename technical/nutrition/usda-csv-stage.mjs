// Offline CLI, no network calls, no public catalog writes.
import {readFileSync,statSync,writeFileSync} from "node:fs";
import {stageBatch} from "./usda-staging.mjs";
const [input,output,...extra]=process.argv.slice(2);
if(!input||!output||extra.length)throw Error("Usage: node usda-csv-stage.mjs extracted.json staged.json");
if(statSync(input).size>8_000_000)throw Error("input-size");
const data=JSON.parse(readFileSync(input,"utf8"));
if(data.schema!==1||data.releaseAdmission!==false||data.status!=="hold-for-record-review"||!/^([a-f0-9]{64})$/.test(data.archiveSha256)||!Array.isArray(data.rows)||data.rows.length>500||data.rows.length===0||!Array.isArray(data.evidence)||data.evidence.length>4000)throw Error("invalid-extraction");
const records=stageBatch(data.rows);
writeFileSync(output,JSON.stringify({schema:1,status:"hold-for-record-review",releaseAdmission:false,sourceUrl:data.sourceUrl,archiveSha256:data.archiveSha256,records,evidence:data.evidence},null,2)+"\n",{flag:"wx"});
console.log(records.length+" USDA records staged, not admitted");
