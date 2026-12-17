export function createTrainingPlanSourceDetails(document, trainingPlan) {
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
  const notesByDate=new Map();
  for(const note of trainingPlan.nonExecutableRows){
    const list=notesByDate.get(note.date)??[];
    list.push(note);notesByDate.set(note.date,list);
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
