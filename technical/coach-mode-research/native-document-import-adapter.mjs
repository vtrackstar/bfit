// Reconstruct from original bytes on every request; never trust a browser-normalized prescription.
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {documentDetailReview} from './document-detail-review.mjs';
import {documentDecisionReview} from './document-decision-review.mjs';
import {weekdayDocumentReview} from './weekday-document-review.mjs';
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
function nativeDocumentSource(file,context){
 if(!exact(file,['base64','confirmContext','session'])||file.confirmContext!==true||!['fixture-am','fixture-pm'].includes(file.session)||typeof file.base64!=='string'||file.base64.length>2800000||!(/^[A-Za-z0-9+/]+={0,2}$/.test(file.base64)))throw Error('held');
 const bytes=Buffer.from(file.base64,'base64');if(!bytes.length||bytes.length>2000000||bytes.toString('base64')!==file.base64)throw Error('held');
 const r=spawnSync('python3',[fileURLToPath(new URL('./native_document_import.py',import.meta.url))],{input:bytes,encoding:'utf8',timeout:10000,maxBuffer:1000000,windowsHide:true});
 if(r.error||r.status!==0)throw Error('held');
 const inv=JSON.parse(r.stdout),fingerprint=createHash('sha256').update(bytes).digest('hex'),day=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'][new Date(context.date).getUTCDay()];
 if(inv.sourceFingerprint!==fingerprint||inv.cells[1].trim().toLowerCase()!==day)throw Error('held');
 let offset=0;
 const cells=inv.cells.map((text,i)=>{const start=offset;offset+=text.length+1;return {row:Math.floor(i/2)+1,column:i%2+1,text,start,end:start+text.length};});
 const source={table:{number:1,rows:2,columns:2,cells},headerRow:1,labelColumn:1,columns:[{column:2,weekdays:[day],reviewed:true}],rowRoles:[{row:2,role:'training-detail',reviewed:true}]};
 const d=documentDetailReview(source,weekdayDocumentReview),q=documentDecisionReview(source,null,{documentDetailReview,weekdayDocumentReview});
 if(d.status!=='REVIEW_REQUIRED'||q.status!=='REVIEW_REQUIRED')throw Error('held');
 const supported=d.lines.filter(l=>l.kind==='sets-reps'&&l.context===null&&l.fragments.length===1&&!l.fragments[0].proposal.load&&l.fragments[0].proposal.side===null&&!d.lines.some(x=>x.location.line<l.location.line&&['group-heading','compound-group'].includes(x.kind)));
 if(!supported.length||supported.length>100)throw Error('held');
 const placements=supported.map((l,i)=>({row:l.location.row,column:l.location.column,line:l.location.line,date:context.date,session:file.session,order:i+1,role:'main'}));
 const decisions=[{id:'tokens-2-2',value:'confirm'},...supported.map(l=>({id:'side-2-2-'+l.location.line+'-1',value:'total'}))];
 const {tenant,program,lineage}=context;
 return {source:{kind:'document',nativeFingerprint:fingerprint,input:{source,scope:{tenant,program,lineage},placements},decisions:{challenge:q.challenge,decisions}},heldLines:d.lines.filter(l=>l.kind!=='blank'&&!supported.includes(l)).map(l=>({line:l.location.line,raw:l.raw,reason:'Requires advanced review'}))};
}
export {nativeDocumentSource};
