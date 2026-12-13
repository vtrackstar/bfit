import {createServer} from 'node:http';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {nativeDocumentSource} from './native-document-import-adapter.mjs';
import {nativeWorkbookSource} from './native-workbook-import-adapter.mjs';
import {openIndividualDemo} from './individual-demo-fixture.mjs';
const html=readFileSync(new URL('./individual-demo.html',import.meta.url)),script=readFileSync(new URL('./individual-demo-client.mjs',import.meta.url));
async function startIndividualDemo({path,resume=false}){
 const d=openIndividualDemo(path,resume),{store,tenant,occurrence,coach,athlete}=d;
 const workbook=file=>nativeWorkbookSource(file,{tenant,program:d.program,lineage:d.lineage,actor:coach});
 const document=file=>nativeDocumentSource(file,{tenant,program:d.program,lineage:d.lineage,date:d.date});
 const schedule=()=>store.athleteSchedule(tenant,occurrence,athlete);
 const send=(res,code,x,type='application/json')=>{res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"});res.end(type==='application/json'?JSON.stringify(x):x);};
 const server=createServer(async(req,res)=>{
  const origin='http://127.0.0.1:'+server.address().port;
  try{
   if(req.headers.host!==origin.slice(7))return send(res,403,{error:'Host denied'});
   if(req.method==='GET'&&['/','/athlete'].includes(req.url))return send(res,200,html,'text/html; charset=utf-8');
   if(req.method==='GET'&&req.url==='/coach-theme.css')return send(res,200,readFileSync(new URL('./coach-theme.css',import.meta.url)),'text/css; charset=utf-8');
   if(req.method==='GET'&&req.url==='/individual-demo-client.mjs')return send(res,200,script,'text/javascript; charset=utf-8');
   if(req.method==='GET'&&req.url==='/sample.csv')return send(res,200,d.sample,'text/csv; charset=utf-8');
   if(req.method==='GET'&&req.url==='/api/assignment-review')return send(res,200,d.assignmentRequest());
   if(req.method==='GET'&&req.url==='/api/import-status')return send(res,200,store.individualImportStatus(tenant,occurrence,coach));
   if(req.method==='GET'&&req.url==='/api/schedule')return send(res,200,schedule());
   if(req.method!=='POST'||!['/api/scan','/api/preview','/api/publish','/api/assign','/api/admit','/api/actual','/api/xlsx-scan','/api/xlsx-preview','/api/xlsx-publish','/api/docx-scan','/api/docx-preview','/api/docx-publish'].includes(req.url))return send(res,404,{error:'Not found'});
   if(req.headers.origin!==origin||req.headers['content-type']!=='application/json')return send(res,403,{error:'Origin denied'});
   let size=0;const chunks=[];for await(const c of req){size+=c.length;if(size>4500000)return send(res,413,{error:'Too large'});chunks.push(c);}
   const x=JSON.parse(Buffer.concat(chunks).toString('utf8'));
   if(req.url==='/api/docx-scan'){const v=document(x.file);return send(res,200,{...store.scanReviewedSource(tenant,occurrence,coach,v.source),heldLines:v.heldLines});}
   if(req.url==='/api/docx-preview')return send(res,200,store.previewReviewedSourceImport(tenant,occurrence,coach,document(x.file).source,x.selection));
   if(req.url==='/api/docx-publish')return send(res,200,store.registerReviewedSourceImport(tenant,occurrence,coach,{id:x.id,source:document(x.file).source,selection:x.selection,approval:x.approval}));
   if(req.url==='/api/xlsx-scan')return send(res,200,store.scanReviewedSource(tenant,occurrence,coach,workbook(x.file)));
   if(req.url==='/api/xlsx-preview')return send(res,200,store.previewReviewedSourceImport(tenant,occurrence,coach,workbook(x.file),x.selection));
   if(req.url==='/api/xlsx-publish')return send(res,200,store.registerReviewedSourceImport(tenant,occurrence,coach,{id:x.id,source:workbook(x.file),selection:x.selection,approval:x.approval}));
   if(req.url==='/api/scan')return send(res,200,d.scan(x.csv));
   if(req.url==='/api/preview')return send(res,200,store.previewIndividualImport(tenant,occurrence,coach,x.csv,x.choices));
   if(req.url==='/api/publish')return send(res,200,store.registerIndividualImport(tenant,occurrence,coach,x));
   if(req.url==='/api/assign')return send(res,200,store.submitAssignment(tenant,occurrence,coach,{publicationDigest:x.digest,request:x.request}));
   if(req.url==='/api/admit'){const r=store.admit(tenant,x.assignment,athlete,x.block);return send(res,200,{receipt:r,schedule:schedule()});}
   if(req.url==='/api/actual'){const r=store.submit(tenant,x.attempt,athlete,x.request);return send(res,200,{receipt:r,schedule:schedule()});}
  }catch{return send(res,409,{error:'Action held. Review inputs and refresh.'});}
 });
 try{await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});}catch(e){d.close();throw e;}
 return {url:'http://127.0.0.1:'+server.address().port,close:()=>new Promise((resolve,reject)=>server.close(e=>{d.close();e?reject(e):resolve();}))};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){const dir=mkdtempSync(join(tmpdir(),'bfit-individual-demo-')),d=await startIndividualDemo({path:join(dir,'individual.sqlite')});console.log(d.url);const stop=async()=>{await d.close();rmSync(dir,{recursive:true,force:true});};process.once('SIGINT',stop);process.once('SIGTERM',stop);}
export {startIndividualDemo};
