// One self-contained HTML, four independent hash-routed views. Generated from canonical pages.
export function singleFileStorefront(pages){
 const names={"index.html":"home","programs.html":"programs","coaching.html":"coaching","how-it-works.html":"how-it-works"};
 const styles=h=>[...h.matchAll(/<style(?:\s[^>]*)?>([\s\S]*?)<\/style>/g)].map(m=>m[1]).join("\n");
 const siteStyles=styles(pages["index.html"]),coachStyles=styles(pages["coaching.html"]);
 const nav='<nav class="store-nav" aria-label="Storefront navigation"><strong>Train with BFit</strong><div class="nav-links"><a class="hub-return" href="https://vtrackstar.github.io/bfit/">BFit Hub</a><a data-route="home" href="#home">Home</a><a data-route="programs" href="#programs">Programs</a><a data-route="coaching" href="#coaching">Individual Coaching</a><a data-route="how-it-works" href="#how-it-works">How it works &amp; questions</a></div></nav>';
 function body(file){
  let h=pages[file].match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1];if(!h)throw Error("Missing main "+file);
  h=h.replace(/<nav aria-label="Page navigation">[\s\S]*?<\/nav>/,"");
  h=h.replace(/<footer>[\s\S]*?<\/footer>/,"").replace(/<p><a class="bfit-common-top bfit-nav-chip"[^>]*>[\s\S]*?<\/a><\/p>/,"");
  h=h.replace('id="main-content"',`id="${names[file]}-heading"`);
  h=h.replace(/href="(index\.html|programs\.html|how-it-works\.html|coaching\.html)(?:#([^"]+))?"/g,(_m,p,anchor)=>`href="#${p==="index.html"&&anchor==="programs"?"home-programs":anchor||names[p]}"`);
  h=h.replace(/href="https:\/\/vtrackstar\.github\.io\/bfit\/coaching\/"/g,'href="#coaching"');
  if(file==="index.html"){
   h=h.replace('id="programs"','id="home-programs"').replace('href="#programs">Explore programs','href="#home-programs">Explore programs').replace("Train with BFit · Personalized programs","Train with BFit");
  }
  if(file==="programs.html"){
   for(const [id,legacy] of [["weekend_warrior","Free Weekend Warrior routine"],["glutes","Free Build Your Glutes routine"]]){
    const re=new RegExp('(<section class="detail" id="'+id+'">)([\\s\\S]*?)(<\\/section>)');
    h=h.replace(re,(_m,start,inside,end)=>start+inside.replace(/<h3>Want to train on your own\?<\/h3><p>Start with the free resource if it already fits your needs\.<\/p>/,'<h3>Want to learn more before choosing?</h3><p>Explore the free training guides for exercise education and starting routines.</p>').replace(new RegExp('<a class="action" href="https://vtrackstar\\.github\\.io/bfit/guides/[^"]+">'+legacy+'<\\/a>'),'<a class="action" href="https://vtrackstar.github.io/bfit/#guides">Explore free training guides</a>')+end);
   }
   h=h.replace('class="detail" id="mobility"','class="detail mobility" id="mobility"').replace('class="detail" id="conditioning"','class="detail conditioning" id="conditioning"').replace('class="detail" id="weekend_warrior"','class="detail weekend_warrior" id="weekend_warrior"').replace('class="detail" id="glutes"','class="detail glutes" id="glutes"');
  }
  return `<div class="store-view" data-view="${names[file]}" id="${names[file]}"${file==="index.html"?"":" hidden"}>${h}</div>`;
 }
 const coachScripts=[...pages["coaching.html"].matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]).filter(x=>x.includes("wireDemo()"));
 if(coachScripts.length!==1||!pages["training-demo.js"].includes("training-scenario"))throw Error("Missing interactive coaching demo");
 const router=`(()=>{const views=[...document.querySelectorAll('.store-view')],coachCSS=document.getElementById('coach-css'),titles={home:'Home',programs:'Programs',coaching:'Individual Coaching','how-it-works':'How it works & questions'};let shown=null;function show(focus){let hash;try{hash=decodeURIComponent(location.hash.slice(1))}catch{hash=''}const target=document.getElementById(hash);const page=target?.closest('.store-view')?.dataset.view||'home';const changed=page!==shown;coachCSS.media=page==='coaching'?'all':'not all';if(page==='coaching'){document.documentElement.dataset.bfitResource='coaching';document.documentElement.dataset.bfitSurface='dark'}else{delete document.documentElement.dataset.bfitResource;delete document.documentElement.dataset.bfitSurface}for(const view of views)view.hidden=view.dataset.view!==page;for(const link of document.querySelectorAll('[data-route]')){if(link.dataset.route===page)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current')}document.title=titles[page]+' | Train with BFit';shown=page;const anchor=target&&target!==document.getElementById(page)&&target.closest('.store-view')?target:null;if(anchor){for(let d=anchor.closest('details');d;d=d.parentElement.closest('details'))d.open=true;requestAnimationFrame(()=>{anchor.scrollIntoView({block:'start'});if(focus){if(!anchor.hasAttribute('tabindex'))anchor.tabIndex=-1;anchor.focus({preventScroll:true})}})}else if(changed||focus){window.scrollTo(0,0);if(focus){const heading=document.querySelector('[data-view="'+page+'"] h1');if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true})}}}}window.addEventListener('hashchange',()=>show(true));document.addEventListener('click',e=>{const a=e.target.closest('a[href^="#"]');if(!a)return;const href=a.getAttribute('href');if(a.classList.contains('skip')){e.preventDefault();const heading=document.querySelector('.store-view:not([hidden]) h1');if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});heading.scrollIntoView({block:'start'})}return}if(href==='#top'||href==='#bfit-page-top'){e.preventDefault();window.scrollTo(0,0);return}if(href===location.hash){e.preventDefault();show(true)}});show(false)})();`;
 const extra=`[hidden]{display:none!important}.store-nav{justify-content:center!important;align-items:center!important;gap:16px!important;flex-wrap:wrap!important}.store-nav .nav-links{display:flex;justify-content:center;flex-wrap:wrap;gap:10px}.store-nav a[aria-current="page"]{background:#a7e3aa!important;color:#14251a!important;border-color:#a7e3aa!important}.store-view{min-width:0}.store-view [id]{scroll-margin-top:20px}.store-view h1:focus{outline:none}.store-footer nav{display:flex;justify-content:center;flex-wrap:wrap;gap:10px}.store-view .detail .eyebrow{color:var(--accent,#a7e3aa)}@media(max-width:680px){.store-nav .nav-links{width:100%}}`;
 const html='<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="description" content="Personalized training programs and individual coaching with BFit."><title>Train with BFit</title><style>'+siteStyles+'</style><style id="coach-css" media="not all">'+coachStyles+'</style><style>'+extra+'</style></head><body><a class="skip" href="#top">Skip to main content</a><main id="top" tabindex="-1">'+nav+'<noscript><p>Enable JavaScript to use the page navigation and coaching demonstrations.</p></noscript>'+Object.keys(names).map(body).join("\n")+'<footer class="store-footer"><nav aria-label="Return navigation"><a href="#home">Storefront home</a><a href="https://vtrackstar.github.io/bfit/">BFit Hub</a><a href="#top">Back to top</a></nav></footer></main><script>'+router+'</script><script>'+coachScripts[0]+'</script><script>'+pages["training-demo.js"]+'</script></body></html>';
 return html;
}
export function checkSingleFile(html){
 const markup=html.replace(/<script[^>]*>[\s\S]*?<\/script>/g,"").replace(/<style[^>]*>[\s\S]*?<\/style>/g,"");
 const ids=[...markup.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);if(new Set(ids).size!==ids.length)throw Error("Duplicate id: "+ids.filter((x,i)=>ids.indexOf(x)!==i));
 for(const [,link] of markup.matchAll(/href="([^"]+)"/g)){if(link.startsWith("#")&&!ids.includes(link.slice(1)))throw Error("Missing anchor "+link);if(!/^(?:#|https:\/\/|mailto:)/.test(link))throw Error("External local dependency "+link);}
 if(/<script[^>]+\bsrc=|<link[^>]+rel="stylesheet"/i.test(html))throw Error("External file dependency");
 if((markup.match(/data-view="/g)||[]).length!==4)throw Error("Wrong view count");
 if(!html.includes("wireDemo()")||!html.includes("training-scenario")||!html.includes("hashchange"))throw Error("Missing demos or router");
 if(/buy\.stripe\.com|checkout\.stripe\.com|sk_live_|sk_test_/.test(html))throw Error("Unsafe checkout");
 return true;
}
