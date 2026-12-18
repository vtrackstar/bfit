import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve, sep, dirname } from "node:path";
import { chromium } from "playwright";

const root=resolve("artifacts/personal-import-package/candidate");
const output=resolve("artifacts/bfit-app-ui-audit");
mkdirSync(output,{recursive:true});
const types={html:"text/html; charset=utf-8",mjs:"text/javascript; charset=utf-8",js:"text/javascript; charset=utf-8",css:"text/css; charset=utf-8",svg:"image/svg+xml",png:"image/png",webp:"image/webp",woff2:"font/woff2",woff:"font/woff",json:"application/json"};
const server=createServer((req,res)=>{
 const pathname=new URL(req.url,"http://127.0.0.1").pathname;
 const prefix="/bfit/app/";
 const relative=pathname.startsWith(prefix)?pathname.slice(prefix.length):pathname.replace(/^\\//,"");
 const file=resolve(root,"."+relative);
 if(file!==root&&!file.startsWith(root+sep)){res.writeHead(403);res.end();return;}
 try{
  const ext=file.toLowerCase().split(".").pop();
  let bytes=readFileSync(file);
  // Serve the sealed package unchanged so its real application scripts,
  // dynamic states, navigation, and runtime styling are included in the audit.
  res.writeHead(200,{"Content-Type":types[ext]??"application/octet-stream","Cache-Control":"no-store"});
  res.end(bytes);
 }catch{res.writeHead(404);res.end();}
});
await new Promise(resolveListen=>server.listen(0,"127.0.0.1",resolveListen));
const browser=await chromium.launch({headless:true,timeout:20000});
const findings=[];
const pages=["app/index.html","app/programs.html","app/import.html"];
const viewports=[{name:"mobile",width:390,height:844},{name:"tablet",width:768,height:1024},{name:"desktop",width:1440,height:900}];
const add=(page,viewport,category,detail)=>findings.push({page,viewport,category,detail});
try{
 const origin="http://127.0.0.1:"+server.address().port+"/";
 for(const name of pages){
  for(const viewport of viewports){
   const page=await browser.newPage({viewport:{width:viewport.width,height:viewport.height},deviceScaleFactor:1});
   const pageErrors=[];
   page.on("pageerror",error=>pageErrors.push(error.message));
   await page.goto(origin+"bfit/app/"+name,{waitUntil:"domcontentloaded"});
   await page.waitForFunction(()=>{
    const body=document.body?.innerText||"";
    return !/(checking your saved workouts|loading your saved programs|loading saved sessions)/i.test(body);
   },null,{timeout:12000}).catch(()=>{});
   const result=await page.evaluate(()=>{
    const visible=el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return r.width>0&&r.height>0&&s.display!=="none"&&s.visibility!=="hidden";};
    const rect=el=>{const r=el.getBoundingClientRect();return {width:Math.round(r.width),height:Math.round(r.height)};};
    const controls=[...document.querySelectorAll("button,input,select,a")].filter(visible);
    const targetControls=controls.filter(el=>el.tagName!=="A"||getComputedStyle(el).display!=="inline");
    const unlabelled=[...document.querySelectorAll("input,select,textarea")].filter(el=>visible(el)&&!el.labels?.length&&!el.getAttribute("aria-label")&&!el.getAttribute("aria-labelledby")).map(el=>el.id||el.outerHTML.slice(0,90));
    const smallTargets=targetControls.filter(el=>{const r=el.getBoundingClientRect();return r.width<24||r.height<24;}).map(el=>({tag:el.tagName,text:(el.innerText||el.getAttribute("aria-label")||el.getAttribute("placeholder")||"").trim().slice(0,60),...rect(el)}));
    const tooSmallPreferred=targetControls.filter(el=>{const r=el.getBoundingClientRect();return r.width<44||r.height<44;}).map(el=>({tag:el.tagName,text:(el.innerText||el.getAttribute("aria-label")||el.getAttribute("placeholder")||"").trim().slice(0,60),...rect(el)}));
    const style=getComputedStyle(document.body),main=document.querySelector("main"),mainStyle=main?getComputedStyle(main):null;
    const rgb=value=>{const m=value.match(/[\d.]+/g);return m&&m.length>=3?m.slice(0,3).map(Number):null;};
    const luminance=value=>{const channels=rgb(value);if(!channels)return null;const linear=channels.map(v=>{v/=255;return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4;});return .2126*linear[0]+.7152*linear[1]+.0722*linear[2];};
    const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return x===null||y===null?null:(Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
    const contrastChecks=[...document.querySelectorAll("p,a,button,label,h1,h2,h3,.muted,.status")].filter(visible).map(el=>{
      let bg=getComputedStyle(el).backgroundColor,parent=el.parentElement;
      while(bg==="rgba(0, 0, 0, 0)"&&parent){bg=getComputedStyle(parent).backgroundColor;parent=parent.parentElement;}
      if(bg==="rgba(0, 0, 0, 0)")bg=getComputedStyle(document.documentElement).backgroundColor;
      const fg=getComputedStyle(el).color;
      return {tag:el.tagName,text:(el.innerText||"").trim().slice(0,48),ratio:contrast(fg,bg)};
    }).filter(x=>x.ratio!==null&&x.ratio<4.5);
    return {
     title:document.title,heading:document.querySelector("h1")?.innerText??null,
     loadingState:/(checking your saved workouts|loading your saved programs|loading saved sessions)/i.test(document.body?.innerText||""),
     documentWidth:document.documentElement.scrollWidth,viewportWidth:innerWidth,
     bodyFont:style.fontFamily,bodyColor:style.color,bodyBackground:style.backgroundColor,
     mainBackground:mainStyle?.backgroundColor??null,
     headingCount:document.querySelectorAll("h1").length,
     unlabelled,smallTargets,tooSmallPreferred,contrastChecks,
     buttons:[...document.querySelectorAll("button")].filter(visible).map(el=>({text:el.innerText.trim(),...rect(el),disabled:el.disabled})),
     links:[...document.querySelectorAll("a")].filter(visible).map(el=>({text:el.innerText.trim().slice(0,60),href:el.getAttribute("href"),...rect(el)}))
    };
   });
   if(result.loadingState)add(name,viewport.name,"app-not-settled","The application remained in an initial loading state; verify its runtime modules and local authority.");
   if(pageErrors.length)add(name,viewport.name,"runtime-errors",JSON.stringify(pageErrors));
   if(result.documentWidth>result.viewportWidth)add(name,viewport.name,"responsive-overflow",result.documentWidth+"px content in "+result.viewportWidth+"px viewport");
   if(result.headingCount!==1)add(name,viewport.name,"heading-hierarchy","Expected one visible h1; found "+result.headingCount);
   if(result.unlabelled.length)add(name,viewport.name,"form-labels",JSON.stringify(result.unlabelled));
   if(result.smallTargets.length)add(name,viewport.name,"target-size-hard-fail",JSON.stringify(result.smallTargets));
   if(result.contrastChecks.length)add(name,viewport.name,"text-contrast",JSON.stringify(result.contrastChecks));
   if(result.tooSmallPreferred.length)add(name,viewport.name,"target-size-preferred-44px",JSON.stringify(result.tooSmallPreferred));
   if(viewport.name==="mobile"){
    await page.keyboard.press("Tab");
    const focus=await page.evaluate(()=>{const el=document.activeElement,s=getComputedStyle(el);return {tag:el.tagName,text:(el.innerText||el.getAttribute("aria-label")||"").trim().slice(0,60),outlineStyle:s.outlineStyle,outlineWidth:s.outlineWidth,boxShadow:s.boxShadow};});
    if(focus.tag==="BODY"||(focus.outlineStyle==="none"&&focus.boxShadow==="none"))add(name,viewport.name,"keyboard-focus","First tab stop has no visible focus indicator: "+JSON.stringify(focus));
   }
   await page.screenshot({path:resolve(output,name.split("/").pop().replace(".html","")+"-"+viewport.name+".png"),fullPage:true});
   if(viewport.name==="mobile")console.log("BFIT_APP_UI_AUDIT "+JSON.stringify({page:name,viewport:viewport.name,...result,pageErrors}));
   await page.close();
  }
 }
 const report={generatedAt:new Date().toISOString(),pages,viewports,findings};
 writeFileSync(resolve(output,"report.json"),JSON.stringify(report,null,2)+"\n");
 console.log("BFIT_APP_UI_AUDIT_SUMMARY "+JSON.stringify({pages:pages.length,viewports:viewports.length,checks:pages.length*viewports.length,findings:findings.length,hardFailures:findings.filter(x=>["app-not-settled","runtime-errors","responsive-overflow","heading-hierarchy","form-labels","target-size-hard-fail","keyboard-focus","text-contrast"].includes(x.category)).length,report:resolve(output,"report.json")}));
 assert.equal(findings.filter(x=>["app-not-settled","runtime-errors","responsive-overflow","heading-hierarchy","form-labels","target-size-hard-fail","keyboard-focus","text-contrast"].includes(x.category)).length,0,"BFIT app UI audit found blocking accessibility/responsive issues; see artifacts/bfit-app-ui-audit/report.json");
}finally{await browser.close();await new Promise(resolveClose=>server.close(resolveClose));}
