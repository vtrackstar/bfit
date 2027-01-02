// Private exact-source presentation transforms. No controller or data changes.
import assert from "node:assert/strict";
// Exact source seams intentionally reject drift; review changed upstream markup before applying a transform.
const once=(s,from,to)=>{assert.equal(s.split(from).length,2,"Unexpected workflow markup seam: "+from.slice(0,100));return s.replace(from,()=>to);};
// Apply the presentation overlay once, preserving the existing controller and route contract.
const style=(s,css)=>{assert(!s.includes('id="bfit-personal-workflow-presentation"'),"Presentation already applied");return once(s,"</head>",'<style id="bfit-personal-workflow-presentation">'+css+'</style></head>');};
const shared=`
@media screen{
 body{background:var(--bfit-bg)}
 header{margin-bottom:20px}
 main>h1{font-size:clamp(30px,6vw,40px);line-height:1.15}
 main>p{margin-bottom:16px}
 main>.panel{background:var(--bfit-card);box-shadow:none;border-radius:18px}
 .bfit-workflow-jump{display:grid;gap:0;margin:12px 0 20px}
 .bfit-workflow-jump a{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:48px;border:0;border-bottom:1px solid var(--bfit-line);border-radius:0;padding:10px 4px;font-weight:650;color:var(--bfit-text);overflow-wrap:anywhere;text-decoration:none}
 .bfit-workflow-jump a:first-child{font-weight:750;color:var(--bfit-action)}
 .bfit-workflow-jump a:last-child{border-bottom:0}
 .bfit-workflow-jump a span[aria-hidden]{font-size:1.3rem;color:var(--bfit-muted)}
 .bfit-workflow-jump a:focus-visible,.bfit-import-help>summary:focus-visible{outline:3px solid var(--bfit-focus);outline-offset:3px}
 .bfit-workflow-jump~section{scroll-margin-top:16px}
 .bfit-import-help>summary{min-height:44px;cursor:pointer;font-weight:700;color:var(--bfit-heading);padding:8px 0}
 .bfit-import-help:not([open]){padding-block:8px}
 .bfit-import-process{display:flex;flex-wrap:wrap;gap:8px 16px;list-style:none;padding:0;margin:16px 0 10px;color:var(--bfit-muted);font-size:.9rem}
 .bfit-import-process strong{color:var(--bfit-heading)}
 .bfit-import-reassurance{font-size:.9rem;color:var(--bfit-muted);margin:0 0 12px}

 #runner .session-progress,#runner .previous-performance,#runner .engine-up-next,#runner .next-movement{box-shadow:none;background:transparent;border-radius:0;border-width:0 0 1px;padding:10px 0;margin:10px 0}
 #runner .session-progress progress{height:8px;margin-top:8px}
 #runner .target{margin:8px 0 12px}
 #runner .engine-prescription{background:transparent;border:0;border-block:1px solid var(--bfit-line);border-radius:0;padding:12px 0}
 #runner .bfit-result-extras,#runner .bfit-skip-item{margin:12px 0;border-bottom:1px solid var(--bfit-line);padding:0 0 8px}
 #runner .bfit-result-extras>summary,#runner .bfit-skip-item>summary{min-height:44px;padding:10px 0;cursor:pointer;font-weight:650;color:var(--bfit-heading)}
 #runner .bfit-result-extras>summary:focus-visible,#runner .bfit-skip-item>summary:focus-visible{outline:3px solid var(--bfit-focus);outline-offset:3px}
 #runner .bfit-result-extras textarea{font:inherit;width:100%;min-height:88px;padding:12px;color:var(--bfit-text);background:var(--bfit-bg);border:1px solid var(--bfit-line);border-radius:11px;resize:vertical}
}
`;
export function presentWorkouts(s){
 const intro='<p>Open a saved workout, import a plan, or create a new session. Your workouts stay on this device.</p>';
 const nav='<nav class="bfit-workflow-jump" aria-label="My workouts shortcuts"><a href="#library">Saved workouts <span aria-hidden="true">›</span></a><a href="#create-workout">Create workout <span aria-hidden="true">›</span></a><a href="#quick-timer">Quick Timer <span aria-hidden="true">›</span></a><a href="#history">Workout history <span aria-hidden="true">›</span></a></nav>';
 // Shortcuts must resolve to unique existing sections rather than introduce alternate navigation or state.
 for(const id of ["library","create-workout","quick-timer","history"])assert.equal(s.split('id="'+id+'"').length,2);
 return style(once(s,intro,intro+nav),shared);
}
export function presentImport(s){
 const start='<section class="panel" aria-label="How workout import works">\n    <h2>How this works</h2>';
 const end='  </section>\n  <p class="muted">Only have one workout to enter?';
 // Explain the existing review-before-save workflow; this copy does not introduce new save authority.
 const process='<ol class="bfit-import-process" aria-label="Import steps"><li><strong>1.</strong> Choose file</li><li><strong>2.</strong> Review</li><li><strong>3.</strong> Save</li></ol><p class="bfit-import-reassurance">Your file stays on this device. Nothing is saved to your workout library until you confirm.</p>';
 s=once(s,start,process+'<details class="panel bfit-import-help" aria-label="How workout import works"><summary>How this works &amp; file help</summary>\n    <h2>How this works</h2>');
 s=once(s,end,'  </details>\n  <p class="muted">Only have one workout to enter?');
 return style(s,shared);
}

