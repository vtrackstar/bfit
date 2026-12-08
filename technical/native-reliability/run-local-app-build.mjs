// Run only the checked-in diagnostic sequence; never deploy, delete or accept runtime arguments.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {existsSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {join} from "node:path";
import {sourcePins,buildSteps} from "./local-app-build-contract.mjs";
const root=fileURLToPath(new URL("../../",import.meta.url));
assert.equal(process.argv.length,2,"No argument overrides");
assert.equal(process.env.BFIT_LOCAL_FIRST,"1","Set BFIT_LOCAL_FIRST=1 for the sealed diagnostic build");
assert.equal(process.cwd(),root.replace(/\/$/,""),"Run from repository root");
for(const [dir,sha] of Object.entries(sourcePins)){
 assert.equal(execFileSync("git",["rev-parse","HEAD"],{cwd:join(root,dir),encoding:"utf8"}).trim(),sha,dir);
}
for(const out of ["app-assembled","consolidated-app-audit"])assert(!existsSync(join(root,out)),"Refuse existing output: "+out);
for(const [script,...args] of buildSteps){
 console.log("BFit diagnostic build:",script,...args);
 execFileSync(process.execPath,[join(root,"technical/native-reliability",script),...args],{cwd:root,stdio:"inherit"});
}
