// Run with: node scripts/audit-site.mjs
// Dependency-free static checks. These do not replace a real browser test.
import fs from 'node:fs';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';

const base = 'https://vtrackstar.github.io/bfit/';
const paths = ['index.html', ...['guides','milestones','coaching','resources','exercise-library','start','services','app-guide','learn'].flatMap(dir =>
  fs.readdirSync(dir,{recursive:true}).filter(file=>file.endsWith('.html')).map(file=>dir+'/'+file)
)];
const pages = new Map(paths.map(path => [path, fs.readFileSync(path, 'utf8')]));
// Accept the existing lossless PNG previews as well as the WebP captures.
function validScreenshot(bytes, target) {
  const ascii=(offset,count)=>String.fromCharCode(...bytes.subarray(offset,offset+count));
  const u32=(offset)=>((bytes[offset]*0x1000000)+(bytes[offset+1]<<16)+(bytes[offset+2]<<8)+bytes[offset+3])>>>0;
  if(target.endsWith('.webp')) {
    return bytes.length>=12 && ascii(0,4)==='RIFF' && ascii(8,4)==='WEBP' &&
      (((bytes[4]+(bytes[5]<<8)+(bytes[6]<<16)+bytes[7]*0x1000000)>>>0)+8===bytes.length);
  }
  if(!target.endsWith('.png')||bytes.length<57||![137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))return false;
  let cursor=8, first=true, seenData=false, dataBytes=0;
  while(cursor+12<=bytes.length){
    const n=u32(cursor), end=cursor+12+n, type=ascii(cursor+4,4);
    if(end>bytes.length||!/^[A-Za-z]{4}$/.test(type))return false;
    if(first){if(type!=='IHDR'||n!==13||!u32(cursor+8)||!u32(cursor+12))return false;first=false;}
    else if(type==='IHDR')return false;
    let crc=0xffffffff;
    for(let i=cursor+4;i<end-4;i++){crc^=bytes[i];for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
    if(((crc^0xffffffff)>>>0)!==u32(end-4))return false;
    if(type==='IDAT'){seenData=true;dataBytes+=n;}
    if(type==='IEND')return n===0&&seenData&&dataBytes>0&&end===bytes.length;
    cursor=end;
  }
  return false;
}
const errors = [];
let scriptsChecked = 0, jsonChecked = 0, linksChecked = 0, anchorsChecked = 0;
const add = (path, message) => errors.push(path + ': ' + message);
const canonicalFor = path => base + (path === 'index.html' ? '' : path.endsWith('/index.html') ? path.slice(0, -'index.html'.length) : path);
const staticMarkup = html => html.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,'').replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi,'').replace(/<!--[\s\S]*?-->/g,'');
const anchorIds = new Map([...pages].map(([path,html])=>[path,new Set([...staticMarkup(html).matchAll(/\bid\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/gi)].map(m=>m[1]||m[2]||m[3]))]));
// Library cards are rendered from the embedded catalog, not static markup.
const libraryPath = 'exercise-library/index.html';
const libraryCatalog = pages.get(libraryPath)?.match(/<script\b[^>]*\bid="catalog"[^>]*>([\s\S]*?)<\/script>/i);
if (libraryCatalog) {
  try {
    const catalog = JSON.parse(libraryCatalog[1]);
    const records = Array.isArray(catalog) ? catalog : Object.values(catalog).find(Array.isArray);
    if (!records) throw Error('catalog records missing');
    for (const record of records) if (/^BFIT-\d+$/.test(record.id)) anchorIds.get(libraryPath).add(record.id);
  } catch(e) { add(libraryPath,'unable to validate dynamic exercise destinations: '+e.message); }
}
const attr = (tag, key) => {
  const m = tag.match(new RegExp('\\b' + key + '\\s*=\\s*(["\\x27])([^"\\x27]*)\\1', 'i'));
  return m ? m[2] : null;
};
for (const [path, html] of pages) {
  const expected = canonicalFor(path);
  if (!/<!doctype\s+html\s*>/i.test(html.slice(0, 2000))) add(path, 'missing doctype');
  if (!/<meta\b[^>]*name=["']viewport["']/i.test(html)) add(path, 'missing viewport');
  if (!html.includes('<link rel="canonical" href="' + expected + '">')) add(path, 'missing or wrong canonical');
  if (!/<\/html>\s*$/i.test(html)) add(path, 'missing end tag');
  if (path !== 'index.html' && !html.includes(base)) add(path, 'missing hub link');
  const sharedFooter = path === 'index.html' || /^guides\/(foundation|athleticism|gamer-fit|run-strong|50-plus|weekend-warrior)\//.test(path);
  if (path !== 'guides/gamer-fit/index.html' && /href=["']https?:\/\/(?:www\.)?twitch\.tv\//i.test(html)) add(path,'Twitch is paused (Gamer Fit excluded from this release)');
  if (/https:\/\/forms\.gle\/f11PGA7PCUKaxrgq9/.test(html)) add(path, 'old form linked directly; use coaching page');
  if (path === 'coaching/index.html') {
    if (!/accepting individual coaching inquiries/i.test(html)) add(path, 'coaching inquiry notice missing');
    if (!html.includes('href="https://docs.google.com/forms/d/e/1FAIpQLSee5GS6iR-x2fJWDPmnKjL1-Aip5hxS4qSaDjH13gv9VcvV0g/viewform"')) add(path, 'current inquiry link missing');
  } else if (sharedFooter) for (const required of [
    'https://www.instagram.com/_trainwithbfit/',
    'https://www.tiktok.com/@_trainwithbfit',
    'https://discord.gg/9yfqjvZPg',
    path === 'index.html' ? 'href="services/"' : 'https://vtrackstar.github.io/bfit/coaching/'
  ]) {
    if (!html.includes(required)) add(path, 'missing shared social, community or coaching destination: '+required);
  }
  if(path==='services/index.html'){for(const required of ['href="../coaching/"','href="../learn/"','https://bfit-storefront.pages.dev/#programs','https://bfit-storefront.pages.dev/#video-reviews','https://bfit-storefront.pages.dev/#coaching'])if(!html.includes(required))add(path,'missing personalized services destination: '+required);}
if(path==='learn/index.html'){for(const required of ['Why are the guides free?','id="guides-content"','id="your-first-content"','id="exercise-library"','href="../services/"'])if(!html.includes(required))add(path,'missing Learn page content or Personalized Services link: '+required);}
  if (path !== 'coaching/index.html' && /coaching inquiries are paused|(?:coaching )?applications reopen|coaching inquiries reopen|(?:coaching )?intake is paused/i.test(html))
    add(path, 'duplicated or stale coaching availability; direct readers to the coaching page');
  const editorialCopy = html.replace(/&(?:rsquo|apos|#39|#8217);/gi, '’');
  if (/submitting (?:an|the|your) inquiry (?:does not|doesn[’']t) commit|filling (?:out|in) (?:this|the) (?:form|questionnaire) (?:does not|doesn[’']t) commit|no obligation to (?:buy|purchase|enroll)/i.test(editorialCopy))
    add(path, 'unnecessary coaching inquiry disclaimer; describe the next step instead');
  if (/Discord access is shared privately with coaching clients/i.test(html))
    add(path, 'outdated private-only Discord wording');
  if (/Individual Coaching and Individual Coaching/i.test(html))
    add(path, 'outdated duplicated coaching name');
  if ((path === 'coaching/index.html' || (sharedFooter && path !== 'index.html')) && (!/\bPremium\b/i.test(html) || !/\bElite\b/i.test(html)))
    add(path, 'missing current Premium/Elite plan names');

  if (/https:\/\/(?:foundation-training-skill-tree|bfit-run-strong|bfit-gamer-fit)\.stormy-lamp-8931\.chatgpt\.site/gi.test(html)) add(path, 'outdated guide host');
  if (/bfit-exercise-movement-library\.[\w-]+\.chatgpt\.site/.test(html)) add(path, 'old exercise-library host (use the /bfit/exercise-library/ path)');
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
  scripts.forEach((m,i) => {
    const type = attr(m[1],'type') || 'text/javascript';
    if (type === 'application/json') {
      try { JSON.parse(m[2]); jsonChecked++; }
      catch(e) { add(path, 'invalid JSON script ' + i + ': ' + e.message); }
    } else if (['text/javascript','module','application/javascript'].includes(type)) {
      try {
        if(type==='module'){
          const check=spawnSync(process.execPath,['--input-type=module','--check'],{input:m[2],encoding:'utf8'});
          if(check.error||check.status!==0)throw Error(check.error?.message||check.stderr);
        }else new vm.Script(m[2], {filename: path + '#script-' + i});
        scriptsChecked++;
      }
      catch(e) { add(path, 'invalid JavaScript script ' + i + ': ' + e.message); }
    }
  });
  const staticHtml = html.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,'').replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi,'').replace(/<!--[\s\S]*?-->/g,'');
  const ids = new Set();
  for (const m of staticHtml.matchAll(/\bid\s*=\s*["']([^"']+)["']/gi)) {
    if (ids.has(m[1])) add(path, 'duplicate static ID: ' + m[1]);
    ids.add(m[1]);
  }
  for (const m of staticHtml.matchAll(/<a\b[^>]*>/gi)) {
    const tag = m[0], href = attr(tag, 'href');
    if (!href) { add(path, 'anchor without href: ' + tag.slice(0,90)); continue; }
    if (/^javascript:/i.test(href)) { add(path, 'javascript URL'); continue; }
    if (/target\s*=\s*["']_blank["']/i.test(tag) && !/rel\s*=\s*["'][^"']*noopener/i.test(tag)) add(path, 'new-tab link missing noopener');
    if (href === '#' || href.startsWith('mailto:') || href.startsWith('tel:') || href.includes('$'+'{')) continue;
    let dest;
    try { dest = new URL(href,expected); } catch { add(path, 'invalid URL: ' + href); continue; }
    linksChecked++;
    if (href.startsWith('#')) {
      anchorsChecked++;
      if (!ids.has(decodeURIComponent(href.slice(1)))) add(path,'missing static anchor: '+href);
    }
    if (dest.origin !== 'https://vtrackstar.github.io' || !dest.pathname.startsWith('/bfit/')) continue;
    const sub = decodeURIComponent(dest.pathname.slice('/bfit/'.length));
    const target = sub === '' ? 'index.html' : sub.endsWith('/') ? sub + 'index.html' : sub;
    if (dest.hash && target !== path && anchorIds.has(target)) {
      anchorsChecked++;
      try {
        if (!anchorIds.get(target).has(decodeURIComponent(dest.hash.slice(1)))) add(path,'missing cross-page anchor: '+href);
      } catch { add(path,'invalid encoded fragment: '+href); }
    }
    if (!pages.has(target)) {
      // Download links must point to an existing, nonempty repository asset.
      const isDownload = /\sdownload(?:\s|=|>)/i.test(tag) && /\.xlsx$/i.test(target);
      // The guide opens locally hosted screenshots at full resolution.
      const isScreen = path === 'app-guide/index.html' && /^app-guide\/media\/[a-z0-9-]+\.(?:webp|png)$/.test(target);
      if ((!isDownload && !isScreen) || !fs.existsSync(target) || !fs.statSync(target).isFile() || fs.statSync(target).size === 0)
        add(path, 'site link targets missing file: '+href);
      else if (isScreen) {
        const bytes = fs.readFileSync(target);
        if (!validScreenshot(bytes,target)) add(path, 'invalid screenshot: '+href);
      }
    }
  }
}
// Keep discovery documents synchronized with published homepage cards.
const hub = pages.get('index.html');
// Homepage discovery: free starting point remains internal; both explicit paid-service actions use the canonical storefront.
const hubMarkup=staticMarkup(hub);
const discoveryAnchors=[...hubMarkup.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/gi)].map(m=>m[0]);
const freeEntry=discoveryAnchors.filter(s=>s.includes('class="start-discovery"')&&s.includes('href="start/"')).map(s=>[s]);
const serviceEntry=discoveryAnchors.filter(s=>s.includes('class="start-discovery personalized-discovery"')&&s.includes('href="services/"')).map(s=>[s]);
// Homepage now offers the Hub service explanation and preserves a direct commercial route.
// Preserve both destinations within the coaching section regardless of CTA wording.
const coachingSection=hubMarkup.match(/<section\b[^>]*\bid="coaching"[^>]*>[\s\S]*?<\/section>/i)?.[0]||'';
const coachingStoreEntry=/<a\b[^>]*href="https:\/\/bfit-storefront\.pages\.dev\/"[^>]*>/.test(coachingSection)&&/<a\b[^>]*href="services\/"[^>]*>/.test(coachingSection);
if(freeEntry.length!==1||!freeEntry[0][0].includes('Get started'))add('index.html','missing free internal starting-point action');
if(serviceEntry.length!==1)add('index.html','homepage Personalized Services pathway must open the dedicated Services screen');
if(!coachingStoreEntry)add('index.html','existing homepage coaching section must retain its storefront link');

const catalog = fs.readFileSync('README.md','utf8');
const sitemap = fs.readFileSync('sitemap.xml','utf8');
// Search discovery contract: require accurate, distinct metadata for all sitemap URLs.
// This verifies repository source, not hosted indexing or ranking.
const seoUrls=[...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1].trim());
const seenUrls=new Set(),seenTitles=new Set(),seenDescriptions=new Set();
for(const url of seoUrls){
  if(seenUrls.has(url))add('sitemap.xml','duplicate URL: '+url);
  seenUrls.add(url);
  if(!url.startsWith(base)){add('sitemap.xml','unexpected URL: '+url);continue;}
  const path=url.slice(base.length)+(url.endsWith('/')?'index.html':'');
  const html=pages.get(path);
  if(!html){add('sitemap.xml','missing source page: '+url);continue;}
  const head=html.split(/<\/head>/i)[0];
  const titles=[...head.matchAll(/<title>([^<]+)<\/title>/gi)].map(m=>m[1].trim());
  const descriptions=[...head.matchAll(/<meta\b[^>]*>/gi)].filter(m=>attr(m[0],'name')?.toLowerCase()==='description').map(m=>attr(m[0],'content')?.trim());
  const robots=[...head.matchAll(/<meta\b[^>]*>/gi)].filter(m=>['robots','googlebot'].includes(attr(m[0],'name')?.toLowerCase())).map(m=>attr(m[0],'content')||'');
  if(titles.length!==1||!titles[0])add(path,'missing or ambiguous SEO title');
  else if(seenTitles.has(titles[0]))add(path,'duplicate sitemap title');
  else seenTitles.add(titles[0]);
  if(descriptions.length!==1||!descriptions[0])add(path,'missing or ambiguous meta description');
  else if(seenDescriptions.has(descriptions[0]))add(path,'duplicate sitemap description');
  else seenDescriptions.add(descriptions[0]);
  if(robots.some(v=>/\b(?:noindex|none)\b/i.test(v)))add(path,'non-indexable page in sitemap');
  if(canonicalFor(path)!==url)add(path,'sitemap and canonical path mismatch');
}
if(!seoUrls.length)add('sitemap.xml','empty sitemap');
for(const [path,html] of pages){
  for(const m of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
    try {JSON.parse(m[1]);}catch(e){add(path,'invalid structured metadata: '+e.message);}
  }
}
const publicLinks = fs.readFileSync('scripts/public-links.mjs','utf8');
const milestoneReadme = fs.readFileSync('milestones/README.md','utf8');
for (const match of hub.matchAll(/<a\b[^>]*class="card[^"]*"[^>]*href="((?:guides|milestones)\/[^"]+(?:\/|\.html))"/g)) {
  const route=match[1];
  for (const [name,source,needle] of [['README.md',catalog,']('+route+')'],['sitemap.xml',sitemap,'<loc>'+base+route+'</loc>'],['scripts/public-links.mjs',publicLinks,base+route]]) {
    if (!source.includes(needle)) add(name,'missing published hub route: '+route);
  }
  if(route.startsWith('milestones/')){
    const slug=route.split('/')[1];
    if(!milestoneReadme.split('\n').some(line=>line.includes('| Published |')&&line.includes(']('+slug+'/index.html)'))) add('milestones/README.md','missing published milestone: '+slug);
  }
}
console.log('Checked '+pages.size+' pages; '+scriptsChecked+' JS scripts; '+jsonChecked+' JSON scripts; '+linksChecked+' links; '+anchorsChecked+' static anchors.');
if (errors.length) {
  for (const err of errors) console.error('FAIL: '+err);
  process.exitCode = 1;
} else {
  console.log('PASS: syntax, static links, metadata and IDs');
  console.log('Real browser interactions, responsive behavior and external destinations still need manual testing.');
}
