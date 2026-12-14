// Private presentation candidate from the exact released guest package.
// Do not use as a deployment builder. No runtime, storage, safety or offline edits.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {createHash} from 'node:crypto';
const hash=b=>createHash('sha256').update(b).digest('hex');
const seal='dc71fc51a28b023bb58866e816bd565dfa6b00c368c4406202168b2fe6819054';
export const paths=['milestones/first-push-up/index.html','milestones/first-pull-up/index.html','milestones/first-pistol-squat/index.html','milestones/first-5k/index.html','guides/build-your-glutes/index.html','guides/build-your-mobility/index.html','guides/build-your-conditioning/index.html','guides/weekend-warrior/index.html','guides/50-plus/plan/index.html'];
// Only the existing app-return anchor, not Hub, education links, or safety controls.
export const style='<style id="bfit-personal-return-journey">@media screen{a[data-bfit-app-return-journey]{display:inline-flex!important;align-items:center!important;justify-content:center;min-height:48px!important;min-width:48px;box-sizing:border-box;padding-block:8px!important;line-height:1.4!important;font-size:max(14px,1em)!important;white-space:normal!important;overflow-wrap:anywhere}a[data-bfit-app-return-journey]:focus-visible{outline:3px solid currentColor;outline-offset:3px}}</style>';
export function refineReturn(html){
 let count=0;
 const next=html.replace(/<a\b[^>]*>[\s\S]*?<\/a>/gi,a=>{
  const inner=a.slice(a.indexOf('>')+1,a.lastIndexOf('</a>')).replace(/<[^>]*>/g,'').trim();
  if(inner!=='Back to BFit app')return a;
  assert(/href\s*=\s*["'][^"']*app\/index\.html(?:#[^"']*)?["']/i.test(a),'Unrecognized existing return destination');
  assert(!a.includes('data-bfit-app-return-journey'));count++;
  return a.replace(/^<a\b/i,'<a data-bfit-app-return-journey');
 });
 assert(count===1,'Expected exactly one native return anchor; found '+count);
 assert.equal(next.split('</head>').length,2);
 return next.replace('</head>',style+'</head>');
}
export const shellPath='app/index.html';
export const utilityHrefs=['/bfit/app/install/download.html','../offline/pilot.html','../nutrition/full-session-preview.html'];
export const shellStyle='<style id="bfit-personal-utility-journey">@media screen{a[data-bfit-app-utility-journey]{display:inline-flex!important;align-items:center;min-height:48px!important;min-width:48px;max-width:100%;box-sizing:border-box;padding:8px 6px!important;font-size:max(14px,1em)!important;line-height:1.4!important;white-space:normal!important;overflow-wrap:anywhere}a[data-bfit-app-utility-journey]:focus-visible{outline:3px solid currentColor;outline-offset:3px}}</style>';
export function refineShell(html){
 const seen=new Set();
 const next=html.replace(/<a\b[^>]*>/gi,a=>{
  const href=a.match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1];
  if(!utilityHrefs.includes(href))return a;
  assert(!seen.has(href),'Duplicate static utility link '+href);seen.add(href);
  return a.replace(/^<a\b/i,'<a data-bfit-app-utility-journey');
 });
 assert.equal(seen.size,utilityHrefs.length);
 assert.equal(next.split('</head>').length,2);
 return next.replace('</head>',shellStyle+'</head>');
}
export const overlayPaths=[...paths,shellPath];
export function build(root,out){
 assert(!existsSync(out),'Existing output');
 const raw=readFileSync(join(root,'app/package-inventory.json'));assert.equal(hash(raw),seal);
 const inv=JSON.parse(raw);assert.equal(inv.entries.length,176);
 const source=new Map(inv.entries.map(e=>{const b=readFileSync(join(root,e.path));assert.equal(b.length,e.bytes);assert.equal(hash(b),e.sha256);return [e.path,b]}));
 const changed=[];
 for(const p of overlayPaths){
  assert(source.has(p),p);const b=source.get(p),html=b.toString('utf8');const next=p===shellPath?refineShell(html):refineReturn(html);
  // Reversibility proves every original byte, including inline scripts, is preserved.
  const reversed=p===shellPath?next.replace(shellStyle,'').replaceAll(' data-bfit-app-utility-journey',''):next.replace(style,'').replace(' data-bfit-app-return-journey','');
  assert.equal(reversed,html,p);
  const n=Buffer.from(next);changed.push({path:p,before:hash(b),after:hash(n)});
  const dest=join(out,p);mkdirSync(dirname(dest),{recursive:true});writeFileSync(dest,n,{flag:'wx'});
 }
 const report={scope:'private unsealed presentation overlay only',parentSeal:seal,changed,unchanged:inv.entries.length-changed.length,releaseAdmission:false,deploy:false,offlineQualified:false};
 writeFileSync(join(out,'review.json'),JSON.stringify(report,null,2),{flag:'wx'});console.log('BFIT_PERSONAL_RETURN_OVERLAY '+JSON.stringify(report));
 return {source,changed};
}
