// Synthetic decision helper only. No permission requests, scheduling or sends.
export function reminderDecision(p,c){
 const result=(reason)=>({send:false,reason});
 if(!p||p.enabled!==true||!c||c.permission!=="granted"||c.subscriptionActive!==true||c.accountActive!==true)return result("disabled");
 if(p.paused===true)return result("paused");
 const minute=x=>Number.isInteger(x)&&x>=0&&x<1440;
 if(!minute(c.localMinute)||!Number.isInteger(c.weekday)||c.weekday<0||c.weekday>6||typeof c.localDate!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(c.localDate)||c.timeZone!==p.timeZone||typeof p.timeZone!=="string"||!p.timeZone||c.timeVerified!==true)return result("invalid-clock");
 if(!Number.isInteger(p.maxDaily)||p.maxDaily<1||p.maxDaily>3||!Number.isInteger(c.claimedToday)||c.claimedToday<0||c.historyVerified!==true||!Array.isArray(c.claimedKeys)||!Array.isArray(c.completedHabitIds))return result("invalid-policy-or-history");
 if(c.claimedToday>=p.maxDaily)return result("daily-cap");
 if(!minute(p.quietStart)||!minute(p.quietEnd)||p.quietStart===p.quietEnd)return result("invalid-quiet-hours");
 if(p.quietStart<p.quietEnd?c.localMinute>=p.quietStart&&c.localMinute<p.quietEnd:c.localMinute>=p.quietStart||c.localMinute<p.quietEnd)return result("quiet-hours");
 if(!Array.isArray(p.habits)||p.habits.length>20)return result("invalid-habits");
 const validId=id=>typeof id==="string"&&/^[a-zA-Z0-9_-]{1,64}$/.test(id);
 const seen=new Set();
 for(const h of p.habits){
  if(!h||!validId(h.id)||seen.has(h.id)||!["nutrition","training","recovery","reflection","routine"].includes(h.category)||!minute(h.minute)||!Array.isArray(h.days)||!h.days.length||!h.days.every(d=>Number.isInteger(d)&&d>=0&&d<=6))return result("invalid-habits");
  seen.add(h.id);
 }
 for(const h of p.habits){
  if(h.enabled!==true||!h.days.includes(c.weekday)||h.minute!==c.localMinute||c.completedHabitIds.includes(h.id))continue;
  const key=c.localDate+":"+h.id;
  if(c.claimedKeys.includes(key))continue;
  return {send:true,reason:"eligible",key,habitId:h.id,title:"BFit reminder",body:"Take a moment for the routine you chose.",destination:"habits"};
 }
 return result("not-due");
}
