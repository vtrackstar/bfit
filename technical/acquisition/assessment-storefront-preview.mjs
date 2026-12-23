import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
export const baseline='242ee0d8de84bd2cfa60515042d41ae8d060cf74';
const blob=s=>createHash('sha1').update(`blob ${Buffer.byteLength(s)}\0`).update(s).digest('hex');
const once=(s,a,b)=>{if(s.split(a).length!==2)throw Error('source marker drift: '+a.slice(0,80));return s.replace(a,()=>b)};
export function buildAssessmentStorefront(source){
 if(typeof source!=='string'||blob(source)!==baseline)throw Error('verified archived source required');
 let s=source;
 s=once(s,'<head>','<head><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data:; connect-src \'none\'; form-action \'none\'; base-uri \'none\'; object-src \'none\'">');
 s=once(s,'Archived source only — payment links removed. Do not deploy this copy. Use the independently verified private release artifact for production.','Internal commercial preview — all external links and payments disabled. Not available for booking or publication.');
 s=once(s,'<a data-route="coaching" href="#coaching">Individual Coaching</a>','<a data-route="assessments" href="#assessments">Assessments</a><a data-route="coaching" href="#coaching">Individual Coaching</a>');
 s=once(s,'Choose a training plan, get feedback on a movement, or work with me one-on-one.','Choose a training plan, get feedback on a movement, discuss your next steps with a coach, or work with me one-on-one.');
 s=once(s,'<a class="card service-card" href="#coaching"','<a class="card service-card" href="#assessments" style="--accent:#a7e3aa"><p class="eyebrow">One-time professional support</p><h3>Professional Training Assessment</h3><p class="description">Get help deciding what to do next, with written recommendations from a qualified coach.</p><p class="price">Price pending <small class="muted">booking not open</small></p><span class="card-action">Explore assessments</span></a><a class="card service-card" href="#coaching"');
 s=once(s,'.service-grid{grid-template-columns:repeat(3,minmax(0,1fr))}', '.service-grid{grid-template-columns:repeat(2,minmax(0,1fr))}');
 const assessment='<div class="store-view" data-view="assessments" hidden="" id="assessments"><div class="store-local-nav journey-back"><a class="action" href="#home">← Storefront Home</a></div><header><p class="eyebrow">One-time professional support · internal preview</p><h1>Professional Training Assessment</h1><p class="intro">Not sure what to do next? Discuss your training with a qualified coach and leave with practical next steps.</p><p class="preview">Price to be confirmed. Booking is not open. No subscription required.</p></header><section class="panel"><h2>What you receive</h2><ul><li>Preparation and review of your goals, routine and relevant records.</li><li>A 50-minute virtual appointment.</li><li>A written summary with findings, limitations and two to four actionable recommendations.</li></ul><p>Not a medical evaluation, full training program or ongoing coaching. No further purchase required.</p><details><summary>Example of written recommendations</summary><p>Fictional example: with two 20-minute training windows each week, prioritize manageable sessions, record completion and review the routine after two weeks. The coach explains the reasoning and limitations.</p></details><details><summary>How booking works</summary><p>After eligibility and scope review, confirm the named coach, available time, price and terms before payment. Private intake and scheduling must be qualified before bookings open.</p></details><details><summary>Personal Plus benefit</summary><p>Planned: eligible members receive 10% off one-time training programs and assessments once both the benefit and relevant service are released. Video reviews and ongoing coaching are excluded. Not active.</p></details><button class="action" disabled>Request an assessment — not open</button></section></div>';
 s=once(s,'<div class="store-view" data-view="coaching"',assessment+'<div class="store-view" data-view="coaching"');
 s=once(s,"titles={home:'Home',programs:'Programs',coaching:","titles={home:'Home',programs:'Programs',assessments:'Assessments',coaching:");
 // Exact offer keys and standard prices remain unchanged. Preview savings only, never a checkout action.
 let count=0;
 s=s.replace(/(<section class="detail(?: [^"]*)?" id="[^"]+">[\s\S]*?<p class="eyebrow">(?:4|8|12)-week plan · \$(59\.99|99\.99|129\.99|179\.99) one-time<\/p>)/g,(all,p,amount)=>{count++;const cents=Math.round(Number(amount)*100);const discounted=cents-Math.round(cents/10);return p+`<p class="muted" data-plus-preview="program">Planned Plus member price: $${(discounted/100).toFixed(2)} (10% off). Not active.</p>`});
 if(count!==28)throw Error('program count mismatch '+count);
 s=s.replace(/(<a\b[^>]*?\bhref=")(https?:[^"\s]*|mailto:[^"]*)("[^>]*>)/gi,(_,a,b,c)=>a+'#bfit-archived-checkout'+c);
 if(/<a\b[^>]*href="(?:https?:|mailto:)/i.test(s)||/buy\.stripe\.com/i.test(s)||/<script\b[^>]*\bsrc=/i.test(s))throw Error('external checkout or script remains');
 if((s.match(/data-interest-offer="/g)||[]).length!==36)throw Error('existing offer count changed');
 return s;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const [input,output]=process.argv.slice(2);if(!input||!output)throw Error('input and output required');writeFileSync(output,buildAssessmentStorefront(readFileSync(input,'utf8')),{flag:'wx'});}
