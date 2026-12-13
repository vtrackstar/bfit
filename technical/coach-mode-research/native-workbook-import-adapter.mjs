// Local, bounded native XLSX adapter. Not a public upload service.
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {createProfile,previewProfile} from './coach-layout-profile.mjs';
import {typedDose} from './typed-plan-interchange.mjs';
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const headers=['Date','Session','Movement','Sets','Reps'],mapping={date:'Date',session:'Session',exercise:'Movement',sets:'Sets',reps:'Reps'};
function nativeWorkbookSource(file,context){
 if(!exact(file,['base64','confirmContext'])||file.confirmContext!==true||typeof file.base64!=='string'||file.base64.length>2800000||!(/^[A-Za-z0-9+/]+={0,2}$/.test(file.base64)))throw Error('held');
 const bytes=Buffer.from(file.base64,'base64');if(!bytes.length||bytes.length>2000000||bytes.toString('base64')!==file.base64)throw Error('held');
 const r=spawnSync('python3',[fileURLToPath(new URL('./native_inventory_cli.py',import.meta.url))],{input:bytes,encoding:'utf8',timeout:10000,maxBuffer:4000000,windowsHide:true});
 if(r.error||r.status!==0)throw Error('held');
 const source=JSON.parse(r.stdout);
 if(source.sourceFingerprint!==createHash('sha256').update(bytes).digest('hex')||source.inventory.sheets.length!==1)throw Error('held');
 const sheet=source.inventory.sheets[0],at=new Map(sheet.cells.map(c=>[c.address,c]));
 if(sheet.state!=='visible'||sheet.visibility.complete!==true||sheet.visibility.rows.length||sheet.visibility.columns.length||sheet.merges.length||sheet.cells.some(c=>!/^([A-E])([1-9][0-9]{0,3})$/.test(c.address)||c.kind!=='literal'||!['inlineStr','s','str','n'].includes(c.type)))throw Error('held');
 if(headers.some((h,i)=>at.get('ABCDE'[i]+'1')?.value!==h))throw Error('held');
 const bottom=Math.max(...sheet.cells.map(c=>Number(c.address.slice(1))));if(bottom<2||bottom>1001)throw Error('held');
 const rows=Array.from({length:bottom-1},(_,i)=>Array.from('ABCDE',c=>({text:at.get(c+(i+2))?.value??'',origin:'literal'})));
 if(rows.some(row=>row.some(x=>x.text.trim())&&!['AM','PM'].includes(row[1].text)))throw Error('held');
 const {tenant,program,lineage,actor}=context,scope={tenant,program,lineage};
 const profile=createProfile({tenant,coach:actor,profileId:'fixture-native-flat',revision:1,headers,mapping,approved:true}).profile;
 const fileContext={role:'main',sideBasis:'total',loadUnit:null,loadBasis:null,trainingOnlyReviewed:true};
 const region={kind:'flat',id:'flat',sheet:0,range:[1,1,bottom,5],program:'fixture-native-staging',lineage:'fixture-native-lineage',audience:'individual-template',reviewed:true,profile,fileContext};
 const q=previewProfile({tenant,coach:actor,program:region.program,lineage:region.lineage,sourceFingerprint:source.sourceFingerprint,profile,headers,rows,fileContext},typedDose);
 if(q.status!=='REVIEW_REQUIRED')throw Error('held');
 const placements=[...new Map(q.candidates.map(c=>{const p=c.prescription;return [JSON.stringify([p.date,p.session]),{region:'flat',date:p.date,localSession:p.session,stableSession:c.sessionLabel==='AM'?'fixture-am':'fixture-pm',daySequence:c.sessionLabel==='AM'?1:2,startOrder:1}];})).values()];
 return {kind:'workbook',decisions:null,input:{source,scope,audience:'individual-template',reviewed:true,request:{mode:'review-mixed',tenant,coach:actor,sourceFingerprint:source.sourceFingerprint,regions:[region],excluded:[]},placements}};
}
export {nativeWorkbookSource};
