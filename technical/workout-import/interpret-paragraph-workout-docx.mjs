import { assembleReviewDraft } from "./assemble-review-draft.mjs";
import { createWorkoutEnginePlan } from "./workout-engine-contract.mjs";
const clean=v=>String(v??"").replace(/\s+/g," ").trim();
const daySet=new Set(["monday","tuesday","wednesday","thursday","friday","saturday","sunday"]);
const headings=new Set(["hill sprints","weight room","pilates","barefoot in sand","pool jumps","weight room circuit","stadium runs","beach workout","med ball throws","partner takedowns"]);
const tableSectionHeadings=new Set(["warm up","static / dynamic mobility","isometrics","core","jump rope","jump drills","jumps explosive","strength","jumps reactive","hip mobility"]);
function splitTopLevelSlashSegments(raw){
 const text=String(raw??"");const segments=[];let start=0,depth=0;
 for(let i=0;i<text.length;i++){
  const char=text[i];
  if(char==="("||char==="["||char==="{"){depth++;continue;}
  if(char===")"||char==="]"||char==="}"){depth=Math.max(0,depth-1);continue;}
  if(char==="/"&&depth===0&&i>0&&i<text.length-1&&/\s/.test(text[i-1])&&/\s/.test(text[i+1])){
   const value=text.slice(start,i).trim();if(value)segments.push(value);start=i+1;
  }
 }
 const tail=text.slice(start).trim();if(tail)segments.push(tail);
 return segments;
}
function splitTopLevelCommaSegments(raw){
 const text=String(raw??"");const segments=[];let start=0,depth=0;
 for(let i=0;i<text.length;i++){
  const char=text[i];
  if(char==="("||char==="["||char==="{"){depth++;continue;}
  if(char===")"||char==="]"||char==="}"){depth=Math.max(0,depth-1);continue;}
  if(char===","&&depth===0){const value=text.slice(start,i).trim();if(value)segments.push(value);start=i+1;}
 }
 const tail=text.slice(start).trim();if(tail)segments.push(tail);
 return segments;
}
function parseWarmupExerciseList(raw){
 const match=/^(.+?)\s*[-–:]\s*(.+)$/.exec(clean(raw));if(!match)return null;
 let category=match[1].trim(),categoryCue=null;
 const cue=/^(.+?)\s*\(([^()]*)\)\s*$/.exec(category);
 if(cue){category=cue[1].trim();categoryCue=cue[2].trim();}
 if(!/^(?:static mobility|dynamic mobility|jump drills)$/i.test(category))return null;
 const items=splitTopLevelCommaSegments(match[2]).map(clean);
 if(items.length<2||items.some(item=>!item||item.length>120))return null;
 return {category,categoryCue,items};
}
function isCircuitProtocolLine(raw){
 const value=clean(raw);
 return /^(?:\d+\s+seconds?\s+(?:off work|of work per set|of rest)|\d+\s+minutes?\s+(?:of work|of rest)|\d+\s+sets?\s+of work per station|\d+\s+laps?\s+around\b|\d+\s+(?:second|minute)s?\s+rest\b|\d+\s+rounds?\s+(?:w\/|with\b|of\b|at\b))/i.test(value);
}
function isTableSectionHeading(raw){
 if(/^hip mobility\s*[-–:]?$/i.test(clean(raw)))return true;
 const normalized=clean(raw).replace(/[()[\]{}]/g,"").replace(/[-–:]\s*$/,"").toLowerCase();
 const circuitPrefix=/\bcircuit\s*[-–:]\s*(.*)$/i.exec(raw);
 if(circuitPrefix){const tail=circuitPrefix[1].trim();return tail==="";}
 return tableSectionHeadings.has(normalized)||/\bcircuit$/i.test(normalized)||/^circuit\s*\(/i.test(raw);
}
function kindOf(v,section=""){const s=(v+" "+section).toLowerCase();if(/jump rope/.test(s))return "conditioning";if(/jump|plyo|bound|hop|pogo/.test(s))return "plyometric";if(/sprint|run|acceleration|backpedal|stadium/.test(s))return "sprint";if(/iso|hold|wall sit/.test(s))return "isometric";if(/mobility|pilates|stretch|tibialis|yoga/.test(s))return "mobility";if(/circuit|hiit|interval|off work|seconds? rest|rounds/.test(s))return "conditioning";if(/throw|med ball/.test(s))return "throw";if(/deadlift|squat|press|snatch|clean|row|pull.?up|curl|lunge|push.?up/.test(s))return "strength";return "skill";}
function prescription(raw,kind){const p={protocol:raw};let m;
 const sprint=[...raw.matchAll(/(\d+)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(m|meters?|yd|yards?)\b/gi)];
 if(kind==="sprint"&&sprint.length===1){
  p.sets=+sprint[0][1];p.distance={value:+sprint[0][2],unit:/^y/i.test(sprint[0][3])?"yd":"m"};
 }else if(kind==="sprint"&&sprint.length>1){
  const rest=/\b(?:with|w\/)\s*(\d+(?:\.\d+)?)\s*(seconds?|secs?|s|minutes?|mins?|min)\s*(?:of\s*)?(?:rest|recovery)\b|\b(\d+(?:\.\d+)?)\s*(seconds?|secs?|s|minutes?|mins?|min)\s*(?:rest|recovery)\b/i.exec(raw);
  const restValue=rest?(Number(rest[1]??rest[3])):null;
  const restUnit=rest?(rest[2]??rest[4]):null;
  const recovery=rest?{value:restValue,unit:/^(?:m|min)/i.test(restUnit)?"min":"sec"}:null;
  p.protocolSegments=sprint.map(match=>({reps:Number(match[1]),distance:{value:Number(match[2]),unit:/^y/i.test(match[3])?"yd":/^f/i.test(match[3])?"ft":"m"},...(recovery?{rest:recovery}: {})}));
  p.notes="Multiple sprint distances were parsed into separate segments; review the sequence and recovery before execution.";
 }else{
  m=/(\d+)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(sec(?:ond)?s?|s|min(?:ute)?s?)\b/i.exec(raw);
  if(m&&/iso|hold|plank|wall sit|bridge/i.test(raw)){p.sets=+m[1];p.hold={value:+m[2],unit:/^m/i.test(m[3])?"min":"sec"};}
  else {
   m=/(\d+)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(seconds?|secs?|s|minutes?|mins?|min)\b/i.exec(raw);
   if(m){p.sets=+m[1];p.time={value:+m[2],unit:/^m/i.test(m[3])?"min":"sec"};}
   else {
    m=/(\d+)\s*(seconds?|secs?|s|minutes?|mins?|min)\s*(?:freestyle|continuous|total)?\b/i.exec(raw);
    if(m&&/jump rope/i.test(raw)){p.time={value:+m[1],unit:/^m/i.test(m[2])?"min":"sec"};}
    else {m=/(\d+)\s*[x×]\s*(\d+)(?:\s*(?:per|\/|each)\s*(leg|side|arm))?/i.exec(raw);if(m){p.sets=+m[1];p.reps=+m[2];if(m[3])p.sideBasis="per-"+m[3].toLowerCase();}}
   }
  }
 }
 m=/\b(\d+)\s+sets?\s+of\s+(\d+)\s+contacts?\b/i.exec(raw);if(m){p.sets=+m[1];p.contacts=+m[2];}
 m=/@\s*(\d+(?:\.\d+)?)\s*%/.exec(raw);if(m)p.effort={value:+m[1],unit:"%"};
 m=/@\s*(\d+(?:\.\d+)?)\s*(lb|lbs|kg)\b/i.exec(raw);if(m)p.load={value:+m[1],unit:/^k/i.test(m[2])?"kg":"lb"};
 m=/^(?:\d+\s*[.)]\s*)?(\d+)\s*[x×]\s*(?=[A-Za-z])/i.exec(raw);if(m){const leadingText=raw.slice(m[0].length).trim();if(/\b(?:ascending|descending|ladder|circuit|sequence|series)\b/i.test(leadingText)){if(p.sets===undefined)p.sets=+m[1];}else if(p.reps===undefined)p.reps=+m[1];}
 if(p.reps===undefined){
  m=/\bx\s*(\d+)(?:\s*(?:per|\/|each)\s*(leg|side|arm))?(?!\s*(?:m|meters?|min(?:ute)?s?|yd|yards?)\b)/i.exec(raw);
  if(m){p.reps=+m[1];if(m[2])p.sideBasis="per-"+m[2].toLowerCase();}
 }
 m=/\b(\d+)\s+sets?\b/i.exec(raw);if(m&&p.sets===undefined)p.sets=+m[1];
 m=/\b(\d+)\s+rounds?\b/i.exec(raw);if(m)p.rounds=+m[1];
 m=/\b(?:with|w\/)\s*(\d+(?:\.\d+)?)\s*(seconds?|secs?|s|minutes?|mins?|min)\s*(?:of\s*)?rest\b/i.exec(raw);
 if(m&&!p.recovery)p.recovery={value:+m[1],unit:/^m/i.test(m[2])?"min":"sec"};
 m=/(\d+)\s*seconds?\s*(?:off\s*work|work)/i.exec(raw);const r=/\b(\d+)\s*seconds?\s*rest/i.exec(raw),n=/\b(\d+)\s*rounds?/i.exec(raw);
 if(m&&r&&n){p.work={value:+m[1],unit:"sec"};p.recovery={value:+r[1],unit:"sec"};p.rounds=+n[1];}
 if(Object.keys(p).length===1)p.notes="Coach-authored prescription retained as written; no numeric target inferred.";
 return p;}
