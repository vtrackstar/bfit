// Hosted entry seam for exact Personal assets and connected server ports.
// The rehearsal entry deliberately has no account, payment or webhook ports.
const unavailable=(status=503)=>new Response(JSON.stringify({status:"unavailable"}),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
const prefix="/bfit/app/",api="/bfit/api/",webhookPath=api+"stripe-webhook";
export function createHostedPersonalWorker({connected=null,billing=null,origin=null}={}){
 return Object.freeze({
  async fetch(request,env){
   try{
    const url=new URL(request.url);
    // The configured host origin is checked before serving either application assets or connected operations.
    if(origin!==null&&url.origin!==origin)return unavailable(404);
    // Provider webhooks take a separate server-side route and never fall through to static assets or ordinary account handlers.
    if(url.pathname===webhookPath){
     if(!billing||request.method!=="POST"||url.search)return unavailable();
     const signature=request.headers.get("stripe-signature");
     if(!signature||signature.length>4096)return unavailable(400);
     // Read bounded raw bytes for downstream signature verification; do not parse and reserialize the signed payload.
     const reader=request.body?.getReader();if(!reader)return unavailable(400);
     let n=0;const parts=[];
     try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>262144)return unavailable(413);parts.push(value);}}
     finally{try{await reader.cancel();}catch{}reader.releaseLock();}
     const raw=new Uint8Array(n);let offset=0;for(const part of parts){raw.set(part,offset);offset+=part.byteLength;}
     // Billing authority owns verification and event processing; expose only the returned status and HTTP outcome.
     const result=await billing.webhook({raw,signature});
     return new Response(JSON.stringify({status:result.status}),{status:result.httpStatus,headers:{"Content-Type":"application/json","Cache-Control":"private, no-store"}});
    }
    // Unknown or unavailable connected endpoints fail closed rather than returning the application shell.
    if(url.pathname.startsWith(api))return connected?await connected(request):unavailable();
    // Static application delivery permits only GET and HEAD.
    if(request.method!=="GET"&&request.method!=="HEAD")return unavailable(405);
    if(url.pathname==="/"||url.pathname==="/bfit/app"||url.pathname===prefix){
     return new Response(null,{status:302,headers:{Location:prefix+"app/index.html","Cache-Control":"no-store"}});
    }
    // Restrict asset delivery to the application namespace rather than exposing arbitrary package paths.
    if(!url.pathname.startsWith(prefix))return unavailable(404);
    // Use the existing Worker asset binding to serve the packaged application.
    const response=await env.ASSETS.fetch(request);
    const headers=new Headers(response.headers);headers.set("X-Robots-Tag","noindex, nofollow");headers.set("X-Content-Type-Options","nosniff");
    // Revalidate entry HTML, installation-worker source and package inventory to avoid stale release metadata; other asset cache headers are preserved.
    if(url.pathname.endsWith(".html")||url.pathname.endsWith("install-worker.js")||url.pathname.endsWith("package-inventory.json"))headers.set("Cache-Control","no-cache");
    return new Response(response.body,{status:response.status,headers});
   }catch{return unavailable();}
  },
  async scheduled(_controller,_env,ctx){
   // No customer billing maintenance on a static-only rehearsal host.
   // Schedule billing maintenance only when the explicit billing port is mounted; the static host performs no billing work.
   if(billing)ctx.waitUntil(billing.runMaintenance());
  }
 });
}
export default createHostedPersonalWorker();
