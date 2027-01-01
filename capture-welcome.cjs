const {chromium}=require('playwright'), fs=require('fs'), assert=require('assert');
(async()=>{
const b=await chromium.launch();try{
const page=await b.newPage({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:2,hasTouch:true});
const url='https://bfit-app.trainwithbfit.workers.dev/bfit/app/app/index.html';
const r=await page.goto(url,{waitUntil:'networkidle'});assert(r.ok()&&page.url()===url);
await page.evaluate(()=>document.fonts.ready);
const labels=['Welcome to BFIT Personal','Let’s get started','Get started →','Continue to your Today dashboard','Browse educational resources','Sign in or recover records'];
const clean=s=>s.replace(/’/g,"'").replace(/\s+/g,' ').trim().toLowerCase();
const visible=clean(await page.locator('body').innerText());
fs.writeFileSync('summary.txt',JSON.stringify(labels.map(x=>[x,visible.includes(clean(x))])));
assert(!visible.includes('start saving workouts on this device'));
await page.screenshot({path:'welcome.png',animations:'disabled'});
}finally{await b.close()}})()