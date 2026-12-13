// Internal head-coach history candidate; not an assignment admission or publication API.
function practiceReviewDraft(input,context,deps){
 const hold=()=>({status:"HOLD",draft:null});
 try{
  if(input.request!==null||Object.hasOwn(context,"stationStreams"))return hold();
  const r=deps.livePracticeSession(input,context,deps);if(r.status!=="REVIEWED_DRAFT_ONLY")return hold();
  const byAthlete=new Map(r.draft.roster.map(x=>[x.athlete,{athlete:x.athlete,attendance:x.attendance,attendanceHead:x.attendanceHead,records:[]}]));
  const summary={fieldRecords:0,timedRecords:0,unresolved:0,unmatched:0,unknownAttendance:0};
  for(const a of byAthlete.values())if(a.attendance===null){summary.unknownAttendance++;summary.unresolved++;}
  for(const st of r.draft.streams){
   if(st.kind==="queue")continue;
   if(st.kind==="heat"){summary.unmatched+=st.view.unmatched.length;summary.unresolved+=st.view.unmatched.length;}
   for(const row of st.view.rows){
    const a=byAthlete.get(row.athlete);if(!a)return hold();
    if(st.kind==="field"){
     summary.fieldRecords++;if(row.state===null||row.state==="unfinished")summary.unresolved++;
     const {note,...data}=row; // note remains in internal capture journal, not default history
     a.records.push({...data,stream:st.id,recordType:"field"});
    }else{
     summary.timedRecords++;if(!["finished","dns","dnf"].includes(row.state))summary.unresolved++;
     const d=input.session.streams.find(x=>x.id===st.id).definition;
     a.records.push({...row,stream:st.id,recordType:"heat",distanceUnit:d.unit,mode:d.mode});
    }
   }
  }
  return {status:"REVIEWED_DRAFT_ONLY",draft:JSON.parse(JSON.stringify({session:input.session.id,date:input.session.date,summary,athletes:[...byAthlete.values()],historyPublished:false}))};
 }catch{return hold();}
}
export {practiceReviewDraft};
