// Reusable report buttons for the connected Plus Progress host. This component
// has no authorization authority and never enables itself. Inject the real
// createReportDelivery adapter, an epoch and explicit availability from the
// connected application. Preview mounts use disposable synthetic adapters only.
export function mountPlusReportControls({document,host,delivery,period,scope="recorded",endDay,readEpoch,eligible,download}={}){
 if(!document||!host||typeof delivery?.prepare!=="function"||typeof delivery?.cancel!=="function"||typeof readEpoch!=="function"||typeof eligible!=="function"||typeof download!=="function")throw TypeError("Explicit Plus report adapters required");
 const section=document.createElement("section"),title=document.createElement("h2"),description=document.createElement("p"),status=document.createElement("p");
 title.textContent="Your performance reports";description.textContent="Save a professional review to revisit or share with your coach.";status.setAttribute("role","status");status.setAttribute("aria-live","polite");
 section.className="plus-report-actions";description.className="muted";status.className="muted";section.append(title,description);
 let disposed=false,busy=false,serial=0;
 const controls=[];
 for(const [format,label] of [["pdf","Download PDF"],["xlsx","Download Excel"]]){
  const button=document.createElement("button");button.type="button";button.textContent=label;button.dataset.reportFormat=format;
  button.onclick=async()=>{
   if(disposed||busy||eligible()!==true)return;
   const epoch=readEpoch(),token=++serial;
   busy=true;for(const b of controls)b.disabled=true;status.textContent="Preparing your report…";
   const current=()=>!disposed&&serial===token&&readEpoch()===epoch&&eligible()===true&&section.isConnected;
   try{
    const result=await delivery.prepare({format,period,scope,endDay});
    if(!current())return;
    if(result.status!=="prepared"||result.format!==format||result.scope!==scope||!(result.bytes instanceof Uint8Array)||!result.bytes.length){status.textContent="Report unavailable. Your saved data is unchanged.";return;}
    await download(result);
    if(current())status.textContent="Report prepared.";
   }catch{if(current())status.textContent="Report unavailable. Your saved data is unchanged.";}
   finally{if(!disposed&&serial===token){busy=false;for(const b of controls)b.disabled=eligible()!==true;}}
  };
  controls.push(button);section.append(button);
 }
 section.append(status);if(eligible()===true)host.append(section);
 return ()=>{disposed=true;serial++;delivery.cancel();section.remove();};
}
export function downloadLocalReport(document,result){
 if(!["pdf","xlsx"].includes(result?.format)||!(result.bytes instanceof Uint8Array)||!result.bytes.length||!/^bfit-training-review-\d{4}-\d{2}-\d{2}\.(?:pdf|xlsx)$/.test(result.filename)||!["application/pdf","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"].includes(result.mime))throw Error("Invalid report download");
 const win=document.defaultView,url=win.URL.createObjectURL(new win.Blob([result.bytes],{type:result.mime})),a=document.createElement("a");
 a.href=url;a.download=result.filename;document.body.append(a);
 try{a.click();}finally{a.remove();win.setTimeout(()=>win.URL.revokeObjectURL(url),1000);}
}
