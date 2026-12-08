// Exact public source allowlist for local app reading. No native training controller in these copies.
import assert from "node:assert/strict";
import {validateReadingEntries} from "./reading-resource-contract.mjs";
import {execFileSync} from "node:child_process";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {dirname} from "node:path";
// title, source path, exact blob, route purpose, stable offline ID, dependency profile
export const readingEntries=Object.freeze([
 Object.freeze(["Mobility","guides/mobility/example-week.html","737968b67db47b0b067d5c2bdce1975881dbcabd","education-safety","mobility","book"]),
 Object.freeze(["Run Strong","guides/run-strong/example-week.html","f38aa47f51ddf32844773d66c78c44b270e6d711","education-safety","run-strong","book"]),
 Object.freeze(["Understanding Macros","guides/understanding-macros/index.html","57250aa9d34bf91f1e1f52c95f22cfcb14ba0424","reference-only","macros","macros"]),
 Object.freeze(["Exercise Library","exercise-library/index.html","927a62754d1ded8090f4efcbef04fbd89934017a","reference-only","library","library"]),
 Object.freeze(["Foundation","guides/foundation/example-week.html","eed8dce2cc64843df729cff643782884edee59c5","education-safety","foundation","book"]),
 Object.freeze(["Athleticism","guides/athleticism/example-week.html","166ee45bb720de617cbd1089678fbe8b263c308f","education-safety","athleticism","book"]),
 Object.freeze(["Conditioning","guides/conditioning/example-week.html","c68e0ce0c35ba9acc7f5ad224b1e291bfc086300","education-safety","conditioning","book"]),
 Object.freeze(["Gamer Fit","guides/gamer-fit/walkthrough.html","849fb280af714a35b6b932ed3f7f5002558eff17","education-safety","gamer-fit","book"]),
 Object.freeze(["Keep Moving","guides/50-plus/example-week.html","e5ed672531f45b0f263d78c1dafc92c52fe4ab8c","education-safety","keep-moving","book"])
]);
const dependencyPins={"shared/free-guide-book.js":"2e8ec9f7b607671b91f429a445f8d1520d522dc5","shared/guide-navigation.js":"87ac0a58c091b62f49e558962757194b93d5001e","exercise-library/app.js":"a7af4df4bfab002f338bedb16273ed7e59329b05","exercise-library/catalog-feed.js":"74db0d5875c39fbff4336c5fd1300f6e9c82b984","exercise-library/feed-config.js":"09f0357ffa2589bffe97dbbe72c8b601c860f905","exercise-library/glossary.js":"fab523c5a1e1731074a056c7d812571ce38d74cd","guides/guide-pages.js":"714b59d79fe188123eed4ad3a5b939fdddca4bb6"};
export function buildReading(main,out){
 validateReadingEntries(readingEntries);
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