function paraCell(block,p){return {column:1,header:"Paragraph",raw:p.text,sourceBlock:block.order,sourceTableRow:p.index,
 cellParagraphs:[{index:p.index,text:p.text,style:p.style??null,numbering:p.numbering??null,breaks:p.breaks??[]}],
 span:"1",verticalMerge:null,nestedTable:false};}
function detail(program,section,block,p,raw,sourcePosition=null){return {section:section||null,sourceLabel:raw.slice(0,500),plannedPrescription:raw.slice(0,500),keyCue:null,
 purpose:section||program,lookupKey:null,plyometricPrescription:null,contactCounts:null,
 additionalFields:{sourceKind:"paragraph-workout-docx",program,section,sourceBlock:block.order,paragraphIndex:p.index,
  sourceTableRow:sourcePosition?.row??null,sourceColumn:sourcePosition?.column??null,sourceLineIndex:sourcePosition?.lineIndex??null,sourceSegmentIndex:sourcePosition?.segmentIndex??null,sourceListIndex:sourcePosition?.listIndex??null,categoryCue:sourcePosition?.categoryCue??null,timeBlock:sourcePosition?.timeBlock??null,
  style:p.style??null,numbering:p.numbering??null}};}
export function assembleParagraphWorkoutDocxReviewDraft(document){
 const hold=reason=>({status:"HOLD",reason,draft:null,authority:"none",saveAuthorized:false,executionAuthorized:false});
 if(!document||document.status!=="REVIEW_REQUIRED"||document.sourceKind!=="docx"||!Array.isArray(document.blocks))return hold("Reviewed DOCX inventory required");
 if(document.blocks.some(block=>block.kind!=="paragraph"&&block.kind!=="table"))return hold("DOCX contains unclassified source blocks that require explicit review");
 const records=[],notes=[];let program="General training",weekLabel=null,day=null,section=null,row=2,movementLabelOverflow=false,movementLabelOverflowDetail=null,sourceNoteOverflow=false;
 const add=(block,p,raw,kind,role="main",source=null,name=null,sourcePosition=null,group=null)=>{
  if(!day||!raw)return;
  const movementName=(name??raw.replace(/^\d+\s*[.)]\s*/,"")).trim();
  if(!movementName)return;
  if(movementName.length>120){movementLabelOverflow=true;movementLabelOverflowDetail={length:movementName.length,sourceRow:sourcePosition?.row??null,sourceColumn:sourcePosition?.column??null,paragraphIndex:p.index,segmentIndex:sourcePosition?.segmentIndex??null};return;}
  const target=prescription(raw,kind);target.kind=kind;target.role=role;target.group=group??null;if(sourcePosition?.categoryCue)target.categoryCue=sourcePosition.categoryCue;
  const period=sourcePosition?.timeBlock?.replace(/\((\d+)\)/g," $1")??null;
  const sessionDay=period?day+" "+period:day;
  const sessionLabel=weekLabel?weekLabel+" / "+sessionDay:sessionDay;
  records.push({sourceRow:row++,sourceId:null,source:source??[paraCell(block,p)],phase:program,week:weekLabel,day,date:null,session:sessionLabel,
   exercise:movementName,
   metric:null,role,kind,group:group??null,dayType:"training",prescription:target,
   sourceDetails:detail(program,section,block,p,raw,sourcePosition),reviewIssues:[]});
 };
 for(const block of document.blocks){
  if(block.kind==="paragraph"){
   const p=block.paragraph,raw=clean(p?.text);if(!raw)continue;
   if(/^GPP\s*[-–]/i.test(raw)||/^\d+\.\s*\(Weekend Warrior\)/i.test(raw)||/^Combo Linebacker\b/i.test(raw)){if(raw.length>120)movementLabelOverflow=true;else program=raw;day=null;section=null;continue;}
   if(daySet.has(raw.toLowerCase())){day=raw[0].toUpperCase()+raw.slice(1).toLowerCase();section=null;continue;}
   if(/^warm\s*up$/i.test(raw)){day=day??"General warm-up";section="Warm up";continue;}
   if(!day){if(program.startsWith("GPP")&&p.index>=3&&p.index<=10){day="General warm-up";section="Warm up";add(block,p,raw,kindOf(raw),"warmup");}else notes.push({sourceBlock:block.order,style:"Document context",text:raw,paragraphIndex:p.index});continue;}
   if(headings.has(raw.toLowerCase())||/^hiit weight room circuit/i.test(raw)){section=raw;continue;}
   if(isCircuitProtocolLine(raw)){if(!section)section="Circuit";notes.push({sourceBlock:block.order,style:"Circuit prescription",text:raw,paragraphIndex:p.index});continue;}
   if(program.startsWith("GPP")&&day==="General warm-up"&&p.index>=3&&p.index<=10){
    const list=parseWarmupExerciseList(raw);
    if(list){
     const savedSection=section;section=list.category;
     if(list.categoryCue)notes.push({sourceBlock:block.order,style:"Warm-up category cue",text:list.categoryCue,paragraphIndex:p.index});
     for(const [listIndex,item] of list.items.entries()){
      const source=[{...paraCell(block,p),sourceListIndex:listIndex,sourceListItem:item,categoryCue:list.categoryCue??null}];
      add(block,p,item,kindOf(item,list.category),"warmup",source,item,{listIndex,segmentIndex:listIndex,categoryCue:list.categoryCue},list.category);
     }
     section=savedSection??"Warm up";
     continue;
    }
    section="Warm up";
   }
   const kind=kindOf(raw,section),name=raw.replace(/^\d+\s*[.)]\s*/,"").replace(/^\d+\s*[x×]\s*(?=[A-Za-z])/,"").replace(/^\d+\s*[x×]\s*\d+\s*[-–:]\s*/,"");
   add(block,p,raw,kind,/warm.?up/i.test(section??"")?"warmup":"main",null,name);
  }else if(block.kind==="table"){
   const rows=block.table?.rows??[],header=rows[0]?.cells??[];
   const cols=header.map((cell,i)=>({i,day:clean(cell.text)})).filter(x=>daySet.has(x.day.toLowerCase())||/wednesday\s*\/\s*saturday/i.test(x.day));
   if(cols.length>=4&&rows.length>=3){
    const warmupRowLabel=clean(rows[1]?.cells?.[0]?.text);
    const firstScheduleRow=cols.flatMap(col=>{
     const cell=rows[1]?.cells?.[col.i];
     const paragraphs=(cell?.paragraphs??[]).map(paragraph=>clean(paragraph?.text)).filter(Boolean);
     return paragraphs.length?paragraphs:clean(cell?.text).split(/\r?\n|[|;]/).map(clean).filter(Boolean);
    });
    const rowHasWarmupSections=firstScheduleRow.some(value=>splitTopLevelSlashSegments(value).some(segment=>
     /^warm\s*up\b/i.test(segment.replace(/^(?:AM(?:\s*\(\d+\))?|PM)\s*:\s*/i,"").trim())
    ));
    const hasWarmupRow=/^(?:w|warm\s*up|warmup)$/i.test(warmupRowLabel)||rowHasWarmupSections;
    const savedWeekLabel=weekLabel;
    const tableWeekLabel=clean(rows[2]?.cells?.[0]?.text);
    if(/^week\s*\d+/i.test(tableWeekLabel))weekLabel=tableWeekLabel;
    const unprocessedRows=rows.slice(3).filter(row=>(row.cells??[]).some(cell=>clean(cell.text)));
    if(unprocessedRows.length)return hold("weekly workout table contains populated rows beyond the supported warm-up/main-session rows at source row "+unprocessedRows[0].row);
    for(const col of cols){
     if(!hasWarmupRow){
      const overview=clean(rows[1]?.cells?.[col.i]?.text);
      if(overview)notes.push({sourceBlock:block.order,style:"Daily schedule overview",text:overview,column:col.i+1,day:col.day,sourceRow:rows[1].row});
     }
     const tableRows=hasWarmupRow?[[rows[1],"warmup"],[rows[2],"main"]]:[[rows[2],"main"]];
     for(const [r,role] of tableRows){
     const cell=r?.cells?.[col.i],raw=clean(cell?.text);if(!raw)continue;
     const populatedParagraphs=(cell?.paragraphs??[]).filter(paragraph=>clean(paragraph?.text));
     if(cell?.hasNestedTable===true||populatedParagraphs.some(paragraph=>
       (paragraph?.breaks??[]).some(item=>item?.type&&item.type!=="line"))){
      return hold("weekly workout table cell contains a nested table or page/column break that cannot be safely split at source row "+r.row+", column "+(col.i+1));
     }
     const paragraphs=populatedParagraphs.length?populatedParagraphs:[{index:0,text:raw,style:null,numbering:null,breaks:[]}];
     const cellParagraphs=paragraphs.map(x=>({index:x.index,text:x.text,style:x.style??null,numbering:x.numbering??null,breaks:x.breaks??[]}));
     const source=[{column:col.i+1,header:col.day,raw:String(cell.text??raw),sourceBlock:block.order,sourceTableRow:r.row,
      cellParagraphs,span:String(cell.gridSpan??1),verticalMerge:cell.verticalMerge??null,nestedTable:false}];
     const savedDay=day,savedProgram=program,savedSection=section;
     const overviewCell=rows[1]?.cells?.[col.i];
     const overviewLabels=(overviewCell?.paragraphs??[]).map(paragraph=>clean(paragraph?.text)).filter(Boolean);
     if(!overviewLabels.length)overviewLabels.push(...clean(overviewCell?.text).split(/\r?\n|[|;]/).map(clean).filter(Boolean));
     const overviewText=[...overviewLabels,clean(overviewCell?.text)].join("\n");
     const overviewHasAM=/^AM(?:\s*\(\d+\))?\s*:/im.test(overviewText);
     day=col.day;section=role==="warmup"?"Warm up":"Main session";
     // L.P.-style day overviews explicitly identify the first unprefixed block as AM.
     let timeBlock=role==="main"&&overviewHasAM?"AM":null;
     for(const p of paragraphs){
      const paragraphText=String(p.text??"");
      const lines=paragraphText.split(/\r?\n/);
      for(const [lineIndex,lineText] of lines.entries()){
       const paragraphRaw=clean(lineText);if(!paragraphRaw)continue;
       const segments=splitTopLevelSlashSegments(paragraphRaw);
       if(paragraphRaw==="-"){
        notes.push({sourceBlock:block.order,style:"Workout table section",text:paragraphRaw,
         paragraphIndex:p.index,lineIndex,column:col.i+1,sourceRow:r.row});
        continue;
       }
       const movementSegments=[];
       for(const [segmentIndex,originalSegment] of segments.entries()){
        let segmentRaw=originalSegment;
        const timeMatch=/^(AM(?:\s*\(\d+\))?|PM)\s*:\s*/i.exec(segmentRaw);
        if(timeMatch)timeBlock=timeMatch[1].replace(/\s+/g,"").toUpperCase();
        if(timeMatch)segmentRaw=segmentRaw.slice(timeMatch[0].length).trim();
        if(segmentRaw==="-"){
         notes.push({sourceBlock:block.order,style:"Workout table section",text:segmentRaw,paragraphIndex:p.index,lineIndex,column:col.i+1,sourceRow:r.row});
         continue;
        }
        if(isTableSectionHeading(segmentRaw)){
         section=segmentRaw.replace(/[-–:]\s*$/,"").trim();
         notes.push({sourceBlock:block.order,style:"Workout table section",text:segmentRaw,
          paragraphIndex:p.index,lineIndex,column:col.i+1,sourceRow:r.row});
         continue;
        }
        const inlineCircuit=/^(.+?\bcircuit)\s*[-–:]\s*(.+)$/i.exec(segmentRaw);
        if(inlineCircuit){
         section=inlineCircuit[1].trim();
         notes.push({sourceBlock:block.order,style:"Workout table section",text:inlineCircuit[1].trim(),
          paragraphIndex:p.index,lineIndex,column:col.i+1,sourceRow:r.row});
         const circuitInstruction=inlineCircuit[2].trim();
         if(isCircuitProtocolLine(circuitInstruction)){
          notes.push({sourceBlock:block.order,style:"Circuit prescription",text:circuitInstruction,paragraphIndex:p.index,lineIndex,column:col.i+1,sourceRow:r.row});
          continue;
         }
         segmentRaw=circuitInstruction;
        }
        if(isCircuitProtocolLine(segmentRaw)){
         if(section==="Main session"||section==="Warm up")section="Circuit";
         notes.push({sourceBlock:block.order,style:"Circuit prescription",text:segmentRaw,paragraphIndex:p.index,lineIndex,column:col.i+1,sourceRow:r.row});
         continue;
        }
        movementSegments.push({segmentIndex,segmentRaw,sourceText:originalSegment,sourceParagraphText:paragraphText,lineIndex,timeBlock});
       }
      const groupLabel=section==="Main session"||section==="Warm up"?(movementSegments.length>1?"Workout cell group":null):section;
      for(const {segmentIndex,segmentRaw,sourceText,sourceParagraphText,lineIndex:sourceLineIndex,timeBlock:segmentTimeBlock} of movementSegments){
       let movementName=segmentRaw.replace(/^\s*[-•]\s*/,"").replace(/^\d+\s*[.)]\s*/,"").trim();
       if(/^jump rope\s*[-–:]/i.test(movementName))movementName="Jump Rope";
       else if(movementName.length>120){
        const concise=movementName.split(/\s*[([]/,1)[0].trim().replace(/^\d+\s*[x×]\s*/,"");
        if(concise)movementName=concise;
       }else movementName=movementName.replace(/^\d+\s*[x×]\s*/,"");
       const segmentSource=source.map(cell=>({...cell,sourceParagraphIndex:p.index,sourceLineIndex,sourceSegmentIndex:segmentIndex,paragraphText:sourceParagraphText,paragraphLine:sourceText}));
       const resolvedGroup=groupLabel;
       add(block,p,segmentRaw,kindOf(segmentRaw,section),role,segmentSource,movementName,
        {row:r.row,column:col.i+1,lineIndex:sourceLineIndex,segmentIndex,timeBlock:segmentTimeBlock},resolvedGroup);
      }
      }
     }
     day=savedDay;program=savedProgram;section=savedSection;
    }
   }
   weekLabel=savedWeekLabel;
  }else if(block.table?.text){if(block.table.text.length>8192)sourceNoteOverflow=true;else notes.push({sourceBlock:block.order,style:"Unmapped source table",text:block.table.text});}
 }
 }
 if(movementLabelOverflow)return hold("DOCX contains a movement or program label longer than the supported 120-character limit; source text was not shortened into a saved label. Source location: "+JSON.stringify(movementLabelOverflowDetail));
 if(sourceNoteOverflow)return hold("DOCX contains an unmapped table note longer than the supported 8192-character limit; source text was not truncated");
 if(!records.length)return hold("No day-grouped workout content found");
 const assembled=assembleReviewDraft({version:"bfit-import-preview-v1",mode:"prescription",authority:"none",disposition:"REVIEW_REQUIRED",records,blankRows:[],issues:[]});
 if(assembled.status!=="REVIEW_REQUIRED")return assembled;
 assembled.draft.sourceKind="docx";assembled.draft.sourceLayout="paragraph-and-weekly-table-workout";
 assembled.draft.sourceNotes=notes;assembled.draft.sourceRowCount=records.length;assembled.draft.requiresReview=true;
 assembled.draft.enginePlanPreview=createWorkoutEnginePlan({name:"DOCX imported workout",sessions:assembled.draft.sessions.map(s=>({
  label:s.sourceSessionLabel,phase:s.sourceContext.phase,week:s.sourceContext.week,day:s.sourceContext.day,date:s.sourceContext.date,
  movements:s.movements.map(m=>({name:m.exercise,kind:m.kind??"other",role:m.role??null,group:m.group??null,prescription:m.prescription,sourceDetails:m.sourceDetails}))
 })),source:{kind:"docx",profile:"paragraph-and-weekly-table-workout",requiresHumanReview:true}});
 assembled.authority="none";assembled.saveAuthorized=false;assembled.executionAuthorized=false;return assembled;
}

