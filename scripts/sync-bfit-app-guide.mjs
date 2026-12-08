// Public copy and the Hub teaser share a reviewed release record. No network/provider actions.
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const configPath='config/bfit-app-guide.json';
const render=(cfg,css,interaction,visual)=>{
 const e=x=>String(x).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
 const live=cfg.release.status==="available";
 const features=cfg.features.filter(f=>live?f.status==="available":f.status==="planned");
 const primary=live?`<a class="primary open-app" href="${e(cfg.release.url)}">Open the BFit App</a>`:'<p class="release-status">Coming Soon</p>';
 const rows=features.map(f=>`<article class="card"><h3>${e(f.title)}</h3><p>${e(live?f.available:f.planned)}</p></article>`).join("\n");
 const intro=live?"I built the BFit App to make it easier to get to your training. Here’s what you can use right now and how to open it on your device.":"I’m building the BFit App to make it easier to follow your workouts, track your progress and stay consistent with your training. I want you to be able to get to your workout without having to search through the entire Hub.";
 const saved=live&&features.some(f=>f.id==="records")?'<p>Return to the same browser or home-screen icon where you saved your workouts. On iPhone and iPad, the icon can have its own workout history, separate from Safari. Before switching devices or browsers, open More and download a copy of your saved records. Keep that file somewhere safe. Don’t clear browser data, remove the app or start over to fix missing workouts. A downloaded file does not automatically bring workouts back; keep the original records.</p>':'<p>On some phones, the home-screen app and the browser can keep separate workout histories. If you already have saved workouts, keep using the place where you saved them until you know how to bring them across. I’ll explain BFit’s saving and download options here before launch.</p>';
 const install=live?"Open the BFit App using the link above. You can train in your browser. If you want a home-screen icon, add it before you start saving workouts, then use that same icon each time.":"When BFit is ready, you’ll find the app link at the top of this page. You can use it in your browser or add an icon to your home screen if your device supports it. If you plan to use the icon, set it up before you start saving workouts. These are the usual steps; I’ll confirm which options work with BFit before launch.";
 return `<!doctype html>
<html lang="en" data-bfit-resource="hub" data-bfit-surface="dark"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>The BFit App | BFit Training Hub</title>
<meta name="description" content="Learn what you can use the BFit App for and how to open it on your phone or computer.">
<meta name="robots" content="${live?"index,follow":"noindex,follow"}">
<link rel="canonical" href="https://vtrackstar.github.io/bfit/app-guide/">
<style>
*{box-sizing:border-box}body{margin:0;color:var(--bfit-text);line-height:1.6;font-family:var(--bfit-font);overflow-wrap:anywhere}
main{max-width:920px;margin:auto;padding:20px 20px 64px}nav.site{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px 0;border-bottom:1px solid var(--bfit-line)}
header{padding:36px 0 20px}h1{font-size:clamp(2.25rem,7vw,3.7rem);letter-spacing:-.045em;line-height:1.1;margin:8px 0 16px}h2{font-size:clamp(1.45rem,4vw,1.9rem);line-height:1.2;margin:0 0 14px}h3{font-size:1.13rem;margin:0 0 8px;color:var(--bfit-heading)}p{max-width:70ch;margin:0 0 14px;color:var(--bfit-muted)}
.eyebrow,.tagline{color:var(--bfit-action);font-weight:700}.eyebrow{font-size:.85rem;letter-spacing:.08em;text-transform:uppercase}.release-status{color:var(--bfit-text);font-weight:700;margin:16px 0 0}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,250px),1fr));gap:12px}
section{margin:32px 0;scroll-margin-top:16px}.card,.panel{padding:20px;border:1px solid var(--bfit-line);border-radius:var(--bfit-radius);background:var(--bfit-card);min-width:0}.card p:last-child,.panel p:last-child{margin-bottom:0}.panel+.panel{margin-top:12px}.panel ol{padding-inline-start:1.5rem;margin:10px 0 16px;color:var(--bfit-text)}li+li{margin-top:6px}
a{color:var(--bfit-action);text-underline-offset:3px}.primary{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:10px 18px;font-weight:750;text-decoration:none;max-width:100%;text-align:center}.return-links{display:flex;justify-content:center;flex-wrap:wrap;gap:12px;margin-top:24px}.skip-to-content{position:absolute;left:12px;top:-100px;background:var(--bfit-card);padding:12px;z-index:5}.skip-to-content:focus{top:12px}
footer{border-top:1px solid var(--bfit-line);padding-top:24px} @media(max-width:380px){main{padding-inline:14px}.card,.panel{padding:16px}}@media print{body{color:#000!important;background:#fff!important}p,h1,h2,h3{color:#000!important}.card,.panel{background:#fff!important;border-color:#777!important;break-inside:avoid}.skip-to-content,.return-links,nav.site{display:none!important}a{color:#000!important}}
</style>
<!-- BFIT DESIGN SNAPSHOT START -->
<style id="bfit-design-system">
${css}</style>
<!-- BFIT DESIGN SNAPSHOT END -->
<style id="bfit-interaction-pass2">
${interaction}</style>
<style id="bfit-visual-navigation">
${visual}</style>
</head><body><a class="skip-to-content" href="#main-content">Skip to main content</a>
<main id="main-content" tabindex="-1"><nav class="site" aria-label="Site"><strong>BFit Training Hub</strong><a class="bfit-common-hub" href="https://vtrackstar.github.io/bfit/">BFit Hub</a></nav>
<header><p class="eyebrow">Train · Track · Learn</p><h1>The BFit App</h1><p class="tagline">Your training. Your progress. One place.</p><p>${intro}</p>${primary}</header>
<nav class="bfit-nav-row" aria-label="On this page"><a class="bfit-nav-chip" href="#use">What the app does</a><a class="bfit-nav-chip" href="#install">Add it to your device</a><a class="bfit-nav-chip" href="#records">Saving your workouts</a><a class="bfit-nav-chip" href="#help">Getting help</a></nav>
<section id="use" aria-labelledby="use-title"><h2 id="use-title">${live?"What you can use it for":"What I’m building it for"}</h2><div class="grid">${rows}</div></section>
<div class="return-links"><a class="bfit-common-hub" href="https://vtrackstar.github.io/bfit/">BFit Hub</a></div>
<section id="install" aria-labelledby="install-title"><h2 id="install-title">Add it to your device</h2><p>${install}</p>
<div class="panel"><h3>iPhone or iPad</h3><ol><li>Open the BFit App page in Safari (rather than this guide).</li><li>Tap Share. If you don’t see Share, open Safari’s menu first.</li><li>Choose Add to Home Screen. On some devices, you may need to choose View More or Edit Actions first.</li><li>If Open as Web App appears, turn it on, then tap Add.</li><li>Open the new icon from your home screen.</li></ol><p>Need help finding the option? <a href="https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios">iPhone steps</a> · <a href="https://support.apple.com/en-ca/guide/ipad/ipad8f1f7a29/ipados">iPad steps</a>.</p></div>
<div class="panel"><h3>Android phone or tablet</h3><ol><li>Open the BFit App page in Chrome.</li><li>Tap the three dots beside the address bar.</li><li>Choose Install and create shortcut, then Install, if offered. Some versions say Install app or Add to Home screen.</li><li>Follow the prompts, then open the icon on your home screen. A shortcut may simply open the website.</li></ol><p><a href="https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid&amp;hl=en">Chrome’s Android installation help</a></p></div>
<div class="panel"><h3>Computer</h3><ol><li>Open the BFit App page in Chrome.</li><li>Look for Install beside the address bar, or open the three-dot menu and look under Cast, save, and share.</li><li>If Install page as app appears, follow the prompts. You can also bookmark the page and use it in your browser.</li></ol><p><a href="https://support.google.com/chrome/answer/9658361?co=genie.platform%3DDesktop&amp;hl=en">Chrome’s computer installation help</a></p></div>
<p>Can’t find the install option? You can still use the website when it’s available. If the link opens inside Instagram or TikTok, copy it and open it in Safari or Chrome. Menu names vary by device and browser.</p></section>
<section id="records" aria-labelledby="records-title"><h2 id="records-title">Saving your workouts</h2>${saved}<p>Adding an icon to your home screen doesn’t download all your workouts. If offline downloads are available, save the guides or workouts you need while you have internet. Check that they open before you leave your connection.</p></section>
<section id="help" aria-labelledby="help-title"><h2 id="help-title">Getting help</h2><p>If you’re not sure what to work on, start with the free resources in the Hub. If you want me to build a plan around your goals, schedule and equipment, explore my personalized training services. I’ll keep this page updated as the app changes.</p><div class="bfit-nav-row"><a class="bfit-nav-chip" href="../start/">Find a starting point</a><a class="bfit-nav-chip" href="../services/">Personalized training services</a></div></section>
<footer><div class="return-links"><a class="bfit-common-hub" href="https://vtrackstar.github.io/bfit/">BFit Hub</a><a class="bfit-common-top" href="#main-content">Back to top</a></div></footer></main></body></html>\n`;
};
const validate=(cfg,fingerprint)=>{
 const fail=m=>{throw Error(m)};
 if(cfg.schema!==1||!["coming-soon","available"].includes(cfg.release.status))fail("Unknown app release state");
 if(!/^[a-f0-9]{40}$/.test(cfg.reviewedCandidate))fail("Exact reviewed candidate required");
 const seen=new Set();if(!Array.isArray(cfg.features)||cfg.features.length===0)fail("Feature review required");for(const f of cfg.features){if(!/^[a-z0-9-]+$/.test(f.id)||seen.has(f.id)||!["planned","available","hidden"].includes(f.status)||!f.title?.trim()||!f.planned?.trim()||!f.available?.trim())fail("Invalid feature "+f.id);seen.add(f.id);}
 const rel=cfg.release;
 if(rel.status==='available'&&rel.approvedRevision!==cfg.reviewedCandidate)fail('Approved revision must match the reviewed candidate');
 if(rel.status==="coming-soon"){if(Object.entries(rel).some(([k,v])=>k!=="status"&&v!==null)||cfg.features.some(f=>f.status==="available"))fail("Prelaunch cannot advertise active app");return;}
 if(!/^[a-f0-9]{40}$/.test(rel.approvedRevision||"")||!rel.ownerApproval?.trim()||!rel.hostVerification?.trim()||!rel.installVerification?.trim()||!/^[a-f0-9]{64}$/.test(rel.sourceFingerprint||""))fail("Missing owner, hosted release, physical install or source review evidence");
 const url=new URL(rel.url);if(url.protocol!=="https:"||url.username||url.password||url.search||url.hash||/rehearsal|diagnostic|preview|localhost/i.test(url.href)||url.href==="https://vtrackstar.github.io/bfit/app-guide/")fail("Use actual approved HTTPS app entry, not a diagnostic or guide");
 if(!["train","progress","learn","records"].every(id=>cfg.features.some(f=>f.id===id&&f.status==="available")))fail("Train, Track, Learn and local record guidance must be approved before activating the existing Hub card; change the card’s promise explicitly for a narrower launch.");
 if(rel.sourceFingerprint!==fingerprint)fail("App source changed; review feature availability, installation and saving instructions, and refresh evidence before publishing.");
};
const teaser=(html,cfg)=>{
 const m=html.match(/<(?:button|a)\b[^>]*class="card card--coming"[^>]*>[\s\S]*?<\/(?:button|a)>/);if(!m)throw Error("Missing Hub teaser");
 let block=m[0];const live=cfg.release.status==="available";
 block=block.replace(/^<(?:button|a)\b[^>]*>/,live?'<a class="card card--coming" href="app-guide/" data-app-guide="available">':'<button class="card card--coming" type="button" disabled data-app-guide="coming-soon">').replace(/<\/(?:button|a)>$/g,live?"</a>":"</button>").replace(/<span class="card-action">[^<]*<\/span>/,`<span class="card-action">${live?"Explore the BFit App":"Coming Soon"}</span>`).replace(/<span class="coming-description">[^<]*<\/span>/,`<span class="coming-description">${live?"See what you can use the BFit App for and how to open it on your device.":"I'm building an app to make it easier to follow your workouts, track your progress and stay consistent with your training."}</span>`);
 return html.replace(m[0],block).replace(/(<h2 id="upcoming-title">)[^<]*(<\/h2>)/,(_,open,close)=>open+(live?"The BFit App":"Coming next")+close);
};
const read=p=>fs.readFileSync(p,'utf8');
const fingerprint=()=>{const files=execFileSync('git',['ls-files','-z','--','app/','guides/','milestones/','exercise-library/','shared/','assets/','technical/native-reliability/','technical/app-integration/','technical/offline/','technical/production/','technical/backend/']).toString().split('\0').filter(Boolean).sort();const h=createHash('sha256');for(const p of files){h.update(p+'\0');h.update(createHash('sha256').update(fs.readFileSync(p)).digest('hex')+'\0');}return h.digest('hex');};
const cfg=JSON.parse(read(configPath));
if(process.argv.includes('--fingerprint')){console.log(fingerprint());process.exit(0);}
validate(cfg,cfg.release.status==='available'?fingerprint():null);
const page=render(cfg,read('assets/bfit-design.css'),read('assets/bfit-interaction.css'),read('assets/bfit-visual-navigation.css'));
const outputs=[['app-guide/index.html',page],['index.html',teaser(read('index.html'),cfg)]];
for(const [p,content] of outputs){if(process.argv.includes('--check'))assert.equal(read(p),content,'Stale generated app guide or teaser: '+p);else{fs.mkdirSync(p.split('/').slice(0,-1).join('/')||'.',{recursive:true});fs.writeFileSync(p,content);}}
if(process.argv.includes('--check')){
 const sample=structuredClone(cfg);sample.release={status:'coming-soon',url:null,approvedRevision:null,ownerApproval:null,hostVerification:null,installVerification:null,sourceFingerprint:null};sample.features=sample.features.map(f=>({...f,status:'planned'}));validate(sample,null);const future=structuredClone(sample);future.reviewedCandidate='a'.repeat(40);future.release={status:'available',url:'https://app.example.invalid/bfit/',approvedRevision:'a'.repeat(40),ownerApproval:'synthetic',hostVerification:'synthetic',installVerification:'synthetic',sourceFingerprint:'b'.repeat(64)};for(const feature of future.features){if(['train','progress','learn','records'].includes(feature.id))feature.status='available';}validate(future,'b'.repeat(64));assert.throws(()=>validate(future,'c'.repeat(64)));assert.throws(()=>validate({...future,release:{...future.release,ownerApproval:null}},'b'.repeat(64)));assert.throws(()=>validate({...future,release:{...future.release,url:'https://example.invalid/app-rehearsal/'}},'b'.repeat(64)));assert.throws(()=>validate({...sample,features:future.features},null));assert.match(teaser(read('index.html'),future),/href="app-guide\/" data-app-guide="available"/);const futureHtml=render(future,read('assets/bfit-design.css'),read('assets/bfit-interaction.css'),read('assets/bfit-visual-navigation.css'));assert.match(futureHtml,/href="https:\/\/app.example.invalid\/bfit\/"/);assert.match(futureHtml,/Follow an available workout/);assert.doesNotMatch(futureHtml,/Download selected guides and workouts while you have internet/);assert.throws(()=>validate({...future,reviewedCandidate:'d'.repeat(40)},'b'.repeat(64)));assert.throws(()=>validate({...future,features:future.features.map(f=>f.id==='records'?{...f,status:'hidden'}:f)},'b'.repeat(64)));assert.match(teaser(read('index.html'),future),/<h2 id="upcoming-title">The BFit App<\/h2>/);assert.match(render(sample,read('assets/bfit-design.css'),read('assets/bfit-interaction.css'),read('assets/bfit-visual-navigation.css')),/noindex,follow/);console.log('PASS app guide, shared teaser, release and stale source guards');
}
