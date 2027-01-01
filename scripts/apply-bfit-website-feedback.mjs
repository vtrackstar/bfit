// One-time migration for the January 1 owner-approved feedback.
// Only approved website copy and discovery controls are touched here.
import fs from 'node:fs';
import assert from 'node:assert/strict';
function patch(file,pairs){let s=fs.readFileSync(file,'utf8');for(const [a,b] of pairs){assert.equal(s.split(a).length,2,'Expected one anchor in '+file+': '+a.slice(0,80));s=s.replace(a,()=>b)}fs.writeFileSync(file,s)}
patch('index.html',[
 ['<p>If the free guides are helping you make progress on your own, keep using them. If you’d like me to spend time on your individual goals, <a href="https://bfit-storefront.pages.dev/">explore personalized services</a> to find the kind of help that fits.</p>','<p>If the free guides are helping you make progress on your own, keep using them.</p><p>If you want something specifically tailored to your goals, experience, schedule and available equipment, I can help you build a training plan around your individual needs.</p><p>Get individualized programming, technique feedback, performance assessments or ongoing coaching to support your goals.</p><div class="bfit-discovery-actions"><a class="bfit-service-primary" href="services/">Explore Personalized Services →</a><a href="https://bfit-storefront.pages.dev/">View training services and pricing →</a></div><h3>Prefer to train independently?</h3><div class="bfit-discovery-actions"><a href="learn/#why-free">Why are the guides free?</a><a href="learn/#guides">Choose a Free Guide →</a><a href="learn/#your-first">Explore Your First… →</a></div>']
]);
patch('learn/index.html',[
 ['<p>Choose what you’d like to learn:</p>','<p>Choose what you’d like to learn:</p><div class="bfit-discovery-actions"><a href="#guides">Choose a Free Guide →</a><a href="#your-first">Explore Your First… →</a></div>']
]);
patch('start/index.html',[
 ['<p>Answer two questions to find a starting point, or browse the topics below.</p></header>','<p>Choose the path that fits you. Answer two quick questions, go straight to an athletic goal or browse the free guides.</p></header><div class="bfit-discovery-actions" aria-label="Direct starting points"><a href="#athlete-goals">I’m an athlete →</a><a href="../learn/#guides">Choose a Free Guide →</a><a href="../services/">Get personalized help →</a></div><details class="bfit-athlete-shortcut" id="athlete-goals"><summary>Choose your athletic goal</summary><p>Already training? Go directly to a guide that fits what you want to improve. Follow the guide’s readiness and safety instructions.</p><div class="bfit-athlete-goals"><a href="../guides/athleticism/example-week.html#book-chapter-2">Get faster</a><a href="../guides/athleticism/example-week.html#book-chapter-3">Jump higher / power</a><a href="../guides/athleticism/example-week.html#book-chapter-4">Field or court movement</a><a href="../guides/foundation/example-week.html">Build strength</a><a href="../guides/conditioning/example-week.html">Improve sports conditioning</a><a href="../guides/run-strong/example-week.html">Improve running performance</a><a href="../guides/mobility/example-week.html">Improve mobility</a></div></details>'],
 ['function openBrowseFromHash(){','// Direct goal links open the native disclosure without changing questionnaire state.\\nfunction openBrowseFromHash(){'].map(x=>x.replaceAll('\\n','\n')),
 ['if(browse&&["learn","train","goals","exercise"].includes(id))browse.open=true;','if(browse&&["learn","train","goals","exercise"].includes(id))browse.open=true;\n if(id==="athlete-goals")document.getElementById("athlete-goals").open=true;']
]);
// Old browser assertions expected all menu links to be visible before expansion.
// Retain those checks, but exercise the actual mobile menu first.
patch('scripts/hub-release.mjs',[
 ['async function openDetails(page,id){','// Open the responsive global menu only when its mobile control is visible.\nasync function revealHubMenu(page){const toggle=page.locator(".bfit-ecosystem-toggle");if(await toggle.isVisible()&&await toggle.getAttribute("aria-expanded")==="false")await toggle.click();}\nasync function openDetails(page,id){'],
 ['const metrics=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,nav:[...document.querySelectorAll(\'.site-nav-links a\')].map(a=>a.getBoundingClientRect().toJSON())}));','await revealHubMenu(page);\n        const metrics=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,nav:[...document.querySelectorAll(\'.site-nav-links a\')].map(a=>a.getBoundingClientRect().toJSON())}));']
].slice(0,1));
let test=fs.readFileSync('scripts/hub-release.mjs','utf8');
test=test.replaceAll('const metrics=await page.evaluate(()=>({overflow:','await revealHubMenu(page);\n        const metrics=await page.evaluate(()=>({overflow:');
test=test.replaceAll('await page.locator(\'nav a[href="../"]\').click();','await revealHubMenu(page);await page.locator(\'nav a[href="../"]\').click();');
fs.writeFileSync('scripts/hub-release.mjs',test);
