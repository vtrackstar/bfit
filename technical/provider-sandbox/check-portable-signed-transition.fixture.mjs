import {readFileSync} from "node:fs";
import {signTransition} from "./portable-mixed-transition-candidate.mjs";
if(process.env.CI!=="true"||process.env.BFIT_ADVANCED_PG17!=="1")throw Error("isolated only");
const v=JSON.parse(readFileSync(0,"utf8"));
const key=await crypto.subtle.importKey("raw",Uint8Array.from(v.fixtureKey.match(/../g),x=>parseInt(x,16)),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
process.stdout.write(JSON.stringify(await signTransition({inventory:v.inventory,batchId:v.batchId,commandsRaw:v.commandsRaw,context:v.context,recheck:async()=>v.context,key,kid:v.kid,clock:()=>v.now})));
