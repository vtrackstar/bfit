// Diagnostic visual audit. Inspect rendered leaf text rather than only the color
// inherited by a link/button, and recognize legacy navigation/card surfaces.
// Candidate findings require review; do not treat a clean scan as WCAG certification.
export async function inspectVisualState(page,file,state,width){
 return page.evaluate(({file,state,width})=>{
  const styles=new Map(),style=el=>{if(!styles.has(el))styles.set(el,getComputedStyle(el));return styles.get(el);};
  const visible=el=>{const s=style(el),r=el.getBoundingClientRect();return r.width>0&&r.height>0&&s.visibility==='visible'&&s.display!=='none'&&Number(s.opacity)>0;};
  const parse=s=>{const m=s.match(/^rgba?\(([^)]+)\)$/);if(!m)return null;const nums=m[1].split(/[,/\s]+/).filter(Boolean).map(Number);if(nums.length<3||nums.some(x=>!Number.isFinite(x)))return null;return [nums[0],nums[1],nums[2],nums[3]??1];};
  const blend=(top,under)=>{const a=top[3]+under[3]*(1-top[3]);return a?[0,1,2].map(i=>(top[i]*top[3]+under[i]*under[3]*(1-top[3]))/a).concat(a):[0,0,0,0];};
  const surface=el=>{
   const layers=[];
   for(let node=el;node;node=node.parentElement){
    const s=style(node);
    if(s.backgroundImage!=='none'||Number(s.opacity)!==1||s.mixBlendMode!=='normal'||s.filter!=='none')return null;
    const c=parse(s.backgroundColor);if(!c)return null;
    layers.push(c);if(c[3]===1)break;
   }
   let result=[255,255,255,1];for(const c of layers.reverse())result=blend(c,result);return result;
  };
  const lum=c=>c.slice(0,3).map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;}).reduce((a,x,i)=>a+x*[.2126,.7152,.0722][i],0);
  const ratio=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
  const selector='a.bfit-nav-chip,a.bfit-nav-card,a.bfit-common-top,a.bfit-common-hub,.bfit-nav-row > a,.bfit-nav-grid > a,.gg-entry-quick > a,.gg-workout-actions > a,.bfit-start-options > a,a[class*="card"],button[class*="card"],a[class*="chip"],button[class*="chip"],a.primary,button.primary';
  const short=t=>String(t||'').trim().replace(/\s+/g,' ').slice(0,110);
  const identify=el=>({tag:el.tagName.toLowerCase(),id:el.id||undefined,classes:typeof el.className==='string'?short(el.className):undefined,text:short(el.textContent)});
  const candidates=[],seen=new Set();let textChecked=0,complexText=0,cardChecked=0;
  function add(kind,el,extra={}){
   const item={kind,...identify(el),...extra};const key=JSON.stringify(item);if(!seen.has(key)){seen.add(key);candidates.push(item);}
  }
  const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  const measured=new Set();
  while(walker.nextNode()){
   const node=walker.currentNode,el=node.parentElement;
   if(!el||!node.nodeValue.trim()||el.closest('script,style,noscript,template,svg,canvas,[disabled],[aria-disabled="true"]')||!visible(el)||measured.has(el))continue;
   const range=document.createRange();range.selectNodeContents(node);if(!range.getClientRects().length)continue;
   measured.add(el);
   const s=style(el),fg=parse(s.color),bg=surface(el);
   if(!fg||!bg){complexText++;continue;}
   textChecked++;const r=ratio(blend(fg,bg),bg);
   const large=parseFloat(s.fontSize)>=24||(parseFloat(s.fontSize)>=18.66&&parseInt(s.fontWeight)>=700);
   if(r<(large?3:4.5))add('low-text-contrast',el,{text:short(node.nodeValue),ratio:Number(r.toFixed(2)),foreground:s.color,required:large?3:4.5,card:el.closest(selector)?identify(el.closest(selector)):undefined});
  }
  for(const el of document.querySelectorAll(selector)){
   if(!visible(el)||el.matches('[disabled],[aria-disabled="true"]'))continue;
   cardChecked++;const s=style(el),r=el.getBoundingClientRect(),bg=parse(s.backgroundColor);
   let scrollContainer=false;for(let a=el.parentElement;a;a=a.parentElement){const as=style(a);if(/auto|scroll/.test(as.overflowX)&&a.scrollWidth>a.clientWidth+2){scrollContainer=true;break;}}
   if(!scrollContainer&&(r.left< -2||r.right>innerWidth+2))add('card-horizontal-overflow',el,{left:Math.round(r.left),right:Math.round(r.right)});
   if(r.height<43)add('small-navigation-target',el,{height:Number(r.height.toFixed(1))});
   if(s.textDecorationLine.includes('underline'))add('underlined-card',el);
   if((!bg||bg[3]===0)&&s.backgroundImage==='none'&&s.boxShadow==='none'&&['Top','Right','Bottom','Left'].every(side=>parseFloat(s['border'+side+'Width'])===0))add('card-without-surface',el);
   if(parseFloat(s.borderTopLeftRadius)<8)add('square-navigation-card',el,{radius:parseFloat(s.borderTopLeftRadius)});
   if(el.scrollWidth>el.clientWidth+3&&s.overflowX==='hidden')add('potential-clipped-card-content',el,{scroll:el.scrollWidth,client:el.clientWidth});
  }
  const pageOverflow=document.documentElement.scrollWidth-innerWidth;
  return {file,state,width,textChecked,complexText,cardChecked,pageOverflow,candidates};
 },{file,state,width});
}
