// Internal previews only. Never write production pages or generate purchase links.
import {createHash} from 'node:crypto';
const hash=s=>createHash('sha256').update(s,'utf8').digest('hex');
function once(s,from,to){if(typeof s!=='string'||s.split(from).length!==2)throw Error('expected unique source marker: '+from);return s.replace(from,()=>to);}
const notice='<p class="assessment-preview-notice" role="note"><strong>Internal draft — not available to book or purchase.</strong> Existing links in this preview are disabled.</p>';
const detail='<section class="section" id="assessments" aria-labelledby="assessment-title"><h2 id="assessment-title">Professional Training Assessment</h2><p>A one-time 50-minute virtual appointment with a qualified coach, preparation and written recommendations.</p><ul><li>Review your goals, current training and constraints.</li><li>Discuss what is working and what might need changing.</li><li>Receive practical next steps and how to evaluate them.</li></ul><p>Not a medical evaluation, full training program or ongoing coaching package. No subscription required.</p><p><strong>Price to be confirmed. Booking is not open.</strong></p><details><summary>Example of written recommendations</summary><p>Fictional example: someone with two 20-minute training windows per week can choose a manageable routine, track completion and review progress after two weeks. No further purchase required.</p></details><details><summary>How will bookings work?</summary><p>Confirm the named coach, eligibility, scope, price and available appointment before payment. Privacy, cancellation and delivery terms must be approved before bookings open.</p></details><details><summary>Will Plus members receive a discount?</summary><p>Eligible Plus members are planned to receive 10% off one-time training programs and assessments when the relevant services and benefit are released. Not currently active in this preview.</p></details></section>';
function closedCopy(s){
  // Conservative offline preview: reject executable/embedded content, forms, redirects and active remote resources.
  if(/<\s*(script|iframe|object|embed|form|base|link|img|video|audio|source|picture|svg|input|textarea|select)\b/i.test(s.replace(/<link\s+rel="canonical"[^>]*>/gi,''))||/\son[a-z]+\s*=|http-equiv\s*=|\b(?:src|srcset|action|formaction)\s*=|url\s*\(|@import/i.test(s))throw Error('source requires manual safe preview handling');
  s=s.replace(/<link\s+rel="canonical"[^>]*>/gi,'');
  // Preserve local same-page navigation; replace external/relative anchors with noninteractive spans.
  s=s.replace(/<a\b([^>]*?)>([\s\S]*?)<\/a>/gi,(all,attrs,body)=>{const match=attrs.match(/\bhref\s*=\s*"([^"]*)"/i);if(!match)throw Error('unsupported anchor format');return /^#[A-Za-z0-9_-]+$/.test(match[1])?all:'<span class="preview-disabled-link">'+body+'</span>';});
  if(/<a\b[^>]*\bhref\s*=\s*(?!")/i.test(s)||/<a\b[^>]*href="(?!#[A-Za-z0-9_-]+")/i.test(s))throw Error('unexpected remaining navigation');
  s=once(s,'<head>','<head>\n<meta name="robots" content="noindex,nofollow">');
  return s;
}
export function hubAssessmentPreview(source){
  if(/id="assessments"/.test(source))throw Error('assessment already present');
  let s=once(source,'<h1>Personalized Training Support</h1>','<h1>Personalized Training Support</h1>\n'+notice);
  s=once(s,'<article class="choice">\n<h3>I want ongoing help and adjustments.</h3>','<article class="choice">\n<h3>I want help figuring out what to do next.</h3>\n<p>Discuss your training with a qualified coach and leave with practical next steps.</p>\n<a class="bubble" href="#assessments">Explore the assessment ↓</a>\n</article>\n<article class="choice">\n<h3>I want ongoing help and adjustments.</h3>');
  s=once(s,'<article class="service" id="individual-coaching">','<article class="service" id="assessment-card"><p class="eyebrow">One-time professional direction</p><h2>Professional Training Assessment</h2><p>50-minute virtual appointment, preparation and written recommendations.</p><p class="meta">Not available to book · price to be confirmed</p><a class="bubble" href="#assessments">See what is included</a></article>\n<article class="service" id="individual-coaching">');
  s=once(s,'<section class="section" aria-labelledby="program-detail-title">',detail+'\n<section class="section" aria-labelledby="program-detail-title">');
  s=once(s,'.chooser-grid,.service-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))','.chooser-grid,.service-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))');
  return closedCopy(s);
}
export function storefrontAssessmentPreview(source,{expectedSha256,marker}={}){
  if(typeof source!=='string'||!/^[a-f0-9]{64}$/.test(expectedSha256??'')||hash(source)!==expectedSha256)throw Error('verified exact storefront source required');
  if(typeof marker!=='string'||!/^<!-- BFIT ASSESSMENT PREVIEW INSERT -->$/.test(marker))throw Error('approved insertion marker required');
  if(/id="assessments"/i.test(source))throw Error('assessment already present');
  let s=once(source,marker,notice+detail);
  return closedCopy(s);
}
