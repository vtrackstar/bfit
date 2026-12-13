// Local-only demo: routes select fixed fictional principals, not production auth.
import {createServer} from 'node:http';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {openHistoryDemo} from './history-demo-fixture.mjs';
const html=readFileSync(new URL('./history-demo.html',import.meta.url)),script=readFileSync(new URL('./history-demo-client.mjs',import.meta.url));
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
async function startHistoryDemo({path,resume=false,existing=true}){
 const d=openHistoryDemo(path,{resume,existing}),{live,tenant,session,coach,athlete}=d;
 const coachView=()=>{const selection=d.selection();return {selection,result:live.historyReconcilePreview(tenant,session,coach,athlete,selection)};};
 const athleteView=()=>{let enabled=true,offers=[];try{offers=live.athleteOfferIds(tenant,session,athlete).map(id=>live.athleteOffer(tenant,session,athlete,id));}catch{enabled=false;}const s=d.snapshot();return {enabled,offers,actual:s.effective[0]?.effectiveResult??null,revision:s.revision};};
 const send=(res,code,x,type='application/json')=>{res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"});res.end(type==='application/json'?JSON.stringify(x):x);};
 const server=createServer(async(req,res)=>{
  const origin='http://127.0.0.1:'+server.address().port;
  try{
   if(req.headers.host!==origin.slice(7))return send(res,403,{error:'Host denied'});
   if(req.method==='GET'&&['/','/athlete'].includes(req.url))return send(res,200,html,'text/html; charset=utf-8');
   if(req.method==='GET'&&req.url==='/coach-theme.css')return send(res,200,readFileSync(new URL('./coach-theme.css',import.meta.url)),'text/css; charset=utf-8');
   if(req.method==='GET'&&req.url==='/history-demo-client.mjs')return send(res,200,script,'text/javascript; charset=utf-8');
   if(req.method==='GET'&&req.url==='/api/coach')return send(res,200,coachView());
   if(req.method==='GET'&&req.url==='/api/athlete')return send(res,200,athleteView());
   if(req.method!=='POST'||!['/api/offer','/api/consent','/api/decision'].includes(req.url))return send(res,404,{error:'Not found'});
   if(req.headers.origin!==origin||req.headers['content-type']!=='application/json')return send(res,403,{error:'Origin denied'});
   const chunks=[];let size=0;for await(const c of req){size+=c.length;if(size>8192)return send(res,413,{error:'Too large'});chunks.push(c);}
   const x=JSON.parse(Buffer.concat(chunks).toString('utf8'));
   if(req.url==='/api/offer'){if(!exact(x,['id','selection']))throw Error();const receipt=live.historyOffer(tenant,session,coach,athlete,x);return send(res,200,{receipt,view:coachView()});}
   if(req.url==='/api/consent'){if(!exact(x,['active'])||typeof x.active!=='boolean')throw Error();live.setHistoryConsent(tenant,session,athlete,x.active);return send(res,200,{view:athleteView()});}
   if(req.url==='/api/decision'){const receipt=live.athleteDecide(tenant,session,athlete,x);return send(res,200,{receipt,view:athleteView()});}
  }catch{return send(res,409,{error:'Action not confirmed. Refresh before trying again.'});}
 });
 try{await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});}catch(e){d.close();throw e;}
 return {url:'http://127.0.0.1:'+server.address().port,close:()=>new Promise((resolve,reject)=>server.close(e=>{d.close();e?reject(e):resolve();}))};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){const dir=mkdtempSync(join(tmpdir(),'bfit-history-demo-')),d=await startHistoryDemo({path:join(dir,'history.sqlite')});console.log(d.url);const stop=async()=>{await d.close();rmSync(dir,{recursive:true,force:true});};process.once('SIGINT',stop);process.once('SIGTERM',stop);}
export {startHistoryDemo};
