// Non-mutating migration plan, intended for a closed provider clone only.
// No form ID, API request, publication or response collection.
export const expectedRevision='00000100';
export const expectedTitles=[
"What's your name?","What's the best email address for me to reach you?","Which US state or country do you live in?","What is your age group?","For Applicants Under 18","What is your parent or legal guardian's full name?","What is your parent or legal guardian's email address?","Please acknowledge the following:","What would you like to improve? Select all that apply.","Tell me a bit about your goals and why they matter to you.","Do you have a sport, season or competition schedule to work around? (Optional)","What would you most like my help with? Select all that apply.","What has made it difficult for you to reach your goals so far? Select all that apply.","Coaching Options","Which coaching option interests you most?","When would you ideally like to start?","Is there anything you'd like to ask me about coaching? (Optional)","Would you like to talk about the 30-day payment schedule? (Optional)"];
const nonempty=v=>typeof v==='string'&&v.trim().length>0;
export function planMigration(schema){
 if(schema?.revisionId!==expectedRevision||!Array.isArray(schema.items)||schema.items.length!==expectedTitles.length||schema.items.some((x,i)=>x.title!==expectedTitles[i]||!nonempty(x.itemId))||new Set(schema.items.map(x=>x.itemId)).size!==schema.items.length)throw Error('source drift: obtain new reviewed baseline');
 const indexes=[0,1,2,3,8,9,10,11,12,13,14,15,16,17];
 const preserved=indexes.map(i=>({originalIndex:i,itemId:schema.items[i].itemId,title:schema.items[i].title,questionId:schema.items[i].questionItem?.question?.questionId??null}));
 const archive=[4,5,6,7].map(i=>({originalIndex:i,itemId:schema.items[i].itemId,title:schema.items[i].title,questionId:schema.items[i].questionItem?.question?.questionId??null}));
 return {state:'closed-plan',sourceRevision:schema.revisionId,providerWriteAllowed:false,collectResponses:false,publishAllowed:false,preserved,archive,
 pages:[
 {id:'eligibility',question:'Are you 18 or older and located in the United States?',options:{Yes:'safety',No:'eligibility-stop','Not sure':'eligibility-stop'}},
 {id:'safety',question:'Do you have pain, unusual symptoms, restrictions or uncertainty about exercise safety?',options:{'No concern reported':'consent',Yes:'safety-stop','Not sure':'safety-stop','Severe or emergency symptoms':'emergency-stop'}},
 {id:'consent',question:'Have you read the privacy notice and agreed to be contacted about your inquiry?',options:{Yes:'inquiry',No:'consent-stop'}},
 {id:'inquiry',items:preserved.map(x=>x.itemId),terminal:'owner-review-only'},
 {id:'eligibility-stop',terminal:'exit-no-contact',message:'Paid coaching is for adults 18+ in the United States. Leave this form; explore free educational resources instead.'},
 {id:'safety-stop',terminal:'exit-no-contact',message:'Pause affected exercise and seek guidance from a qualified healthcare professional before returning.'},
 {id:'emergency-stop',terminal:'exit-no-contact',message:'Get emergency help now (911 in the US). Leave this form; do not wait for a coach.'},
 {id:'consent-stop',terminal:'exit-no-contact',message:'No inquiry is submitted. You can use the free educational resources.'}],
 checks:['closed clone provider behavior','no required contact field on stop paths','no stop path falls through to inquiry','historical linked sheet and response compatibility','old guardian fields not customer-visible','notification isolation','owner acceptance remains manual','revision-pinned rollback']
 };
}
export function simulatePlan(plan,answers){
 let current='eligibility',visited=[];
 while(current){
  if(visited.includes(current))throw Error('cycle');
  visited.push(current);
  const p=plan.pages.find(x=>x.id===current);if(!p)throw Error('invalid destination');
  if(p.terminal)return {terminal:p.terminal,contactFieldsVisible:p.id==='inquiry',visited,submitAllowed:false};
  const a=answers?.[p.id];if(!Object.hasOwn(p.options,a??''))return {terminal:'incomplete',contactFieldsVisible:false,visited,submitAllowed:false};
  current=p.options[a];
 }
 throw Error('invalid plan');
}
