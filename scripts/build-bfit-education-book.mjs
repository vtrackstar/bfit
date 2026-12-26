import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

// Source-specific admission profiles; do not treat unknown interactive pages as books.
const profiles = {
 mobility: {title:'Mobility', accent:'#a9d4b3', ids:['learn','methods','explore','ninety','overhead-squat','training','references'],heading:':scope > h2',subtitle:'.hero h1',intro:':scope > .hero > p, :scope > p[data-guide-overview]',companion:'../build-your-mobility/',companionLabel:'Your First Mobility Routine',note:'This is a reading edition. To build and record a routine, use the interactive guide.',tables:0,minimumLinks:15},
 'run-strong': {title:'Run Strong',accent:'#91d9d4',ids:['start','effort','zones','terms','build','week','progress','coaching','sources'],heading:':scope > .section-head h2',subtitle:'.hero-sub',intro:':scope > .hero .hero-copy p:not(.eyebrow)',companion:'../../milestones/first-5k/',companionLabel:'Your First 5K',note:'This is a reading edition, not a runnable workout, safety check or training log. Follow the readiness and safety guidance; use the website for current interactive tools. All lesson sections are expanded; use the contents or PDF bookmarks. References to website controls apply online.',tables:11,minimumLinks:30}
};
const key = process.argv[2] || 'mobility';
const profile = profiles[key];assert.ok(profile,'Unknown education book profile');
const source = 'guides/'+key+'/index.html';
const base = 'https://vtrackstar.github.io/bfit/guides/'+key+'/';
const out = key==='mobility'?'artifacts/bfit-education-book':'artifacts/bfit-education-book/'+key;
const raw = await fs.readFile(source, 'utf8');
const digest = crypto.createHash('sha256').update(raw).digest('hex');
const edition = 'Source edition ' + digest.slice(0,12);
await fs.mkdir(out,{recursive:true});
const browser = await chromium.launch({headless:true});
try {
 const context = await browser.newContext({offline:true,serviceWorkers:'block',viewport:{width:768,height:1100}});
 const page = await context.newPage();
 await page.route('**/*',route=>route.abort());
 const result = await page.evaluate(({raw,base,edition,profile,key})=>{
  const doc = new DOMParser().parseFromString(raw,'text/html');
  const main = doc.querySelector('main');
  const chapters = [...main.querySelectorAll(':scope > section.chapter')];
  const expected = profile.ids;
  if(JSON.stringify(chapters.map(c=>c.id))!==JSON.stringify(expected)) throw Error('Chapter inventory changed; review source before export');
  const norm = s=>s.replace(/\s+/g,' ').trim();
  const text = el=>norm(el.textContent);
  const inventory = chapters.map(c=>({id:c.id,title:c.querySelector(profile.heading).textContent,sourceText:text(c),detailCount:c.querySelectorAll('details').length}));
  const book = document.implementation.createHTMLDocument(profile.title+' | BFit Training');
  book.documentElement.lang='en';
  const node=(tag,txt,cls)=>{const el=book.createElement(tag);if(txt)el.textContent=txt;if(cls)el.className=cls;return el;};
  const cover=node('header',null,'cover');cover.id='top';
  cover.append(node('p','BFIT TRAINING','brand'),node('h1',profile.title),node('p',main.querySelector(profile.subtitle).textContent,'subtitle'),node('p','Educational guide • '+edition,'edition'),node('p','Coach Bryan | BFit Training','author'));
  book.body.append(cover);
  const contents=node('nav',null,'contents');contents.setAttribute('aria-label','Contents');contents.append(node('h2','Contents'));
  const list=node('ol');
  for(const c of inventory){const li=node('li');const a=node('a',c.title);a.href='#'+c.id;li.append(a);list.append(li);}
  contents.append(list);
  contents.append(node('p',profile.note,'reading-note'));
  const interactive=node('a',profile.companionLabel);interactive.href=new URL(profile.companion,base).href;contents.append(interactive);
  book.body.append(contents);
  const body=node('main');body.id='main';
  const intro=node('section',null,'intro');intro.append(node('h2','Start here'));
  for(const p of main.querySelectorAll(profile.intro))intro.append(book.importNode(p,true));
  body.append(intro);
  for(const [i,sourceChapter] of chapters.entries()){
    const c=book.importNode(sourceChapter,true);
    // Preserve every substantive text node, even in previously closed details.
    for(const el of [...c.querySelectorAll('details')]){
      const wrapper=node('div',null,'topic');
      const summary=el.querySelector(':scope > summary');
      if(!summary)throw Error('Missing details summary');
      const heading=node('h3');while(summary.firstChild)heading.append(summary.firstChild);
      wrapper.append(heading);if(el.id)wrapper.id=el.id; if(key==='run-strong')wrapper.className='topic '+el.className;
      summary.remove();while(el.firstChild)wrapper.append(el.firstChild);el.replaceWith(wrapper);
    }
    if(text(c)!==inventory[i].sourceText)throw Error('Content drift in '+c.id);
    if(key==='run-strong'){
      for(const button of c.querySelectorAll('button')){
        if(button.id!=='print-review')throw Error('Unexpected web control '+button.id);
        const link=node('a',button.textContent);link.href=base+'#review';link.setAttribute('aria-label','Print / save checklist on the website');button.replaceWith(link);
      }
      // Preserve the source's static safety prose; do not simulate the mounted live safety ledger in a book.
      const host=c.querySelector('#manual-safety');if(host){host.textContent='Reading edition: review the safety guidance in this book. A PDF cannot check your current training safety record.';host.classList.add('reading-note');}
    }
    // Fail closed on new rich assets rather than silently losing visual meaning.
    if(c.querySelector('img,svg,video,iframe,canvas,form,input,button,script'))throw Error('New asset/interactive element needs export review in '+c.id);
    body.append(c);
  }
  book.body.append(body);
  const anchors=new Set([...book.querySelectorAll('[id]')].map(e=>e.id));
  const links=[...book.querySelectorAll('a[href]')];
  for(const a of links){
    const rawHref=a.getAttribute('href');
    if(rawHref.startsWith('#')&&anchors.has(rawHref.slice(1))) continue;
    const target=new URL(rawHref,base);if(target.protocol!=='https:')throw Error('Unexpected link protocol');
    a.href=target.href;a.removeAttribute('target');
  }
  const sourceLinks=[...chapters.flatMap(c=>[...c.querySelectorAll('a[href]')])].length;
  const expectedExtra=key==='run-strong'?1:0;
  if(body.querySelectorAll('.chapter a[href]').length!==sourceLinks+expectedExtra)throw Error('Source chapter links lost');
  const tableCount=body.querySelectorAll('table').length;
  if(tableCount!==profile.tables)throw Error('Table inventory changed; review before export');
  const style=node('style',`
    @page { size: 6in 9in; margin: 0.65in 0.58in 0.65in; }
    * { box-sizing:border-box; }
    body { margin:0; color:#20352a; background:#fff; font-family:Georgia,"Times New Roman",serif; font-size:11.5pt; line-height:1.53; overflow-wrap:break-word; }
    h1,h2,h3,.brand,.edition,.author,.subtitle,nav {font-family:Arial,sans-serif;}
    h1 {font-size:38pt; line-height:1.05;margin:0;color:#234c64;}
    h2 {font-size:20pt;line-height:1.18;margin:0 0 0.65em;color:#234c64;break-after:avoid; }
    h3 {font-size:13pt;line-height:1.3;margin:1em 0 .25em;color:#184a35;break-after:avoid;}
    p {margin:.15em 0 .65em;orphans:3;widows:3;}
    ul,ol {padding-left:1.35em;margin:0 0 .75em;}
    li {margin:.25em 0;orphans:2;widows:2;}
    a {color:#234c64;text-decoration:underline;overflow-wrap:anywhere;}
    .cover {border-top:9pt solid ${profile.accent};min-height:7.2in;padding:0.45in .1in .2in;break-after:page;}
    .brand {font-weight:bold;letter-spacing:.12em;color:#184a35;margin:0 0 1.1in;}
    .subtitle {font-size:18pt;line-height:1.3;margin:.25in 0 .55in;}
    .edition {font-size:10pt;color:#506357;}
    .author {font-size:11pt;margin-top:1.1in;color:#184a35;}
    .contents {break-after:page;}
    .contents li {padding:.09in 0;border-bottom:1px solid #d8e3db;}
    .reading-note {font-size:10pt;margin-top:.3in;}
    .intro {margin-bottom:.35in;}
    .chapter {margin-top:24pt;border-top:1pt solid #d8e3db;padding-top:16pt;}
    h1,h2,h3,h4 {break-inside:avoid;break-after:avoid;}
    aside.safety {border-left:3pt solid #9a4c18;background:#fff7ed;padding:10pt;margin:12pt 0;break-inside:avoid;}
    aside.safety h2 {font-size:14pt;}
    .topic {margin-top:10pt;}
    .bfit-nav-row {display:block;margin:8pt 0;}
    .bfit-nav-row a {display:block;margin:4pt 0;}
    ${key==='run-strong'?`
      h4 {font: bold 11.5pt/1.3 Arial,sans-serif;color:#184a35;margin:10pt 0 3pt;}
      .section-head {break-inside:avoid;break-after:avoid;}
      .section-head .number {font: bold 10pt Arial,sans-serif;color:#506357;}
      .lead,.caption,.eyebrow,.placement {color:#506357;}
      .lead {font-size:11pt;} .eyebrow {font: bold 9pt Arial,sans-serif;display:block;}
      .note,.run-progress-note,.review,.workout,.example,.zone-card {border-left:2pt solid #91d9d4;padding:8pt 10pt;margin:10pt 0;}
      .workout,.review {border:1pt solid #d8e3db;border-left:3pt solid #184a35;}
      .table-scroll {overflow:visible;margin:9pt 0;}
      table {border-collapse:collapse;width:100%;table-layout:fixed;font:10pt/1.35 Arial,sans-serif;margin:0 0 10pt;}
      th,td {border:0.6pt solid #bccdc4;padding:5pt;vertical-align:top;text-align:left;overflow-wrap:anywhere;}
      th {background:#e9f1ed;color:#184a35;} thead {display:table-header-group;} tr {break-inside:avoid;}
      .zone-scale,.zone-timeline {display:flex;gap:2pt;margin:8pt 0;break-inside:avoid;}
      .zone-scale > *, .zone-timeline > * {flex:1;min-width:0;padding:5pt 2pt;font: bold 9pt/1.25 Arial,sans-serif;text-align:center;border:1pt solid #879b90;color:#20352a;}
      .zone-1 {background:#cee2ec;} .zone-2 {background:#cce5ce;} .zone-3 {background:#eee3b6;} .zone-4 {background:#f2d6bd;} .zone-5 {background:#efd0ce;}
      .zone-card {background:white;} .zone-number,.zone-tag {font-weight:bold;}
      .term-title {display:block;} .term-desc {display:block;font-size:10pt;color:#506357;}
      .term-links a,.bfit-nav-chip,.review-actions a {display:inline-block;margin:3pt;}
      .decisions > div,.concept-grid > div,.session-flow > div {margin:6pt 0;}
      .review-line {overflow-wrap:anywhere;} .monogram {font:bold 14pt Arial,sans-serif;color:#184a35;}
      .plus {font-weight:normal;}
      .routes a {display:block;padding:6pt 0;border-bottom:0.6pt solid #d8e3db;break-inside:avoid;}
      .bfit-running-start a > span,.bfit-running-start a > strong,.bfit-running-start a > small {display:block;}
      .bfit-running-start a > span {font:bold 9pt Arial,sans-serif;color:#506357;}
      .bfit-running-start a > small {font-size:10pt;color:#506357;margin-top:3pt;}
      .zone-scale a span {display:block;} .zone-domains > div {padding:5pt 7pt;border-left:2pt solid #91d9d4;margin:4pt 0;break-inside:avoid;}
      .zone-domains > div > span,.session-flow > div > span,.decisions > div > span {display:block;}
      .session-flow > div,.decisions > div {border:0.6pt solid #d8e3db;padding:5pt 7pt;break-inside:avoid;}
      .example {break-inside:avoid;} .eyebrow {break-after:avoid;break-inside:avoid;}
      .plus[aria-hidden="true"] {display:none;}
      .sources li {break-inside:avoid;} .sources li > span,.sources li > a {display:block;}
      .sources li > span {font-weight:bold;}
      .reading-note,#start .topic.small-details {break-inside:avoid;}
      footer {font-size:10pt;}
    `:''}
  `);
  book.head.append(style);
  return {html:'<!doctype html>'+book.documentElement.outerHTML,chapters:inventory.map(({sourceText,...c})=>({...c,characters:sourceText.length,pdfText:sourceText})),sourceLinks,allLinks:links.length,tableCount,tableCells:[...body.querySelectorAll('th,td')].map(el=>text(el)),textBlocks:[...body.querySelectorAll('.chapter p,.chapter li,.chapter h2,.chapter h3,.chapter h4')].map(el=>text(el)).filter(Boolean),safetyCount:key==='mobility'?body.querySelectorAll('aside.safety').length:body.querySelectorAll('#manual-safety').length,sourceCharacters:inventory.reduce((n,c)=>n+c.sourceText.length,0)};
 },{raw,base,edition,profile,key});
 assert.equal(result.chapters.length,profile.ids.length);assert.ok(result.safetyCount>0);assert.ok(result.sourceLinks>=profile.minimumLinks);
 await fs.writeFile(path.join(out,key+'-book.html'),result.html);
 await page.setContent(result.html,{waitUntil:'load'});
 const geometry=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth+1,broken:[...document.querySelectorAll('a[href^="#"]')].filter(a=>!document.getElementById(a.getAttribute('href').slice(1))).length}));
 assert.equal(geometry.overflow,false);assert.equal(geometry.broken,0);
 await page.pdf({path:path.join(out,key+'-book.pdf'),preferCSSPageSize:true,printBackground:true,tagged:true,outline:true,displayHeaderFooter:true,headerTemplate:'<span></span>',footerTemplate:'<div style="font:9px Arial;color:#506357;width:100%;text-align:center">BFit Training &nbsp; • &nbsp; <span class="pageNumber"></span> / <span class="totalPages"></span></div>'});
 const {html,...metadata}=result;
 await fs.writeFile(path.join(out,'manifest.json'),JSON.stringify({key,source,sourceSha256:digest,edition,geometry,...metadata},null,2));
 console.log('BFIT_EDUCATION_BOOK_SOURCE_PASS',JSON.stringify({key,chapters:metadata.chapters.length,sourceLinks:metadata.sourceLinks,safetyCount:metadata.safetyCount,sourceCharacters:metadata.sourceCharacters,digest}));
 await context.close();
}finally{await browser.close();}
