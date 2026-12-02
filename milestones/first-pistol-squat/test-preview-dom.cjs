/* Simulated DOM smoke of actual guide script, not browser layout evidence. */
async function test(E,S,J,R,source){
const results=[],A=(x,m)=>{if(!x)throw Error(m)};
class Node{
 constructor(tag){this.tag=tag;this.children=[];this.attrs={};this.events={};this._text="";this.value="";this.checked=false;this.className="";this.classList={add:k=>this.className+=" "+k};}
 get textContent(){return this._text+this.children.map(x=>x.textContent).join("");}set textContent(v){this._text=String(v);this.children=[];}
 append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n);}}
 replaceChildren(...nodes){this._text="";this.children=[];this.append(...nodes);}
 setAttribute(k,v){this.attrs[k]=v;}addEventListener(k,fn){this.events[k]=fn;}focus(){}remove(){if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this);}
}
class FixedDate extends Date{constructor(...args){super(...(args.length?args:["2026-12-07T12:00:00Z"]));}static now(){return 1796644800000;}}
const flat=n=>[n,...n.children.flatMap(flat)];
function fixture(){
 const ids=Object.fromEntries(["screen","message","journey-workout","journey-learn","back-top"].map(k=>[k,new Node("div")]));
 const store=new Map(),events={};let hash="#learn";
 const storage={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,v)};
 const document={getElementById:k=>ids[k],createElement:t=>new Node(t)};
 const location={get hash(){return hash;},set hash(x){hash=x.startsWith("#")?x:"#"+x;events.hashchange?.();}};
 const window={BFitPistolEngine:E,BFitPistolState:S,BFitPistolJournal:J,BFitPistolReferences:R,localStorage:storage,addEventListener:(k,f)=>events[k]=f,scrollTo:()=>{}};
 new Function("window","document","navigator","location","Date",source)(window,document,{locks:{request:async(k,o,fn)=>fn()}},location,FixedDate);
 const root=ids.screen,nav=x=>{location.hash=x;},find=(tag,text,parent=root)=>flat(parent).find(n=>n.tag===tag&&n.textContent===text);
 const get=(text,parent=root)=>{const l=flat(parent).find(n=>n.tag==="label"&&n.children[0]?.textContent===text);if(!l)throw Error("missing field "+text);return l.children[1];};
 const fieldset=(text,parent=root)=>{const g=flat(parent).find(n=>n.tag==="fieldset"&&n.children[0]?.textContent===text);if(!g)throw Error("missing group "+text);return g;};
 const tick=(text,parent=root)=>{const l=flat(parent).find(n=>n.tag==="label"&&n.children[1]?.textContent===text&&n.children[0]?.tag==="input");if(!l)throw Error("missing checkbox "+text);l.children[0].checked=true;};
 const click=async(text,parent=root)=>{const b=find("button",text,parent);if(!b)throw Error("missing button "+text);await b.events.click();};
 const state=()=>{const raw=store.get(J.KEY);if(!raw)return null;const q=J.decode(raw,"2026-12-07");A(q.ok,q.error);return q.state;};
 function chooseStatus(parent=root){for(const side of ["Left","Right"]){for(const g of flat(parent).filter(n=>n.tag==="fieldset"&&n.children[0]?.textContent===side+" side")){get("How does this side feel?",g).value="normal";get("Recovery",g).value="normal";get("Can you enter and leave the movement safely?",g).value="yes";tick("I can safely use a sturdy fixed hand support.",g);}}}
 async function setup({pain=false,options=null}={}){
 nav("assessment");get("Existing demanding leg training").value="none";tick("Monday",fieldset("Days you can train"));tick("Thursday",fieldset("Days you can train"));tick("A sturdy fixed rail or counter",fieldset("Equipment you have"));
 for(const side of ["Left","Right"]){const g=fieldset(side+" leg");get("Pain or uncertainty?",g).value=pain&&side==="Left"?"pain":"no";tick("I can control a shallow single-leg squat holding a fixed support.",g);tick("I can control a comfortable squat on both feet.",g);tick("I know how to enter and exit the movement safely.",g);tick("This supported shallow practice feels easy.",g);tick("I prefer skill practice without extra supporting strength.",g);}
 if(options)options({get,fieldset,tick});await click("Preview my routine");A(!state(),"preview wrote personal data");await click(pain?"Save paused routine":"Use This Routine");A(state(),"explicit routine not saved: "+ids.message.textContent);
 }
 return {ids,root,nav,find,get,fieldset,tick,click,state,chooseStatus,setup,store,flat};
}
async function check(name,fn){try{await fn();results.push({name,pass:true});}catch(e){results.push({name,pass:false,error:String(e)});}}
await check("learning, sample, help and references are readable without training writes",async()=>{let f=fixture();for(const id of ["learn","skills","sample","help","reference","milestone","backup","workout","progress","return-check"]){f.nav(id);A(f.root.children[0]?.tag==="h2","missing heading "+id);A(!f.state(),"read path wrote state "+id);}f.nav("reference");A(f.flat(f.root).filter(x=>x.tag==="a"&&x.attrs.href?.startsWith("https://www.youtube.com/results?") ).length===17,"search link count");});
await check("explicit routine confirmation saves actual journal, read-only routes preserve it",async()=>{let f=fixture();await f.setup();let raw=f.store.get(J.KEY);for(const id of ["learn","sample","reference","help","milestone","progress","backup","assessment"]){f.nav(id);A(f.store.get(J.KEY)===raw,"navigation wrote record "+id);}A(f.state().plan.sessions.length===2,"plan");});
await check("intake pain gives referral before routine, confirmed pause remains locked",async()=>{let f=fixture();await f.setup({pain:true});A(f.state().legProgress.left.referralRequired&&!f.state().plan.sessions.some(q=>q.sets.some(r=>r.side==="left")),"referral");A(f.root.textContent.includes("healthcare"),"referral guidance");});
await check("scheduled workout opens actual rows without attendance, then safety stops it",async()=>{let f=fixture();await f.setup();f.chooseStatus();await f.click("Start today's workout");let st=f.state();A(st.activeSession&&st.history.length===0,"opening");const row=st.activeSession.sets[0],g=f.flat(f.root).find(n=>n.tag==="div"&&n.children[0]?.tag==="h3"&&n.children[0].textContent.includes(" · "+row.side));A(g,"set card");f.get("Actual reps attempted",g).value="3";f.get("Actual controlled reps",g).value="3";f.get("How did the movement feel?",g).value="controlled";f.get("Hand help",g).value="two-hands";f.get("Repeatable depth marker or comfortable range",g).value="shallow marker";f.get("Free leg",g).value="near-straight";f.tick("No pain or uncertainty during this set.",g);await f.click("Record set",g);A(f.state().activeSession.records.length===1,"actual row not saved");f.get("Affected side").value="left";f.get("Symptoms").value="pain";await f.click("Stop and record safety concern");st=f.state();A(st.activeSession.interrupted&&st.activeSession.records.length===1&&st.legProgress.left.referralRequired,"safety");f.chooseStatus();await f.click("Save Workout");A(f.state().history[0].complete===false&&!f.state().history[0].qualified,"partial");});
await check("one reported symptom takes priority over unanswered unrelated fields",async()=>{let f=fixture();await f.setup();let g=f.fieldset("Left side");f.get("How does this side feel?",g).value="pain";await f.click("Start today's workout");const s=f.state();A(s.legProgress.left.referralRequired&&!s.activeSession&&!s.history.length,"symptom must persist without other fields");});

