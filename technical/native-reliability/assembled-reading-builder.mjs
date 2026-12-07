// Exact public source allowlist for local app reading. No native training controller in these copies.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {dirname} from "node:path";
export const readingEntries=[
 ["Mobility","guides/mobility/example-week.html","fe9df364fd5d75ac4126ea395bdc601fc58b6853"],
 ["Run Strong","guides/run-strong/example-week.html","9c77dff18298744972add35d21c91f84723904fb"],
 ["Understanding Macros","guides/understanding-macros/index.html","33e1fa03b2bf56abf48e6b94df06fc5145d08b82"],
 ["Exercise Library","exercise-library/index.html","927a62754d1ded8090f4efcbef04fbd89934017a"],
 ["Foundation","guides/foundation/example-week.html","0dbbffd081e9845c390457cbacad3fae28d1d34c"],
 ["Athleticism","guides/athleticism/example-week.html","20946b585569bcaff3bee57b594401ec7672176e"],
 ["Conditioning","guides/conditioning/example-week.html","9f6ef2e957e52a1cf44f7c5076c8bcb748c937f1"],
 ["Gamer Fit","guides/gamer-fit/walkthrough.html","30a5f885d679f3fe7fa50e580e0bde1d5fd0061c"],
 ["Keep Moving","guides/50-plus/example-week.html","5fe03d5e57d83741cfc02778d61551979660b425"]
];
const dependencyPins={"shared/free-guide-book.js":"2e8ec9f7b607671b91f429a445f8d1520d522dc5","shared/guide-navigation.js":"87ac0a58c091b62f49e558962757194b93d5001e","exercise-library/app.js":"a7af4df4bfab002f338bedb16273ed7e59329b05","exercise-library/catalog-feed.js":"74db0d5875c39fbff4336c5fd1300f6e9c82b984","exercise-library/feed-config.js":"09f0357ffa2589bffe97dbbe72c8b601c860f905","exercise-library/glossary.js":"fab523c5a1e1731074a056c7d812571ce38d74cd","guides/guide-pages.js":"714b59d79fe188123eed4ad3a5b939fdddca4bb6"};
export function buildReading(main,out){
 const verify=(path,sha)=>assert.equal(execFileSync("git",["hash-object",path],{cwd:main,encoding:"utf8"}).trim(),sha,path);
 const put=(path,content)=>{mkdirSync(dirname(out+"/"+path),{recursive:true});writeFileSync(out+"/"+path,content);};
 for(const [path,sha] of Object.entries(dependencyPins)){verify(path,sha);put(path,readFileSync(main+"/"+path,"utf8"));}
 // Native catalog search remains functional; no live feed, cache writes or session filter persistence.
 let library=readFileSync(main+"/exercise-library/app.js","utf8");
 const start=library.indexOf("try{const saved=JSON.parse(sessionStorage"),end=library.indexOf("function update(event)",start);
 assert(start>=0&&end>start);library=library.slice(0,start)+"function saveFilters(){}\n"+library.slice(end);
 const tail=library.indexOf("const status=document.getElementById('feed-status')");
 assert(tail>0);library=library.slice(0,tail)+"document.getElementById('feed-status').textContent='Pinned reading catalog. Live updates require the website.';document.getElementById('retry').disabled=true;})();\n";
 assert(!/localStorage|sessionStorage|fetchCatalog\(/.test(library));new Function(library);put("exercise-library/app.js",library);
 for(const [title,path,sha] of readingEntries){
  verify(path,sha);let html=readFileSync(main+"/"+path,"utf8");
  // Remove the website's independent manual safety writer. Retain all written safety guidance.
  html=html.replace(/<script\b[^>]*src="[^"]*\/(?:safety-ledger|manual-safety|free-guide-education)\.js"[^>]*><\/script>/g,"");
  assert(!/src="[^"]*\/(?:safety-ledger|manual-safety|free-guide-education)\.js"/.test(html));
  const back=path.startsWith("exercise-library/")?"../app/index.html":"../../app/index.html";
  html=html.replace(/<body[^>]*>/,m=>m+'<aside aria-label="App reading mode" style="padding:12px;border-bottom:1px solid currentColor"><a href="'+back+'#learn">Back to BFit app</a> · Reading reference only. Examples are not active workouts. Review training and safety in the app.</aside>');
  // Never offer an offline reference as authorization to perform the example.
  const depth=path.startsWith("exercise-library/")?"../":"../../";
  html=html.replace("</body>",'<script src="'+depth+'app/reading-boundary.js" defer></script></body>');
  put(path,html);
 }
 put("app/reading-manifest.json",JSON.stringify(readingEntries.map(([title,path,sha])=>({title,path,sourceBlob:sha})),null,2));
}
