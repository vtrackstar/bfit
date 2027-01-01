// Run: node tests/understanding-macros-regression.cjs
// Executes the exact checked-in guide JS with a minimal document simulator.
// This is a logic regression suite, NOT a browser or screen-reader test.
const fs=require('node:fs'),assert=require('node:assert/strict');
const html=fs.readFileSync('guides/understanding-macros/index.html','utf8');
const learn=fs.readFileSync('learn/index.html','utf8');
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
assert.equal(new Set(ids).size,ids.length,'unique static IDs');
for(const [,id] of html.matchAll(/href="#([^"]+)"/g))assert.ok(ids.includes(id),'anchor '+id);
assert.equal((learn.match(/href="\.\.\/guides\/understanding-macros\//g)||[]).length,1);
// Emulate focus for reset and replay; numerical checks stay exact.
const nodes=new Map();let focused=null;
function element(){return {id:'',textContent:'',disabled:false,value:'0',children:[],events:{},focus(){focused=this.id},append(...args){for(const a of args){this.children.push(a);if(a.id)nodes.set(a.id,a)}},setAttribute(k,v){this[k]=v},addEventListener(k,v){this.events[k]=v},click(){if(!this.disabled)(this.onclick||this.events.click)?.({target:this})},change(v){this.value=v;this.onchange?.({target:this})}}}
for(const id of ids){const e=element();e.id=id;nodes.set(id,e)}
const document={getElementById(id){return nodes.get(id)||null},createElement:element};
new Function('document',html.match(/<script>([\s\S]*?)<\/script>/)[1])(document);
const click=id=>nodes.get(id).click(),content=id=>nodes.get(id).textContent;
let passed=0;
function check(label,expected,actual){if(typeof expected==='boolean')assert.equal(actual,expected,label);else assert.ok(actual.includes(expected),label+': '+actual);passed++;console.log('PASS '+label+' | '+actual)}
check('initial plate empty','0 calories',content('plate-total'));
check('minus disabled at zero',true,nodes.get('minus-2').disabled);
click('plus-2');check('quarter side','32.5 calories',content('plate-total'));check('quarter side amount','0.25 side',content('amount-2'));
click('plus-2');check('half side','65 calories',content('plate-total'));click('plus-2');click('plus-2');check('full side','130 calories',content('plate-total'));
click('undo');check('undo','97.5 calories',content('plate-total'));click('reset');check('reset','0 calories',content('plate-total'));assert.equal(focused,'undo','reset returns focus to undo');
for(let i=0;i<4;i++){click('plus-'+i);click('plus-'+i)}
check('complete plate','440 calories · Fat 12.35 g · Carbs 43.5 g · Protein 39 g',content('plate-total'));
click('plus-1');click('plus-1');check('double rice','570 calories',content('plate-total'));
for(let i=0;i<25;i++)click('plus-0');check('upper bound disabled',true,nodes.get('plus-0').disabled);
for(let i=0;i<5;i++)click('next');check('end of day','2036 calories, 127.2 g protein',content('day-step'));check('last next disabled',true,nodes.get('next').disabled);click('replay');check('replay','534 calories',content('day-step'));assert.equal(focused,'next','replay returns focus to next');
nodes.get('yogurt').change('1');check('move yogurt','2,036 calories, 127.2 g protein',content('yogurt-result'));
nodes.get('yogurt').change('2');check('add yogurt','2,116 calories, 141.2 g protein',content('yogurt-result'));
nodes.get('swap').change('lentils');check('food swap','both protein and carbohydrates',content('swap-result'));
nodes.get('portion-demo').change('0.5');check('half yogurt','85 g of yogurt: 40 calories, 3 g carbs and 7 g protein',content('portion-result'));
console.log(passed+' interactive logic checks passed; static ID, anchor and hub-card assertions passed.');