await check("intake exposes verified wedge and balance options on separate legs",async()=>{let f=fixture();await f.setup({options:({fieldset,tick})=>{let e=fieldset("Equipment you have");tick("Secure nonslip wedge",e);tick("Light weight you can safely hold",e);let l=fieldset("Left leg"),r=fieldset("Right leg");tick("My working heel tends to lift as I lower.",l);tick("I already know a secure wedge helps me control a comfortable depth with hand support.",l);tick("Balance limits my movement.",r);tick("I can already control the chosen depth and safely recover without hand help.",r);tick("I already know a small weight held forward helps my balance at that depth.",r);}});let s=f.state();A(s.plan.routes.left==="heel-elevated"&&s.plan.routes.right==="counterbalance","distinct verified options");});
await check("intake re-assessment records symptom before requiring other setup fields",async()=>{let f=fixture();await f.setup();f.nav("assessment");f.get("Pain or uncertainty?",f.fieldset("Left leg")).value="pain";await f.click("Preview my routine");A(f.state().legProgress.left.referralRequired,"intake symptom precedence");});

await check("specific movement help preserves personal training records",async()=>{let f=fixture();await f.setup();const raw=f.store.get(J.KEY);f.nav("help");A(f.root.textContent.includes("My heel lifts")&&f.root.textContent.includes("does not tell us the cause"),"heel guidance");A(f.store.get(J.KEY)===raw,"read-only help");f.nav("progress");A(f.root.textContent.includes("Left leg")&&f.root.textContent.includes("Right leg"),"separate progress");});
return {named:results,passed:results.filter(x=>x.pass).length,scope:"Minimal simulated DOM only; not Chromium, layout, assistive technology, native downloads or real browser lock validation."};
}
if(typeof module!=="undefined")module.exports={test};
if(typeof require!=="undefined"&&require.main===module){const fs=require("node:fs"),vm=require("node:vm"),R={};vm.runInNewContext(fs.readFileSync(__dirname+"/reference-preview.js","utf8"),R);test(require("./engine.js"),require("./adaptive-state.js"),require("./journal.js"),R.BFitPistolReferences,fs.readFileSync(__dirname+"/guide-preview.js","utf8")).then(r=>{console.log(JSON.stringify(r,null,2));if(r.named.some(x=>!x.pass))process.exitCode=1;});}
