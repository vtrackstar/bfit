// Internal stdin bridge, no network, authentication or HTTP route.
import {readFileSync} from "node:fs";
import {replayWorkspace} from "./durable-workspace-replay.fixture.mjs";
try{
 const raw=readFileSync(0,"utf8");
 if(Buffer.byteLength(raw)>16*1024*1024)throw Error("input limit");
 const input=JSON.parse(raw);
 if(!input||Object.keys(input).sort().join(",")!=="command,history,readDate,scope")throw Error("shape");
 const output=JSON.stringify(replayWorkspace(input));
 if(Buffer.byteLength(output)>16*1024*1024)throw Error("output limit");
 process.stdout.write(output);
}catch{process.stdout.write('{"status":"review"}');}