export function paragraphWorkoutDocxTests(){
 const tests=[],check=(name,fn)=>{try{tests.push({name,pass:!!fn()});}catch(error){tests.push({name,pass:false,error:String(error)});}};
 const p=(order,index,text)=>({order,kind:"paragraph",paragraph:{index,text,style:null,numbering:null,breaks:[]}});
 const document={status:"REVIEW_REQUIRED",sourceKind:"docx",blocks:[
  p(0,0,"GPP - Phase I"),p(1,1,"WARMUP"),p(2,2,"Isometrics - 5x45 sec iso hold @ 70%"),
  {order:3,kind:"table",table:{rows:[
   {row:1,cells:[{row:1,column:1,text:"D"},{row:1,column:2,text:"Monday"},{row:1,column:3,text:"Tuesday"},{row:1,column:4,text:"Thursday"},{row:1,column:5,text:"Friday"}]},
   {row:2,cells:[{row:2,column:1,text:"W"},{row:2,column:2,text:"Warm up"},{row:2,column:3,text:"Warm up"},{row:2,column:4,text:"Warm up"},{row:2,column:5,text:"Warm up"}]},
   {row:3,cells:[{row:3,column:1,text:""},{row:3,column:2,text:"2x Plyo Ladder"},{row:3,column:3,text:"Barbell deadlift 3x6 @ 80%"},{row:3,column:4,text:"Pogos 3x10"},{row:3,column:5,text:"Power snatch 6x2 @ 60lb"}]}
  ]}},
  p(4,4,"3. (Weekend Warrior) Adult Functional Fitness"),p(5,5,"Monday"),p(6,6,"Hill sprints"),p(7,7,"1. Short hill sprints (5x10m, 4x20m)")
 ]};
 const result=assembleParagraphWorkoutDocxReviewDraft(document);
 const warmupDocument={status:"REVIEW_REQUIRED",sourceKind:"docx",blocks:[
  p(0,0,"GPP - Phase I"),p(1,1,"WARMUP"),
  p(2,4,"Static Mobility- big yes, big no, neck rotations, chest pumps,wrist circles, torso rotations, hip rotations, ankle rotations"),
  p(3,5,"Dynamic Mobility- walking RDLs, knee pulls, quad pulls, glute pulls, walking lunge w/ twist, monkey lunges, grass picks w/ skip, toe swings"),
  p(4,6,"Isometrics- 5 sets of 45 second holds @ 70% intensity (single leg wall sits, achilles single leg wall press)"),
  p(5,7,"Core- 3 sets of (45 second prone plank, 30 second per side side plank)"),
  p(6,8,"Jump Rope- 100 double foot contacts, 50 per leg single leg contacts"),
  p(7,10,"Jump Drills (20 meters one direction): double arm skips, double arm skips for height, gallops (LR then RL), Skips for distance, jogging TJ takeoff entry, Hopping (L then R), alternating bounding, continuous TJ"),
  p(8,11,"Monday"),p(9,12,"Hill sprints"),p(10,13,"1. Short hill sprints (5x10m,4x20m,3x30m)")
 ]};
 const warmupResult=assembleParagraphWorkoutDocxReviewDraft(warmupDocument);
 const warmupSession=warmupResult.draft?.sessions.find(session=>session.sourceContext.day==="General warm-up");
 const jumpDrill=warmupSession?.movements.find(movement=>movement.exercise==="double arm skips");
 check("splits the original M.C. long static/dynamic mobility and jump-drill paragraphs into individual movements",()=>warmupResult.status==="REVIEW_REQUIRED"&&warmupSession?.movements.filter(m=>m.group==="Static Mobility").length===8&&warmupSession?.movements.filter(m=>m.group==="Dynamic Mobility").length===8&&warmupSession?.movements.filter(m=>m.group==="Jump Drills").length===8&&jumpDrill?.prescription.categoryCue==="20 meters one direction"&&jumpDrill?.sourceDetails.additionalFields.sourceListIndex===0&&jumpDrill?.source[0].raw.includes("double arm skips for height")&&warmupResult.draft.sourceNotes.some(note=>note.style==="Warm-up category cue"&&note.text==="20 meters one direction"));
 check("converts paragraph and weekly-table layouts into a standard draft",()=>result.status==="REVIEW_REQUIRED"&&result.draft.sessions.length>=4);
 check("groups DOCX rows by program phase and workout day",()=>result.draft.sessions.some(s=>s.sourceContext.phase==="GPP - Phase I"&&s.sourceContext.day==="Monday")&&result.draft.sessions.some(s=>s.sourceContext.phase.startsWith("3. (Weekend Warrior)")&&s.sourceContext.day==="Monday"));
 check("retains typed timed holds and intensity",()=>result.draft.sessions.some(s=>s.movements.some(m=>m.kind==="isometric"&&m.prescription.hold?.value===45&&m.prescription.effort?.value===70)));
 check("parses multiple sprint distances into reviewable ordered segments",()=>result.draft.sessions.some(s=>s.movements.some(m=>m.kind==="sprint"&&m.prescription.protocolSegments?.length===2&&m.prescription.protocolSegments[0].reps===5&&m.prescription.protocolSegments[1].distance.value===20)));
 const recoveryDraft=assembleParagraphWorkoutDocxReviewDraft({status:"REVIEW_REQUIRED",sourceKind:"docx",blocks:[p(0,0,"Combo Linebacker"),p(1,1,"Monday"),p(2,2,"Hill sprints"),p(3,3,"5x10m, 4x20m with 90 sec rest") ]});
 check("retains plyometric circuit set count and recovery without flattening its drill sequence",()=>{const circuit=assembleParagraphWorkoutDocxReviewDraft({status:"REVIEW_REQUIRED",sourceKind:"docx",blocks:[p(0,0,"Combo Linebacker"),p(1,1,"Monday"),p(2,2,"5-5-5 Elastic Plyo Circuit (5 Pogo Jumps, 5 Tuck Jumps, 5 Alternating Split Jumps) - 3 sets w/ 2 minute rest bw sets")]});const movement=circuit.draft.sessions.flatMap(s=>s.movements)[0];return movement.prescription.sets===3&&movement.prescription.recovery?.value===2&&movement.prescription.recovery?.unit==="min"&&movement.prescription.protocol.includes("5 Pogo Jumps");});
 check("parses shorthand xN reps and leading Nx ladder sets without inventing missing values",()=>{const shorthand=assembleParagraphWorkoutDocxReviewDraft({status:"REVIEW_REQUIRED",sourceKind:"docx",blocks:[p(0,0,"Combo Linebacker"),p(1,1,"Monday"),p(2,2,"Nordic Curls x6"),p(3,3,"Assisted Pistol Squat x8 per leg"),p(4,4,"2x Ascending Plyo Ladder"),p(5,5,"10x High Knees")]});const movements=shorthand.draft.sessions.flatMap(s=>s.movements);const nordic=movements.find(m=>m.exercise==="Nordic Curls x6");const pistol=movements.find(m=>m.exercise==="Assisted Pistol Squat x8 per leg");const ladder=movements.find(m=>m.exercise==="Ascending Plyo Ladder");const highKnees=movements.find(m=>m.exercise==="High Knees");const ok=nordic?.prescription.reps===6&&nordic?.prescription.sets===undefined&&pistol?.prescription.reps===8&&pistol?.prescription.sideBasis==="per-leg"&&pistol?.prescription.sets===undefined&&ladder?.prescription.sets===2&&ladder?.prescription.reps===undefined&&highKnees?.prescription.reps===10&&highKnees?.prescription.sets===undefined;if(!ok)throw new Error(JSON.stringify({nordic:nordic?.prescription,pistol:pistol?.prescription,ladder:ladder?.prescription,highKnees:highKnees?.prescription,movements:movements.map(m=>m.exercise)}));return true;});
 check("preserves jump-rope duration as time instead of misreading it as repetitions",()=>{const timed=assembleParagraphWorkoutDocxReviewDraft({status:"REVIEW_REQUIRED",sourceKind:"docx",blocks:[p(0,0,"Combo Linebacker"),p(1,1,"Monday"),p(2,2,"Jump Rope - 3x1 minute freestyle"),p(3,3,"Jump Rope - 5 minute freestyle")]});const movements=timed.draft.sessions.flatMap(s=>s.movements);return movements.length===2&&movements[0].kind==="conditioning"&&movements[0].prescription.sets===3&&movements[0].prescription.time?.value===1&&movements[0].prescription.time?.unit==="min"&&movements[0].prescription.reps===undefined&&movements[1].prescription.time?.value===5&&movements[1].prescription.time?.unit==="min"&&movements[1].prescription.reps===undefined;});
 check("attaches explicit shared recovery to every sprint segment",()=>{const segments=recoveryDraft.draft.sessions[0].movements[0].prescription.protocolSegments;return segments.length===2&&segments.every(segment=>segment.rest?.value===90&&segment.rest?.unit==="sec");});
 check("holds weekly tables with populated content after the supported warm-up and main rows",()=>{const extra=structuredClone(document);extra.blocks.find(block=>block.kind==="table").table.rows.push({row:4,cells:[{row:4,column:1,text:""},{row:4,column:2,text:"Additional accessory work 3x8"},{row:4,column:3,text:""}]});return assembleParagraphWorkoutDocxReviewDraft(extra).status==="HOLD";});
 check("splits distinct workout-cell paragraphs into separate movements with exact paragraph provenance",()=>{const multi=structuredClone(document);const cell=multi.blocks.find(block=>block.kind==="table").table.rows[2].cells[1];cell.text="Squat 3x5\\nRDL 3x8";cell.paragraphs=[{index:0,text:"Squat 3x5"},{index:1,text:"RDL 3x8"}];const result=assembleParagraphWorkoutDocxReviewDraft(multi);const movements=result.draft?.sessions.flatMap(s=>s.movements)??[];const selected=movements.filter(m=>["Squat 3x5","RDL 3x8"].includes(m.exercise));return result.status==="REVIEW_REQUIRED"&&selected.length===2&&selected[0].sourceDetails.additionalFields.paragraphIndex===0&&selected[1].sourceDetails.additionalFields.paragraphIndex===1&&selected.every(m=>m.source?.[0]?.cellParagraphs?.length===2);});
 check("splits slash-separated circuit stations into grouped movements with shared source provenance",()=>{const grouped=structuredClone(document);const cell=grouped.blocks.find(block=>block.kind==="table").table.rows[2].cells[1];cell.text="Weight Room Circuit - 3 rounds of every station\\nAssisted Pistol Squat x8 per leg / Dumbbell Pushup+Row x8 per arm";cell.paragraphs=[{index:0,text:"Weight Room Circuit - 3 rounds of every station"},{index:1,text:"Assisted Pistol Squat x8 per leg / Dumbbell Pushup+Row x8 per arm"}];const result=assembleParagraphWorkoutDocxReviewDraft(grouped);const movements=result.draft?.sessions.flatMap(s=>s.movements)??[];const selected=movements.filter(m=>["Assisted Pistol Squat x8 per leg","Dumbbell Pushup+Row x8 per arm"].includes(m.exercise));const ok=result.status==="REVIEW_REQUIRED"&&selected.length===2&&selected[0].group===selected[1].group&&selected[0].group==="Weight Room Circuit"&&selected[0].sourceDetails.additionalFields.sourceSegmentIndex===0&&selected[1].sourceDetails.additionalFields.sourceSegmentIndex===1;if(!ok)throw new Error(JSON.stringify({status:result.status,reason:result.reason,selected:selected.map(m=>({exercise:m.exercise,group:m.group,details:m.sourceDetails?.additionalFields})),all:movements.map(m=>m.exercise)}));return true;});
 check("splits only top-level slash-delimited DOCX stations and preserves slashes inside exercise cues",()=>{const grouped=structuredClone(document);const cell=grouped.blocks.find(block=>block.kind==="table").table.rows[2].cells[1];cell.text="Lateral Lunge (forward / backward) 3x6 / Dumbbell Row 3x8";cell.paragraphs=[{index:0,text:"Lateral Lunge (forward / backward) 3x6 / Dumbbell Row 3x8"}];const result=assembleParagraphWorkoutDocxReviewDraft(grouped);const movements=result.draft?.sessions.flatMap(s=>s.movements)??[];const selected=movements.filter(m=>["Lateral Lunge (forward / backward) 3x6","Dumbbell Row 3x8"].includes(m.exercise));return selected.length===2;});
 check("keeps L.P. AM/PM day-type overview as source context rather than fake warm-up exercises",()=>{const lp=structuredClone(document);const table=lp.blocks.find(block=>block.kind==="table").table;table.rows[1].cells[0].text="";for(let i=1;i<table.rows[1].cells.length;i++)table.rows[1].cells[i].text="AM: Strength / PM: Running";const cell=table.rows[2].cells[1];const lines=["AM: Landmine Squat to Press (4x8)","Dumbbell Bent Over Row (3x8 per arm)","-","AM(2): Tempo Run (10 minutes)","-","PM: Easy Run"];cell.text=lines.join("\n");cell.paragraphs=[{index:0,text:cell.text,breaks:Array.from({length:lines.length-1},()=>({type:"line"}))}];const result=assembleParagraphWorkoutDocxReviewDraft(lp);const movements=result.draft?.sessions.filter(session=>session.sourceContext.day==="Monday").flatMap(session=>session.movements)??[];const timed=movements.filter(m=>m.sourceDetails?.additionalFields?.timeBlock);return result.status==="REVIEW_REQUIRED"&&result.draft.sourceNotes.some(note=>note.style==="Daily schedule overview"&&note.column===2&&note.text==="AM: Strength / PM: Running")&&timed.length===4&&timed.every(m=>m.exercise!=="Full Body"&&m.exercise!=="Running");});
 check("preserves L.P.-style AM, AM(1), AM(2), and PM time blocks across cell paragraphs",()=>{const timed=structuredClone(document);const cell=timed.blocks.find(block=>block.kind==="table").table.rows[2].cells[1];const lines=["AM: Landmine Squat to Press (4x8)","Dumbbell Bent Over Row (3x8 per arm)","-","AM(2): Tempo Run (10 minutes)","-","PM: Easy Run"];cell.text=lines.join(" / ");cell.paragraphs=lines.map((text,index)=>({index,text}));const result=assembleParagraphWorkoutDocxReviewDraft(timed);const movements=result.draft?.sessions.filter(session=>session.sourceContext.day==="Monday").flatMap(s=>s.movements)??[];const timedMovements=movements.filter(m=>m.sourceDetails?.additionalFields?.timeBlock);const ok=result.status==="REVIEW_REQUIRED"&&timedMovements.length===4&&timedMovements[0].sourceDetails.additionalFields.timeBlock==="AM"&&timedMovements[1].sourceDetails.additionalFields.timeBlock==="AM"&&timedMovements[2].sourceDetails.additionalFields.timeBlock==="AM(2)"&&timedMovements[3].sourceDetails.additionalFields.timeBlock==="PM";if(!ok)throw new Error(JSON.stringify({status:result.status,reason:result.reason,movements:movements.map(m=>({exercise:m.exercise,timeBlock:m.sourceDetails?.additionalFields?.timeBlock,group:m.group}))}));return true;});
 check("recognizes the original slash-delimited M.C. warm-up row without importing section labels as exercises",()=>{const headed=structuredClone(document);const cell=headed.blocks.find(block=>block.kind==="table").table.rows[1].cells[1];cell.text="Warm up / (static / dynamic mobility) / Isometrics / Core / Jump Rope / Jump drills / Jumps (Explosive)";cell.paragraphs=[{index:0,text:cell.text}];const result=assembleParagraphWorkoutDocxReviewDraft(headed);const movements=result.draft?.sessions.flatMap(s=>s.movements)??[];const labels=["Warm up","Isometrics","Core","Jump Rope","Jump drills","Jumps (Explosive)"];const ok=result.status==="REVIEW_REQUIRED"&&labels.every(label=>result.draft.sourceNotes.some(note=>note.text===label))&&!movements.some(m=>labels.includes(m.exercise));if(!ok)throw new Error(JSON.stringify({status:result.status,notes:result.draft?.sourceNotes?.map(n=>n.text),movements:movements.map(m=>m.exercise)}));return true;});
 check("retains workout-cell section headings as source notes instead of treating them as movements",()=>{const headed=structuredClone(document);const cell=headed.blocks.find(block=>block.kind==="table").table.rows[1].cells[1];cell.text="Warm up\nIsometrics\nCore";cell.paragraphs=[{index:0,text:cell.text,breaks:[{type:"line"},{type:"line"}]}];const result=assembleParagraphWorkoutDocxReviewDraft(headed);return result.status==="REVIEW_REQUIRED"&&result.draft.sourceNotes.some(n=>n.text==="Isometrics"&&n.lineIndex===1)&&!result.draft.sessions.flatMap(s=>s.movements).some(m=>m.exercise==="Isometrics");});
 check("splits explicit DOCX line breaks, keeps circuit prescriptions as notes, and retains cell provenance",()=>{const broken=structuredClone(document);const cell=broken.blocks.find(block=>block.kind==="table").table.rows[2].cells[1];cell.text="Weight Room Circuit - 3 rounds of every station\nSquat 3x5\nRDL 3x8";cell.paragraphs=[{index:0,text:cell.text,breaks:[{type:"line"},{type:"line"}]}];const result=assembleParagraphWorkoutDocxReviewDraft(broken);const movements=result.draft?.sessions.filter(session=>session.sourceContext.day==="Monday").flatMap(session=>session.movements)??[];const selected=movements.filter(m=>["Squat 3x5","RDL 3x8"].includes(m.exercise));const ok=result.status==="REVIEW_REQUIRED"&&selected.length===2&&selected[0].exercise==="Squat 3x5"&&selected[1].exercise==="RDL 3x8"&&selected[0].prescription.sets===3&&selected[0].prescription.reps===5&&selected[1].prescription.sets===3&&selected[1].prescription.reps===8&&selected[0].group==="Weight Room Circuit"&&selected[1].group==="Weight Room Circuit"&&selected[0].sourceDetails.additionalFields.sourceLineIndex===1&&selected[1].sourceDetails.additionalFields.sourceLineIndex===2&&selected.every(m=>m.source[0].raw===cell.text&&m.source[0].paragraphText===cell.paragraphs[0].text)&&result.draft.sourceNotes.some(note=>note.style==="Circuit prescription"&&note.text==="3 rounds of every station");if(!ok)throw new Error(JSON.stringify({status:result.status,reason:result.reason,notes:result.draft?.sourceNotes?.map(n=>({style:n.style,text:n.text})),movements:movements.map(m=>({exercise:m.exercise,sets:m.prescription?.sets,reps:m.prescription?.reps,group:m.group,line:m.sourceDetails?.additionalFields?.sourceLineIndex,raw:m.source?.[0]?.raw,paragraphText:m.source?.[0]?.paragraphText}))}));return true;});
 check("holds nested workout table cells until nested exercises can be classified",()=>{const nested=structuredClone(document);nested.blocks.find(block=>block.kind==="table").table.rows[2].cells[1].hasNestedTable=true;return assembleParagraphWorkoutDocxReviewDraft(nested).status==="HOLD";});
 check("holds unclassified DOCX source blocks instead of ignoring them",()=>assembleParagraphWorkoutDocxReviewDraft({...document,blocks:[...document.blocks,{order:99,kind:"unclassified",localName:"drawing",text:"Embedded workout diagram"}]}).status==="HOLD");
 check("holds overlong program labels rather than shortening phase identity",()=>assembleParagraphWorkoutDocxReviewDraft({status:"REVIEW_REQUIRED",sourceKind:"docx",blocks:[p(0,0,"GPP - "+"A".repeat(121)),p(1,1,"Monday"),p(2,2,"Squat 3x5")]}).status==="HOLD");
 check("holds overlong unmapped table notes rather than truncating source context",()=>assembleParagraphWorkoutDocxReviewDraft({status:"REVIEW_REQUIRED",sourceKind:"docx",blocks:[{order:0,kind:"table",table:{text:"N".repeat(8193)}}]}).status==="HOLD");
 check("holds paragraph movement labels beyond the saved-name limit before any truncation",()=>{const long="A".repeat(121);const result=assembleParagraphWorkoutDocxReviewDraft({status:"REVIEW_REQUIRED",sourceKind:"docx",blocks:[p(0,0,"Monday"),p(1,1,long)]});return result.status==="HOLD"&&result.draft===null;});
 check("holds weekly-table movement labels beyond the saved-name limit before any truncation",()=>{const long="A".repeat(121);const table={order:1,kind:"table",table:{rows:[{row:1,cells:[{text:"Monday"},{text:"Tuesday"},{text:"Thursday"},{text:"Friday"}]},{row:2,cells:[{text:""},{text:""},{text:""},{text:""}]},{row:3,cells:[{text:long},{text:""},{text:""},{text:""}]}]}};const result=assembleParagraphWorkoutDocxReviewDraft({status:"REVIEW_REQUIRED",sourceKind:"docx",blocks:[table]});return result.status==="HOLD"&&result.draft===null;});
 check("builds a review-only shared-engine preview",()=>result.draft.enginePlanPreview?.schema==="bfit-workout-engine-plan-v1"&&result.draft.enginePlanPreview.executionAuthorized===false);
 return tests;
}
