// Local, bounded native XLSX adapter. Not a public upload service.
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {createProfile,previewProfile} from './coach-layout-profile.mjs';
import {typedDose} from './typed-plan-interchange.mjs';
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const defaultMapping={date:'Date',session:'Session',exercise:'Movement',sets:'Sets',reps:'Reps'};
function nativeWorkbookSource(file,context){
 if(!(exact(file,['base64','confirmContext'])||exact(file,['base64','confirmContext','mapping']))||file.confirmContext!==true||typeof file.base64!=='string'||file.base64.length>2800000||!(/^[A-Za-z0-9+/]+={0,2}$/.test(file.base64)))throw Error('held');
 const bytes=Buffer.from(file.base64,'base64');if(!bytes.length||bytes.length>2000000||bytes.toString('base64')!==file.base64)throw Error('held');
 const r=spawnSync('python3',[fileURLToPath(new URL('./native_inventory_cli.py',import.meta.url))],{input:bytes,encoding:'utf8',timeout:10000,maxBuffer:4000000,windowsHide:true});
 if(r.error||r.status!==0)throw Error('held');
 const source=JSON.parse(r.stdout);
 if(source.sourceFingerprint!==createHash('sha256').update(bytes).digest('hex')||source.inventory.sheets.length!==1)throw Error('held');
 const sheet=source.inventory.sheets[0],at=new Map(sheet.cells.map(c=>[c.address,c]));
 if(sheet.state!=='visible'||sheet.visibility.complete!==true||sheet.visibility.rows.length||sheet.visibility.columns.length||sheet.merges.length||sheet.cells.some(c=>!/^([A-E])([1-9][0-9]{0,3})$/.test(c.address)||c.kind!=='literal'||!['inlineStr','s','str','n'].includes(c.type)))throw Error('held');
 const headers=Array.from('ABCDE',c=>at.get(c+'1')?.value),mapping=file.mapping??defaultMapping;
 if(!exact(mapping,['date','session','exercise','sets','reps'])||Object.values(mapping).some(v=>typeof v!=='string'||!v.trim()||v.length>80)||headers.some(h=>typeof h!=='string'||!h.trim()||h.length>80))throw Error('held');
 const norm=s=>s.trim().toLowerCase(),normalized=headers.map(norm);
 if(new Set(normalized).size!==5||new Set(Object.values(mapping).map(norm)).size!==5||Object.values(mapping).some(h=>!normalized.includes(norm(h))))throw Error('held');
 const sessionIndex=normalized.indexOf(norm(mapping.session));
 const bottom=Math.max(...sheet.cells.map(c=>Number(c.address.slice(1))));if(bottom<2||bottom>1001)throw Error('held');
 const rows=Array.from({length:bottom-1},(_,i)=>Array.from('ABCDE',c=>({text:at.get(c+(i+2))?.value??'',origin:'literal'})));
 if(rows.some(row=>row.some(x=>x.text.trim())&&!['AM','MID','PM'].includes(row[sessionIndex].text.trim())))throw Error('held');
 const {tenant,program,lineage,actor}=context,scope={tenant,program,lineage};
 const profile=createProfile({tenant,coach:actor,profileId:'fixture-native-flat',revision:1,headers,mapping,approved:true}).profile;
 const fileContext={role:'main',sideBasis:'total',loadUnit:null,loadBasis:null,trainingOnlyReviewed:true};
 const region={kind:'flat',id:'flat',sheet:0,range:[1,1,bottom,5],program:'fixture-native-staging',lineage:'fixture-native-lineage',audience:'individual-template',reviewed:true,profile,fileContext};
 const q=previewProfile({tenant,coach:actor,program:region.program,lineage:region.lineage,sourceFingerprint:source.sourceFingerprint,profile,headers,rows,fileContext},typedDose);
 if(q.status!=='REVIEW_REQUIRED')throw Error('held');
 const middayDates=new Set(q.candidates.filter(c=>c.sessionLabel==='MID').map(c=>c.prescription.date));
 const sessionIds={AM:'fixture-am',MID:'fixture-midday',PM:'fixture-pm'};
 const placements=[...new Map(q.candidates.map(c=>{const p=c.prescription;return [JSON.stringify([p.date,p.session]),{region:'flat',date:p.date,localSession:p.session,stableSession:sessionIds[c.sessionLabel],daySequence:c.sessionLabel==='AM'?1:c.sessionLabel==='MID'?2:middayDates.has(p.date)?3:2,startOrder:1}];})).values()];
 return {kind:'workbook',decisions:null,input:{source,scope,audience:'individual-template',reviewed:true,request:{mode:'review-mixed',tenant,coach:actor,sourceFingerprint:source.sourceFingerprint,regions:[region],excluded:[]},placements}};
}
export {nativeWorkbookSource};
