// Canonical coaching mirror; do not hand-edit generated build files.
export function packageCommercialPages(pages,coaching,demo){
 const nav='<nav aria-label="Page navigation"><strong>Train with BFit</strong><div class="nav-links"><a class="hub-return" href="https://vtrackstar.github.io/bfit/">BFit Hub</a><a href="index.html">Home</a><a href="programs.html">Programs</a><a href="coaching.html">Individual coaching</a><a href="how-it-works.html">How it works &amp; questions</a></div></nav>';
 function once(s,from,to){if(s.split(from).length!==2)throw Error("Unexpected storefront marker: "+from.slice(0,80));return s.replace(from,()=>to)}
 const out={};
 for(const [name,html] of Object.entries(pages)){
  const old=html.match(/<nav aria-label="Page navigation">[\s\S]*?<\/nav>/)?.[0];if(!old)throw Error("Missing storefront navigation");
  let h=once(html,old,nav);
  if(name==="index.html"){
   h=once(h,'<h2>Find the right kind of help</h2>','<h2>Individual coaching</h2><a class="card" style="--accent:#a7e3aa" href="coaching.html"><p class="eyebrow">Ongoing personalized support</p><h3>Individual Coaching</h3><p class="description">Work with me through ongoing one-on-one training and nutrition coaching, with regular feedback and adjustments as your training progresses.</p><p class="price">From $199 <small class="muted">per month</small></p><span class="card-action">Explore individual coaching</span></a></section><section class="section-space"><h2>Find the right kind of help</h2>');
   h=once(h,"Personalized programs are written around your own goals and training week.","Personalized programs are written around your own goals and training week. Individual coaching adds ongoing feedback and adjustments.");
  }
  out[name]=h;
 }
 if(!coaching.includes('content="noindex,follow"')||!coaching.includes('src="training-demo.js"')||!coaching.includes('https://docs.google.com/forms/d/e/1FAIpQLSee5GS6iR-x2fJWDPmnKjL1-Aip5hxS4qSaDjH13gv9VcvV0g/viewform'))throw Error("Review coaching source changes before mirroring.");
 let c=once(coaching,coaching.match(/<nav>[\s\S]*?<\/nav>/)?.[0]??"",nav);
 c=c.replace(/href="\.\.\//g,'href="https://vtrackstar.github.io/bfit/');
 c=c.replace("</style>",'.nav-links{display:flex;flex-wrap:wrap;justify-content:center;gap:10px}.nav-links a{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:8px 14px;border:1px solid #75938b;border-radius:10px;background:#182630;color:#a7e3aa;text-decoration:none;font-weight:650}nav[aria-label="Page navigation"]{flex-wrap:wrap;gap:12px} @media(max-width:680px){nav[aria-label="Page navigation"]{align-items:center;justify-content:center}.nav-links{width:100%}}\n</style>');
 if(/(?:href|src)="\.\.\//.test(c)||/buy\.stripe\.com|checkout\.stripe\.com|sk_live_|sk_test_/.test(c))throw Error("Unsafe coaching mirror");
 out["coaching.html"]=c;
 out["training-demo.js"]=demo;
 return out;
}
export function verifyCommercialPages(pages,closed){
 const expected=["index.html","programs.html","how-it-works.html","coaching.html","training-demo.js"];
 if(Object.keys(pages).sort().join("|")!==expected.sort().join("|"))throw Error("Wrong storefront package");
 for(const name of expected.filter(x=>x.endsWith(".html"))){
  const h=pages[name];if(!h.includes('href="coaching.html"')||!h.includes('href="programs.html"'))throw Error("Missing commercial navigation "+name);
  for(const [,href] of h.matchAll(/(?:href|src)="([^"]+)"/g)){
   if(/^(?:https:\/\/|mailto:|#)/.test(href))continue;
   if(!(href.split("#")[0] in pages))throw Error("Missing storefront file "+href);
  }
  if(name!=="coaching.html"&&closed&&/forms\.gle\/|docs\.google\.com\/forms\//.test(h))throw Error("Closed program intake");
 }
 if(!pages["coaching.html"].includes('src="training-demo.js"')||!pages["coaching.html"].includes('content="noindex,follow"'))throw Error("Coaching parity guard");
 if(!pages["index.html"].includes('From $199'))throw Error("Missing coaching offer");
 return true;
}
