// Local-only release packaging. No account access, network, publishing or payment creation.
// Run node scripts/build-paid-catalog.mjs --test, or after owner approval:
// node scripts/build-paid-catalog.mjs --build /private/path/approved.json /private/path/new-storefront-folder
// Gates are human attestations, NOT automatic verification. Keep config outside the repository.
import {readFileSync,writeFileSync,existsSync,realpathSync,readdirSync,mkdirSync} from 'node:fs';
import {resolve,relative,isAbsolute,dirname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {splitStorefront,checkStorefront} from './split-paid-storefront.mjs';
import {packageCommercialPages,verifyCommercialPages} from './package-commercial-storefront.mjs';
import {singleFileStorefront,checkSingleFile} from './single-file-storefront.mjs';
// The closed commercial preview is a historical fixture, not the live Tiiny catalog.
// Only closed previews and synthetic packaging tests are available; --build remains disabled.
// Keep its coaching prices aligned with the legacy closed billing config, independently of public Hub prices.
// The closed storefront has its own local navigation. Remove only the generated
// public Hub chrome before packaging; relative Hub links are invalid in Tiiny.
const hubCoaching=readFileSync(new URL('../coaching/index.html',import.meta.url),'utf8')
 .replace(/<style id="bfit-ecosystem-navigation">[\s\S]*?<\/style>/,'')
 .replace(/<!-- BFIT ECOSYSTEM NAV START -->[\s\S]*?<!-- BFIT ECOSYSTEM NAV END -->/,'')
 .replace(' data-bfit-ecosystem-page="hub"','');
const previewBilling=JSON.parse(readFileSync(new URL('../config/bfit-coaching-billing-options.json',import.meta.url),'utf8'));
if(previewBilling.productionEnabled!==false||previewBilling.tiers.find(t=>t.key==='coaching_premium')?.monthlyCents!==19900||previewBilling.tiers.find(t=>t.key==='coaching_elite')?.monthlyCents!==49900)throw Error('Review closed coaching price fixture');
if((hubCoaching.match(/\$249\b/g)||[]).length!==3||(hubCoaching.match(/\$599\b/g)||[]).length!==3)throw Error('Review Hub coaching price projection');
const coaching=hubCoaching.replace(/\$249\b/g,'$199').replace(/\$599\b/g,'$499');
const trainingDemo=readFileSync(new URL('../coaching/training-demo.js',import.meta.url),'utf8');
function packageStorefront(source,closed){const base=splitStorefront(source);checkStorefront(base,closed);const pages=packageCommercialPages(base,coaching,trainingDemo);verifyCommercialPages(pages,closed);const single=singleFileStorefront(pages);checkSingleFile(single);return {'index.html':single};}
function assembleCatalog(html,cfg){
 const ids=["mobility","conditioning","weekend_warrior","glutes"];
 const gates=["ownerReleaseApproved","rdReviewComplete","manualPilotsApproved","termsApproved","privacyApproved","eligibilityApproved","hostVerified","formsVerified","paymentVerified","deliveryVerified","economicsReviewed","regressionsPassed"];
 const esc=s=>String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
 function check(ok,msg){if(!ok)throw new Error(msg);}
 function swap(s,from,to){check(s.split(from).length===2,"Unexpected marker: "+from.slice(0,80));return s.replace(from,()=>to);}
 const formUrl=s=>typeof s==="string"&&/^https:\/\/(?:forms\.gle\/[A-Za-z0-9_-]+|docs\.google\.com\/forms\/d\/e\/[A-Za-z0-9_-]+\/viewform)\/?$/.test(s);
 check(cfg&&gates.every(k=>cfg.gates?.[k]===true),"All release gates require explicit owner confirmation; not automatic verification.");
 check(typeof cfg.termsVersion==="string"&&/^[A-Za-z0-9._-]{1,40}$/.test(cfg.termsVersion),"Approved terms version required.");
 check(typeof cfg.termsText==="string"&&cfg.termsText.trim().length>=80&&typeof cfg.privacyText==="string"&&cfg.privacyText.trim().length>=80,"Provide complete approved terms and privacy text.");
 check(typeof cfg.contactEmail==="string"&&/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(cfg.contactEmail)&&!/\.(invalid|example|test)$/i.test(cfg.contactEmail),"Actual public business contact required.");
 check(ids.every(k=>formUrl(cfg.forms?.[k]))&&new Set(ids.map(k=>cfg.forms[k].replace(/\/$/,""))).size===4,"Four distinct verified responder URLs required; no edit or payment links.");
 check(!/buy\.stripe\.com|checkout\.stripe\.com|sk_live_|sk_test_|<script|<form\b/i.test(html),"Unexpected checkout or script/form in source.");
 check((html.match(/Requests will open after the service and payment process is ready\./g)||[]).length===4,"Four closed markers required.");
 let out=swap(html,'<meta name="robots" content="noindex,nofollow">','<meta name="robots" content="index,follow">');
 out=swap(out,"BFit Training Programs — draft preview","BFit Training Programs");
 out=swap(out,'<p class="preview">Draft preview · Programs are not accepting orders yet.</p>',"");
 for(const k of ids){
  const match=out.match(new RegExp('<section class="detail" id="'+k+'">[\\s\\S]*?<\\/section>'));
  check(match&&match[0].includes("Requests will open after the service and payment process is ready."),"Missing product section "+k);
  out=out.replace(match[0],()=>swap(match[0],'<p class="muted">Requests will open after the service and payment process is ready.</p>',`<div class="actions"><a class="action" href="${esc(cfg.forms[k])}">Request this program</a></div><p class="muted">I review your questionnaire before sending payment instructions. <a href="#terms">Service terms</a> · <a href="#privacy">Privacy</a></p>`));
 }
 out=swap(out,"<p>Program purchases are not open yet. I’m testing the exact screening, payment and questionnaire steps before taking orders.</p>","");
 out=swap(out,"Choose a program and complete a private questionnaire when requests open.","Choose a program and complete its questionnaire. Read the privacy notice before sending any information.");
 out=swap(out,"Requests are currently closed while the delivery and payment process is being finalized. The free resources remain available.","Choose a program above to request a plan. I’ll review your information before accepting an order and sending payment instructions.");
 // Active catalog uses approved versioned terms, not preview targets.
 out=swap(out,"The proposed delivery target is three business days after acceptance, complete information and verified payment. The planned clarification and correction window is seven calendar days after delivery. I’ll confirm the final terms before requests open.","See the service terms below for the agreed delivery and clarification window. Download and keep your private workbook.");
 out=swap(out,"The proposed policy allows a full refund before I begin writing your plan. Requests after programming begins would be reviewed individually, with applicable consumer rights respected. Final terms will be confirmed before requests open.","See the approved service terms below for cancellation and refund details.");
 out=swap(out,"The planned launch is for adults aged 18 and older in the United States. I’ll confirm eligibility before requests open and review each request before accepting an order.","See the approved service terms below for eligibility. I review each request before accepting an order.");
 out=swap(out,"<footer><nav",`<section id="terms"><h2>Service terms</h2><p class="muted">Version ${esc(cfg.termsVersion)}</p>${cfg.termsText.trim().split(/\n\s*\n/).map(s=>"<p>"+esc(s)+"</p>").join("")}</section><section id="privacy"><h2>Privacy</h2>${cfg.privacyText.trim().split(/\n\s*\n/).map(s=>"<p>"+esc(s)+"</p>").join("")}<p>Questions? <a href="mailto:${esc(cfg.contactEmail)}">${esc(cfg.contactEmail)}</a></p></section><footer><nav`);
 check((out.match(/Request this program/g)||[]).length===4&&!/buy\.stripe\.com|checkout\.stripe\.com|sk_live_|sk_test_|<script|<form\b/i.test(out),"Unsafe or incomplete output.");
 return out;
}
function testCatalog(html,assemble){
 const gates=Object.fromEntries(["ownerReleaseApproved","rdReviewComplete","manualPilotsApproved","termsApproved","privacyApproved","eligibilityApproved","hostVerified","formsVerified","paymentVerified","deliveryVerified","economicsReviewed","regressionsPassed"].map(k=>[k,true]));
 const c={gates,termsVersion:"TEST-v1",termsText:"Fictional test only. ".repeat(5),privacyText:"Fictional privacy test only. ".repeat(5),contactEmail:"fixture@domain.example.org",forms:{mobility:"https://forms.gle/TESTmobility",conditioning:"https://forms.gle/TESTconditioning",weekend_warrior:"https://docs.google.com/forms/d/e/TESTweekend/viewform",glutes:"https://forms.gle/TESTglutes"}};
 let passed=0;function ok(v,m){if(!v)throw Error(m);passed++}function rejects(p,m){let rejected=false;try{assemble(html,p)}catch{rejected=true}ok(rejected,m)}
 const o=assemble(html,c);ok((o.match(/Request this program/g)||[]).length===4,"count");ok(!o.includes("Draft preview")&&!o.includes("Requests will open"),"closed marker");ok(o.includes('id="terms"')&&o.includes('id="privacy"'),"terms");ok(!o.includes("checkout.stripe.com"),"no direct payment");
 for(const k of Object.keys(gates))rejects({...c,gates:{...gates,[k]:false}},k);
 rejects({...c,forms:{...c.forms,glutes:c.forms.mobility}},"duplicate");
 rejects({...c,forms:{...c.forms,glutes:"https://docs.google.com/forms/d/TEST/edit"}},"edit");
 rejects({...c,forms:{...c.forms,glutes:"https://buy.stripe.com/test"}},"checkout");
 rejects({...c,forms:{...c.forms,glutes:"http://forms.gle/TEST"}},"http");
 rejects({...c,forms:{...c.forms,glutes:"https://forms.gle.evil.example/TEST"}},"spoof");
 rejects({...c,termsText:""},"missing terms");rejects({...c,privacyText:""},"missing privacy");rejects({...c,contactEmail:"test@example.invalid"},"contact");
 ok(assemble(html,{...c,termsText:c.termsText+"<img src=x onerror=alert(1)>"}).includes("&lt;img"),"escaping");
 packageStorefront(html,true);ok(true,'closed commercial package');
 packageStorefront(o,false);ok(true,'active commercial package');
 return passed;
}
const root=realpathSync(fileURLToPath(new URL('../',import.meta.url)));
const html=readFileSync(new URL('../docs/paid-catalog-preview/index.html',import.meta.url),'utf8');
if(process.argv[2]==='--test'){console.log(testCatalog(html,assembleCatalog)+' catalog checks passed (synthetic)');}
else if(process.argv[2]==='--check-closed'||process.argv[2]==='--sync-closed'){
 const pages=packageStorefront(html,true);
 const folder=resolve(root,'build');
 if(process.argv[2]==='--sync-closed'){
  // Never silently replace an open catalog or remove unrelated files.
  for(const name of readdirSync(folder)){if(!(name in pages))throw Error('Unexpected build file '+name);if(!['coaching.html','training-demo.js'].includes(name)&&!readFileSync(resolve(folder,name),'utf8').includes('Draft preview · Programs are not accepting orders yet.'))throw Error('Refusing to overwrite active or unknown output');}
  for(const [name,body] of Object.entries(pages))writeFileSync(resolve(folder,name),body);
 }
 if(readdirSync(folder).sort().join('|')!==Object.keys(pages).sort().join('|'))throw Error('Unexpected storefront output files');
 for(const [name,body] of Object.entries(pages))if(readFileSync(resolve(folder,name),'utf8')!==body)throw Error('Storefront drift: '+name);
 console.log('Single self-contained storefront verified (program orders closed)');
}
else if(process.argv[2]==='--build'&&process.argv.length===5){
 throw Error("Active release disabled pending reconciled screening/payment/intake implementation and explicit release approval. Closed previews and synthetic packaging tests remain available.");
 const config=realpathSync(resolve(process.argv[3])),output=resolve(process.argv[4]);
 function outside(p){const r=relative(root,p);return r==='..'||r.startsWith('..'+sep)||isAbsolute(r);}
 if(!outside(config)||!outside(realpathSync(dirname(output)))||existsSync(output))throw Error('Use private paths outside repository and a new output directory.');
 const pages=packageStorefront(assembleCatalog(html,JSON.parse(readFileSync(config,'utf8'))),false);
 mkdirSync(output);for(const [name,body] of Object.entries(pages))writeFileSync(resolve(output,name),body,{flag:'wx'});
 console.log('Generated one self-contained local index.html with four page views; verify before approved deployment.');
}else{throw Error('Use --test, --check-closed, --sync-closed or --build <approved private JSON> <new private output directory>.');}
