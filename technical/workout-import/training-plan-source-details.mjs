export function createTrainingPlanSourceDetails(document, trainingPlan, sessions = []) {
  if (!document || typeof document.createElement !== "function" ||
      !trainingPlan || trainingPlan.schema !== 1 ||
      trainingPlan.scheduleSemantics !== "planned-prescription-only" ||
      !Array.isArray(trainingPlan.schedule) || trainingPlan.schedule.length !== 56 ||
      !Array.isArray(trainingPlan.nonExecutableRows)) {
    throw new Error("A validated 56-day Training Plan source record is required.");
  }
  const element=(tag,value,className)=>{
    const node=document.createElement(tag);
    if(value!==undefined)node.textContent=String(value);
    if(className)node.className=className;
    return node;
  };
  const details=element("details",undefined,"training-plan-source-details");
  details.append(element("summary","Original 56-day schedule, mobility and coaching notes"));
  const masterFormulaCells=trainingPlan.schedule.flatMap(day=>(day.source??[]).filter(cell=>cell.formula!=null).map(cell=>({label:day.date+" · master schedule",...cell})));
  const detailFormulaCells=(Array.isArray(sessions)?sessions:[]).flatMap(session=>(session.sourceRows??[]).flatMap(row=>(row.cells??row.source??[]).filter(cell=>cell.formula!=null).map(cell=>({label:(session.sourceContext?.date??"Scheduled day")+" · source row "+row.sourceRow,...cell}))));
  if(masterFormulaCells.length+detailFormulaCells.length){
    const formulaDetails=element("details",undefined,"training-plan-formula-provenance");
    formulaDetails.append(element("summary","Original formula provenance ("+(masterFormulaCells.length+detailFormulaCells.length)+")"));
    formulaDetails.append(element("p","These formulas are retained as source provenance. BFIT did not execute spreadsheet formulas; only supported schedule-date formulas were resolved from the literal start-date cell. Lookup formulas remain inert.","muted"));
    if(masterFormulaCells.length){
      const group=element("details");group.append(element("summary","Master schedule formulas ("+masterFormulaCells.length+")"));
      for(const cell of masterFormulaCells)group.append(element("p",cell.label+" · "+(cell.address??"source cell")+": ="+String(cell.formula).replace(/^=/,"")+(cell.raw==null?" · no cached result":" · cached result: "+cell.raw),"source"));
      formulaDetails.append(group);
    }
    if(detailFormulaCells.length){
      const group=element("details");group.append(element("summary","Daily detail formulas ("+detailFormulaCells.length+")"));
      for(const cell of detailFormulaCells)group.append(element("p",cell.label+" · "+(cell.address??"source cell")+": ="+String(cell.formula).replace(/^=/,"")+(cell.raw==null?" · no cached result":" · cached result: "+cell.raw),"source"));
      formulaDetails.append(group);
    }
    details.append(formulaDetails);
  }
  const notesByDate=new Map();
  for(const note of trainingPlan.nonExecutableRows){
    const list=notesByDate.get(note.date)??[];
    list.push(note);notesByDate.set(note.date,list);
  }
  for(const day of trainingPlan.preparatoryDays??[]){
    const panel=element("section",undefined,"movement");
    panel.append(element("strong","Re-entry · "+day.day+" · "+day.date));
    const fields=[day.phase,day.primarySession,day.ankleLowerLeg,day.sprintWork,day.jumpPlyo,day.optionalDunk,day.recovery,day.contacts===null?null:"Contacts: "+day.contacts,day.guardrail].filter(Boolean);
    panel.append(element("p",fields.join(" · "),"source"));
    panel.append(element("p","Source row "+day.sourceRow+" · pre-program preparation, not part of the numbered 56-day schedule.","muted"));
    details.append(panel);
  }
  for(const day of trainingPlan.schedule){
    const dayPanel=element("section",undefined,"movement");
    dayPanel.append(element("strong",day.date+" · "+(day.day??"Scheduled day")));
    const planned=[
      day.phase?"Phase "+day.phase:null,
      day.trainingWeek??null,
      day.plannedMainSession?"Main: "+day.plannedMainSession:null,
      day.plannedMobility?"Mobility: "+day.plannedMobility:null,
      day.footballStudy?"Study: "+day.footballStudy:null,
      day.guardrail?"Guardrail: "+day.guardrail:null
    ].filter(Boolean);
    if(planned.length)dayPanel.append(element("p",planned.join(" · "),"muted"));
    for(const note of notesByDate.get(day.date)??[]){
      const noteText=[
        note.kind,note.label,note.prescriptionText,
        note.keyCue?"Cue: "+note.keyCue:null,
        note.purpose?"Purpose: "+note.purpose:null,
        "Source row "+note.sourceRow
      ].filter(Boolean).join(" · ");
      dayPanel.append(element("p",noteText,"source"));
    }
    details.append(dayPanel);
  }
  return details;
}