export function presentRunner(s){
 assert(!s.includes("bfit-result-extras"),"Runner presentation already applied");
 // Retain the original input elements and their bindings when placing optional details behind a disclosure.
 const fields='  const effortLabel=el("label","Effort (optional)");effortLabel.append(effort);panel.append(effortLabel);\n  const notes=document.createElement("textarea");notes.maxLength=1000;\n  const notesLabel=el("label","Training notes (optional)");notesLabel.append(notes);panel.append(notesLabel);';
 const replacement='  const extras=el("details","","bfit-result-extras");extras.append(el("summary","Add effort or notes (optional)"));\n  const effortLabel=el("label","Effort (optional)");effortLabel.append(effort);extras.append(effortLabel);\n  const notes=document.createElement("textarea");notes.maxLength=1000;\n  const notesLabel=el("label","Training notes (optional)");notesLabel.append(notes);extras.append(notesLabel);panel.append(extras);';
 s=once(s,fields,replacement);
 // Keep the original skip reason and handler together while changing only their presentation.
 s=once(s,'  skipReasonLabel.append(skipReason);panel.append(skipReasonLabel);','  const skipDetails=el("details","","bfit-skip-item");skipDetails.append(el("summary","Skip work item"));\n  skipReasonLabel.append(skipReason);skipDetails.append(skipReasonLabel);');
 s=once(s,'  panel.append(skip,el("p","Your saved work stays on this device. You can resume this session from My Workouts.","muted"),button("Save and leave workout",leaveWorkout,true));','  skipDetails.append(skip);panel.append(skipDetails,el("p","Your saved work stays on this device. You can resume this session from My Workouts.","muted"),button("Save and leave workout",leaveWorkout,true));');
 return s;
}

export function presentNutritionDiary(s){
 assert(!s.includes("bfit-diary-management"),"Nutrition presentation already applied");
 // Keep form, actual totals, day confirmation, draft guards and history unchanged.
 // Existing saved meal/library nodes and labels retain their IDs and event bindings.
 const saved='<section aria-labelledby="saved-title"><h2 id="saved-title">Saved meals</h2>';
 const library='<section aria-labelledby="library-title"><h2 id="library-title">My food library</h2>';
 s=once(s,saved,'<details class="bfit-diary-management" aria-labelledby="saved-title"><summary id="saved-title">Saved meals</summary>');
 s=once(s,'<div id="saved-list"></div></section>','<div id="saved-list"></div></details>');
 s=once(s,library,'<details class="bfit-diary-management" aria-labelledby="library-title"><summary id="library-title">My food library</summary>');
 s=once(s,'<div id="recipe-library"></div></section>','<div id="recipe-library"></div></details>');
 // The shell builder may add its own styles; apply only to reviewed diary hooks.
 return style(s,`
 @media screen{
 main>h1{font-size:clamp(28px,6vw,38px);letter-spacing:-.025em;margin:12px 0}
 main>.row>#start-log{flex:1 1 100%;min-height:52px}
 main>.row>a{font-size:.9rem}
 main>section,main>form{box-shadow:none;border-radius:16px}
 .bfit-diary-management{border-top:1px solid #41525d;margin:16px 0;padding:8px 0}
 .bfit-diary-management>summary{font-weight:700;min-height:44px}
 .bfit-diary-management>summary:focus-visible{outline:3px solid #a7e3aa;outline-offset:3px}
 .bfit-diary-management input,.bfit-diary-management button{max-width:100%}
 }
 `);
}
