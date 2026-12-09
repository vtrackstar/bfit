// Central owner-approved tone candidate. User-facing words, not internal statuses.
export const copy=Object.freeze({
 main:"Main program", other:"Other training", hidden:"Hidden from Today", automatic:"Let BFit show this guide when you have saved training",
 change:"Manage my training", filter:"Show progress for", all:"All my training",
 choose:"Choose a main program if you want to focus on one goal. You can change it whenever you like.",
 single:"Your saved training is shown here. You don't need to choose a main program unless you want to.",
 otherHelp:"These are other guides you can return to. You don't need to do every routine today.",
 hideHelp:"Taking a break from a guide? Hide it from Today. You can still see its progress and safety reminders.",
 selectionHelp:"These choices change what you see on Home and Today. They do not change your workouts, recovery guidance or saved progress.",
 safety:"Review your safety instructions before continuing affected training.",
 review:"Check your saved workouts before continuing.",
 next:"Open your guide to check your next step, including rest or recovery.",
 notSaved:"Open the guide when you're ready to get started.",
 saved:"Open your guide to review your training.",
 progressIntro:"Look back at what you have saved in each guide. A starting check, a workout and a weekly review are different kinds of progress.",
 noProgress:"Your saved entries will appear here as you train.",
 savedSelection:"Your training choices are saved on this device.",
 conflict:"Your training choices changed in another page. Review the latest choices before saving again.",
 unavailable:"I couldn't check your training choices. Your workout records have not been changed."
});
export const labels=Object.freeze({
 "saved-training-entries":["saved training entry","saved training entries"],
 "completed-routine-visits":["completed visit","completed visits"],
 "saved-check-ins":["saved check-in","saved check-ins"],
 "shortened-visits":["visit finished early","visits finished early"],
 "prior-reported-entries":["earlier activity you reported","earlier activities you reported"],
 "movement-feedback-entries":["movement feedback entry","movement feedback entries"],
 "scheduled-session-entries":["scheduled session entry","scheduled session entries"],
 "outside-activity-entries":["outside activity entry","outside activity entries"],
 "weekly-reviews":["weekly review","weekly reviews"]
});
export function metricText(metric){
 const words=labels[metric?.unit];if(!words||!Number.isSafeInteger(metric.value)||metric.value<=0)return null;
 return metric.value+" "+words[metric.value===1?0:1];
}
export function statusText(status){
 if(["review-safety","safety-paused"].includes(status))return copy.safety;
 if(status==="review-records")return copy.review;
 if(status==="review-next-step")return copy.next;
 if(["not-saved","starting-point"].includes(status))return copy.notSaved;
 return copy.saved;
}
