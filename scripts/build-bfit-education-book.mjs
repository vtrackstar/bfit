import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

// Narrow, source-preserving pilot. Do not generalize to interactive guides
// until their content inventory, assets and separate training paths qualify.
const source = 'guides/mobility/index.html';
const base = 'https://vtrackstar.github.io/bfit/guides/mobility/';
const out = 'artifacts/bfit-education-book';
const raw = await fs.readFile(source, 'utf8');
const digest = crypto.createHash('sha256').update(raw).digest('hex');
const edition = 'Source edition ' + digest.slice(0,12);
await fs.mkdir(out,{recursive:true});
const browser = await chromium.launch({headless:true});
try {
 const context = await browser.newContext({offline:true,serviceWorkers:'block',viewport:{width:768,height:1100}});
 const page = await context.newPage();
 await page.route('**/*',route=>route.abort());
 const result = await page.evaluate(({raw,base,edition})=>{
  const doc = new DOMParser().parseFromString(raw,'text/html');
  const main = doc.querySelector('main');
  const chapters = [...main.querySelectorAll(':scope > section.chapter')];
  const expected = ['learn','methods','explore','ninety','overhead-squat','training','references'];
  if(JSON.stringify(chapters.map(c=>c.id))!==JSON.stringify(expected)) throw Error('Chapter inventory changed; review source before export');
  const norm = s=>s.replace(/\s+/g,' ').trim();
  const text = el=>norm(el.textContent);
  const inventory = chapters.map(c=>({id:c.id,title:c.querySelector(':scope > h2').textContent,sourceText:text(c),detailCount:c.querySelectorAll('details').length}));
  const book = document.implementation.createHTMLDocument('Mobility | BFit Training');
  book.documentElement.lang='en';
  const node=(tag,txt,cls)=>{const el=book.createElement(tag);if(txt)el.textContent=txt;if(cls)el.className=cls;return el;};
  const cover=node('header',null,'cover');cover.id='top';
  cover.append(node('p','BFIT TRAINING','brand'),node('h1','Mobility'),node('p',main.querySelector('.hero h1').textContent,'subtitle'),node('p','Educational guide • '+edition,'edition'),node('p','Coach Bryan | BFit Training','author'));
  book.body.append(cover);
  const contents=node('nav',null,'contents');contents.setAttribute('aria-label','Contents');contents.append(node('h2','Contents'));
  const list=node('ol');
  for(const c of inventory){const li=node('li');const a=node('a',c.title);a.href='#'+c.id;li.append(a);list.append(li);}
  contents.append(list);
  contents.append(node('p','This is a reading edition. To build and record a routine, use the interactive guide.','reading-note'));
  const interactive=node('a','Your First Mobility Routine');interactive.href=new URL('../build-your-mobility/',base).href;contents.append(interactive);
  book.body.append(contents);
  const body=node('main');body.id='main';
  const intro=node('section',null,'intro');intro.append(node('h2','Start here'));
  for(const p of main.querySelectorAll(':scope > .hero > p, :scope > p[data-guide-overview]'))intro.append(book.importNode(p,true));
  body.append(intro);
  for(const [i,sourceChapter] of chapters.entries()){
    const c=book.importNode(sourceChapter,true);
    // Preserve every substantive text node, even in previously closed details.
    for(const el of [...c.querySelectorAll('details')]){
      const wrapper=node('div',null,'topic');
      const summary=el.querySelector(':scope > summary');
      if(!summary)throw Error('Missing details summary');
      const heading=node('h3');while(summary.firstChild)heading.append(summary.firstChild);
      wrapper.append(heading);if(el.id)wrapper.id=el.id;
      summary.remove();while(el.firstChild)wrapper.append(el.firstChild);el.replaceWith(wrapper);
    }
    if(text(c)!==inventory[i].sourceText)throw Error('Content drift in '+c.id);
    // Fail closed on new rich assets rather than silently losing visual meaning.
    if(c.querySelector('img,svg,video,iframe,canvas,table,form,input,button,script'))throw Error('New asset/interactive element needs export review in '+c.id);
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
  if(body.querySelectorAll('.chapter a[href]').length!==sourceLinks)throw Error('Source chapter links lost');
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
    .cover {border-top:9pt solid #a9d4b3;min-height:7.2in;padding:0.45in .1in .2in;break-after:page;}
    .brand {font-weight:bold;letter-spacing:.12em;color:#184a35;margin:0 0 1.1in;}
    .subtitle {font-size:18pt;line-height:1.3;margin:.25in 0 .55in;}
    .edition {font-size:10pt;color:#506357;}
    .author {font-size:11pt;margin-top:1.1in;color:#184a35;}
    .contents {break-after:page;}
    .contents li {padding:.09in 0;border-bottom:1px solid #d8e3db;}
    .reading-note {font-size:10pt;margin-top:.3in;}
    .intro {margin-bottom:.35in;}
    .chapter {margin-top:24pt;border-top:1pt solid #d8e3db;padding-top:16pt;}
    h1,h2,h3 {break-inside:avoid;break-after:avoid;}
    aside.safety {border-left:3pt solid #9a4c18;background:#fff7ed;padding:10pt;margin:12pt 0;break-inside:avoid;}
    aside.safety h2 {font-size:14pt;}
    .topic {margin-top:10pt;}
    .bfit-nav-row {display:block;margin:8pt 0;}
    .bfit-nav-row a {display:block;margin:4pt 0;}
  `);
  book.head.append(style);
  return {html:'<!doctype html>'+book.documentElement.outerHTML,chapters:inventory.map(({sourceText,...c})=>({...c,characters:sourceText.length,pdfText:sourceText})),sourceLinks,allLinks:links.length,safetyCount:body.querySelectorAll('aside.safety').length,sourceCharacters:inventory.reduce((n,c)=>n+c.sourceText.length,0)};
 },{raw,base,edition});
 assert.equal(result.chapters.length,7);assert.ok(result.safetyCount>0);assert.ok(result.sourceLinks>=15);
 await fs.writeFile(path.join(out,'mobility-book.html'),result.html);
 await page.setContent(result.html,{waitUntil:'load'});
 const geometry=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth+1,broken:[...document.querySelectorAll('a[href^="#"]')].filter(a=>!document.getElementById(a.getAttribute('href').slice(1))).length}));
 assert.equal(geometry.overflow,false);assert.equal(geometry.broken,0);
 await page.pdf({path:path.join(out,'mobility-book.pdf'),preferCSSPageSize:true,printBackground:true,tagged:true,outline:true,displayHeaderFooter:true,headerTemplate:'<span></span>',footerTemplate:'<div style="font:9px Arial;color:#506357;width:100%;text-align:center">BFit Training &nbsp; • &nbsp; <span class="pageNumber"></span> / <span class="totalPages"></span></div>'});
 const {html,...metadata}=result;
 await fs.writeFile(path.join(out,'manifest.json'),JSON.stringify({source,sourceSha256:digest,edition,geometry,...metadata},null,2));
 console.log('BFIT_EDUCATION_BOOK_SOURCE_PASS',JSON.stringify({chapters:metadata.chapters.length,sourceLinks:metadata.sourceLinks,safetyCount:metadata.safetyCount,sourceCharacters:metadata.sourceCharacters,digest}));
 await context.close();
}finally{await browser.close();}
