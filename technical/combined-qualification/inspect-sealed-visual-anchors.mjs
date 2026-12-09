// Read-only anchor inventory for the next visual reconciliation pass.
// Exact candidate bytes only. No runtime edits or user records.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
const root="combined-mobile-candidate",dir=root+"/candidate",raw=readFileSync(dir+"/app/package-inventory.json"),review=JSON.parse(readFileSync(root+"/review.json"));
const hash=b=>createHash("sha256").update(b).digest("hex");
assert.equal(hash(raw),review.candidateSeal);
const needles=["positionDiagram","position-diagrams","Before your first repetition","Show the starting position","function diagram","Show the movement and coaching cues","supportedSquatFigure","Understanding the Pistol Squat","Next: What You Need to Work On","ninety-hip-rotation","unloaded-overhead-squat","squat-vs-hip-hinge","chair-rise-positions","bone-title"];
const matches=[];
for(const e of JSON.parse(raw).entries){
 if(!/\.(html|m?js)$/.test(e.path)||!(/^(milestones\/|guides\/|offline\/releases\/|runtime\/|shared\/)/.test(e.path)))continue;
 const bytes=readFileSync(dir+"/"+e.path);assert.equal(bytes.length,e.bytes);assert.equal(hash(bytes),e.sha256);
 const s=bytes.toString("utf8");
 for(const needle of needles){
  const hits=[];let i=-1;while((i=s.indexOf(needle,i+1))>=0){if(hits.length<3)hits.push({offset:i,context:s.slice(Math.max(0,i-110),Math.min(s.length,i+needle.length+150))});}
  if(hits.length)matches.push({path:e.path,needle,hits});
 }
}
console.log(JSON.stringify({audit:"sealed-visual-anchor-diagnostic",candidateSeal:review.candidateSeal,matches,releaseAdmission:false}));
