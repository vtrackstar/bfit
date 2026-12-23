// Cooperating same-origin diagnostic pages only. No fallback, no production auth.
export async function acquireTimerPageLock(locks){
 if(!locks||typeof locks.request!=="function")return null;
 let release,settle;
 const result=new Promise(r=>settle=r),hold=new Promise(r=>release=r);
 try{
  void locks.request("bfit-fictional-5k-page-owner-v1",{mode:"exclusive",ifAvailable:true},async lock=>{
   if(!lock){settle(null);return;}
   settle(Object.freeze({release:()=>release()}));await hold;
  }).catch(()=>settle(null));
 }catch{settle(null);}
 return result;
}
