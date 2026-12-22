// Offline CLI, no network calls, no public catalog writes.
import {readFileSync,statSync,writeFileSync} from "node:fs";
import {stageBatch} from "./usda-staging.mjs";
import {checkExtraction} from "./usda-extraction-evidence.mjs";
const [input,output,...extra]=process.argv.slice(2);
if(!input||!output||extra.length)throw Error("Usage: node usda-csv-stage.mjs extracted.json staged.json");
if(statSync(input).size>8_000_000)throw Error("input-size");
const data=JSON.parse(readFileSync(input,"utf8"));
checkExtraction(data);
const records=stageBatch(data.rows);
writeFileSync(output,JSON.stringify({schema:1,status:"hold-for-record-review",releaseAdmission:false,sourceUrl:data.sourceUrl,archiveSha256:data.archiveSha256,records,evidence:data.evidence},null,2)+"\n",{flag:"wx"});
console.log(records.length+" USDA records staged, not admitted");
