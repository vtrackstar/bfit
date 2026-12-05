// Shared pure renderer. Canonical source is docs/paid-catalog-preview/index.html; deploy only build/.
export function splitStorefront(html){
 const keys=[...html.matchAll(/<section class="detail" id="([\w-]+)">/g)].map(m=>m[1]);
 const groupIds=[...html.matchAll(/<div class="program-group" id="group-([\w-]+)"/g)].map(m=>m[1]);
 const groupNames=["General Fitness","Physical Development","Athletic Development","Specialized Sports Performance"];
 function take(pattern,label){const match=html.match(pattern);if(!match)throw Error("Missing "+label);return match[0]}
 function section(id){return take(new RegExp('<section[^>]*\\bid="'+id+'"[^>]*>[\\s\\S]*?<\\/section>'),id)}
 const header=take(/<header id="main-content"[\s\S]*?<\/header>/,"header");
 const notice=(header.match(/<p class="preview">[\s\S]*?<\/p>/)||[""])[0];
 const prefix=html.slice(0,html.indexOf(header));
 const footer=html.slice(html.indexOf("<footer><nav"));
 if(!footer.startsWith("<footer><nav"))throw Error("Missing footer");
 const value=take(/<section class="section-space" aria-labelledby="why-title">[\s\S]*?<\/section>/,"free-versus-paid");
 const nav='<nav aria-label="Page navigation"><strong>BFit Training Programs</strong><div class="nav-links"><a class="hub-return" href="https://vtrackstar.github.io/bfit/">BFit Hub</a><a href="index.html">Home</a><a href="programs.html">Programs</a><a href="how-it-works.html">How it works &amp; questions</a></div></nav>';
 const routes={programs:"index.html#programs",how:"how-it-works.html#how",faq:"how-it-works.html#faq",terms:"how-it-works.html#terms",privacy:"how-it-works.html#privacy",...Object.fromEntries([...keys,...groupIds.map(k=>"group-"+k)].map(k=>[k,"programs.html#"+k]))};
 function page(file,title,description,body){
  const start=prefix.replace(/<title>[^<]*<\/title>/,`<title>${title} | BFit${notice?" — preview":""}</title><meta name="description" content="${description}">`).replace(/<nav aria-label="Page navigation">[\s\S]*?<\/nav>/,nav);
  const tail=footer.replace('href="https://vtrackstar.github.io/bfit/">Return to BFit</a>','href="index.html">Storefront home</a><a href="https://vtrackstar.github.io/bfit/">BFit Hub</a>');
  return (start+body+tail).replace(/href="#([^"]+)"/g,(m,id)=>id==="top"||id==="main-content"?m:routes[id]?`href="${routes[id].startsWith(file+"#")?routes[id].slice(file.length):routes[id]}"`:m);
 }
 function hero(title,description){return `<header id="main-content" tabindex="-1">${notice}<p class="eyebrow">Train with BFit · Personalized programs</p><h1>${title}</h1><p class="intro">${description}</p></header>`}
 const home=header+`<div class="compare journey-options" aria-label="Choose the type of help"><div class="panel"><h3>Learn for free</h3><p>Use the free guides and milestone resources to learn and train independently.</p><a href="https://vtrackstar.github.io/bfit/">Explore the free hub</a></div><div class="panel"><h3>Get a plan written for you</h3><p>One payment for a personalized training block that you follow yourself.</p><a href="#programs">Browse program categories</a></div><div class="panel"><h3>Get ongoing coaching</h3><p>Monthly individual coaching with ongoing feedback and adjustments. Start with an inquiry.</p><a href="https://vtrackstar.github.io/bfit/coaching/">Explore coaching</a></div></div>`+section("programs")+`<section class="section-space"><h2>Find the right kind of help</h2><p>The free guides help you learn and train independently. Personalized programs are written around your own goals and training week.</p><div class="actions"><a class="action" href="programs.html">Compare programs</a><a class="action" href="how-it-works.html">How it works &amp; questions</a></div></section>`;
 const programNav=`<nav aria-label="Jump to a program category"><div class="actions">${groupIds.map((k,i)=>`<a class="action" href="#group-${k}">${groupNames[i]}</a>`).join("")}</div></nav>`;
 const programs=hero("Explore the programs","Find out who each program is for, what you’ll receive and how it fits around the training you already do.")+programNav+groupIds.map(k=>take(new RegExp("<!--program-group:"+k+"-->[\\s\\S]*?<!--/program-group:"+k+"-->"),k)).join("")+value+`<div class="actions"><a class="action" href="index.html#programs">Back to program cards</a><a class="action" href="how-it-works.html">How it works &amp; questions</a></div>`;
 const policyStart=html.indexOf('<section id="terms">');
 const policies=policyStart<0?"":html.slice(policyStart,html.indexOf("<footer><nav"));
 const how=hero("How it works &amp; questions","From choosing a program to receiving your personalized plan.")+`<div class="actions"><a class="action" href="#how">Purchase process</a><a class="action" href="#faq">Common questions</a></div>`+section("how").replace("<h2>How it works</h2>","<h2>From request to delivery</h2>")+section("faq")+policies+`<div class="actions"><a class="action" href="index.html#programs">Choose a program</a><a class="action" href="programs.html">Compare programs</a></div>`;
 return {"index.html":page("index.html","Training Programs","Personalized BFit fitness and athletic training program previews.",home),"programs.html":page("programs.html","Programs","Compare personalized training programs by category.",programs),"how-it-works.html":page("how-it-works.html","How it works and questions","Learn about program requests, delivery, refunds and common questions.",how)};
}
export function checkStorefront(pages,closed=true){
 const assert=(v,msg)=>{if(!v)throw Error(msg)};
 const keys=[...pages["programs.html"].matchAll(/<section class="detail" id="([\w-]+)">/g)].map(m=>m[1]);
 const groups=[...pages["programs.html"].matchAll(/<div class="program-group" id="(group-[\w-]+)"/g)].map(m=>m[1]);
 const filenames=["index.html","programs.html","how-it-works.html"];
 assert(Object.keys(pages).sort().join("|")===filenames.sort().join("|"),"Expected exactly three storefront pages");
 for(const [file,html] of Object.entries(pages)){
  assert((html.match(/<h1>/g)||[]).length===1,"One h1 per page: "+file);
  assert(!/buy\.stripe\.com|checkout\.stripe\.com|sk_live_|sk_test_|<script|<form\b/i.test(html),"Unexpected payment or script in "+file);
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  assert(new Set(ids).size===ids.length,"Duplicate IDs "+file);
  for(const [,href] of html.matchAll(/href="([^"]+)"/g)){
   if(/^(https:\/\/|mailto:)/.test(href))continue;
   const [target,anchor]=href.split("#");
   const destination=pages[target||file];
   assert(destination!==undefined,"Missing route "+href+" from "+file);
   assert(!anchor||[...destination.matchAll(/\bid="([^"]+)"/g)].some(m=>m[1]===anchor),"Missing anchor "+href+" from "+file);
  }
  assert(closed?html.includes("Draft preview · Programs are not accepting orders yet.")&&!/forms\.gle\/|docs\.google\.com\/forms\//i.test(html):!html.includes("Draft preview · Programs are not accepting orders yet."),"Incorrect launch state "+file);
 }
 assert(groups.length===4&&groups.every(k=>pages["index.html"].includes(`href="programs.html#${k}"`)&&!pages["index.html"].includes(`id="${k}"`)),"Home cards must open program categories");
 assert(keys.length===28&&new Set(keys).size===28,"28 unique program previews required");
 assert((pages["programs.html"].match(/Proposed program — scope and fulfillment still under review\. Not accepting requests\./g)||[]).length===24,"24 candidate programs must remain closed");
 assert(keys.every(k=>pages["programs.html"].includes(`id="${k}"`)),"Missing program detail");
 assert(keys.every(k=>pages["programs.html"].includes(`data-program-choice="${k}" href="#${k}"`)),"Missing direct program choice");
 assert(groups.every(k=>pages["programs.html"].includes(`id="choices-${k.slice(6)}"`)),"Missing category directory");
 assert(pages["index.html"].includes("Learn for free")&&pages["index.html"].includes("Get a plan written for you")&&pages["index.html"].includes("Get ongoing coaching"),"Missing entry pathways");
 assert(pages["how-it-works.html"].includes('id="how"')&&pages["how-it-works.html"].includes('id="faq"'),"Help page incomplete");
 assert(!pages["index.html"].includes('id="faq"')&&!pages["programs.html"].includes('id="faq"'),"Duplicate FAQ");
 assert(closed?(pages["programs.html"].match(/Requests will open after the service and payment process is ready\./g)||[]).length===4:(pages["programs.html"].match(/Request this program/g)||[]).length===4&&pages["how-it-works.html"].includes('id="terms"')&&pages["how-it-works.html"].includes('id="privacy"'),"Incorrect program request markers");
 return true;
}
