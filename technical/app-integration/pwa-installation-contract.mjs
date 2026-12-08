// Independent installability module; no training authority or cached workouts.
// Colors from the existing BFit dark design tokens. Deterministic PNG wordmark.
import {deflateSync} from "node:zlib";
export const scope="/bfit/app/",entry=scope+"app/index.html";
const bg=[16,24,32],ink=[184,221,242],accent=[167,227,170];
const glyphs={B:["11110","10001","10001","11110","10001","10001","11110"],F:["11111","10000","10000","11110","10000","10000","10000"],I:["111","010","010","010","010","010","111"],T:["11111","00100","00100","00100","00100","00100","00100"]};
function crc32(buf){let c=0xffffffff;for(const b of buf){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return(c^0xffffffff)>>>0;}
function chunk(type,data){const head=Buffer.alloc(8),tail=Buffer.alloc(4);head.writeUInt32BE(data.length);head.write(type,4,"ascii");tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4),data])));return Buffer.concat([head,data,tail]);}
export function icon(size){
 if(![180,192,512].includes(size))throw Error("Unreviewed icon size");
 const raw=Buffer.alloc((size*3+1)*size);
 const stride=size*3+1,cell=Math.floor(size*.55/21),width=21*cell,x0=Math.floor((size-width)/2),y0=Math.floor((size-9*cell)/2);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=y*stride+1+x*3;raw.set(bg,i);}
 const rect=(x,y,w,h,c)=>{for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)raw.set(c,j*stride+1+i*3);};
 let offset=x0;for(const letter of "BFIT"){const g=glyphs[letter];for(let y=0;y<7;y++)for(let x=0;x<g[y].length;x++)if(g[y][x]==="1")rect(offset+x*cell,y0+y*cell,cell,cell,ink);offset+=(g[0].length+1)*cell;}
 rect(x0,y0+8*cell,width-cell,cell,accent);
 const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(size);ihdr.writeUInt32BE(size,4);ihdr[8]=8;ihdr[9]=2;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk("IHDR",ihdr),chunk("IDAT",deflateSync(raw,{level:9})),chunk("IEND",Buffer.alloc(0))]);
}
export function manifest(){return {id:entry,name:"BFit Training",short_name:"BFit",description:"Choose your training and keep track of your progress.",lang:"en",start_url:entry,scope,display:"standalone",background_color:"#101820",theme_color:"#101820",icons:[{src:scope+"install/icon-192.png",sizes:"192x192",type:"image/png",purpose:"any"},{src:scope+"install/icon-512.png",sizes:"512x512",type:"image/png",purpose:"any maskable"}]};}
export const offlinePage='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BFit · Connection needed</title><style>body{font:1rem/1.6 system-ui;background:#101820;color:#f7f7f4;margin:0;padding:24px}main{max-width:36rem;margin:40px auto}a{color:#a7e3aa;display:inline-flex;align-items:center;min-height:44px}h1{color:#b8ddf2}</style><main><h1>Connect to continue</h1><p>This release needs internet access to open training. Reconnect before starting a workout. Your saved records have not been changed by this screen.</p><a href="/bfit/app/app/index.html">Try BFit again</a></main></html>';
// Network-only installation worker: no CacheStorage, no IndexedDB, no
// offline training, no background writes, no update-driven record clearing.
export function worker(){return 'const SCOPE='+JSON.stringify(scope)+';\nconst FALLBACK='+JSON.stringify(offlinePage)+';\n'+`self.addEventListener("fetch",event=>{
 const r=event.request,u=new URL(r.url);
 if(r.method!=="GET"||u.origin!==self.location.origin||!u.pathname.startsWith(SCOPE)||r.mode!=="navigate")return;
 event.respondWith(fetch(r).catch(()=>new Response(FALLBACK,{status:503,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}})));
});\n`;}
export const registration=`if(globalThis.isSecureContext&&location.pathname==="/bfit/app/app/index.html"&&"serviceWorker" in navigator){
 navigator.serviceWorker.register("/bfit/app/install-worker.js",{scope:"/bfit/app/",updateViaCache:"none"}).catch(()=>{});
}\n`;
export function assets(){return new Map([["install/manifest.webmanifest",Buffer.from(JSON.stringify(manifest(),null,2)+"\n")],...([180,192,512].map(n=>["install/icon-"+n+".png",icon(n)])),["install-worker.js",Buffer.from(worker())],["install/register.mjs",Buffer.from(registration)]]);}
export function attachInstallation(html){
 if(!/<\/head>/i.test(html)||/rel=["']manifest["']/i.test(html))throw Error("Unreviewed shell head");
 return html.replace(/<\/head>/i,'<link rel="manifest" href="/bfit/app/install/manifest.webmanifest"><link rel="apple-touch-icon" href="/bfit/app/install/icon-180.png"><meta name="theme-color" content="#101820"><meta name="apple-mobile-web-app-capable" content="yes"><script type="module" src="/bfit/app/install/register.mjs"></script></head>');
}
