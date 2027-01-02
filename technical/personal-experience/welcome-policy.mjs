// Isolated pure entry-policy candidate. No DOM, storage, auth, clock reads or runtime admission.
// All guard signals must be supplied by verified integration; unknown means resume.
export function decideWelcome(input) {
 const skip=reason=>({show:false,reason});
 const show=reason=>({show:true,reason});
 if(!input||typeof input!=="object"||Array.isArray(input))return skip("invalid-context");
 const {event,enabled,ready,protectedTask,directDestination,firstVisit,nowMs,lastExitMs,localDay,lastExitDay}=input;
 if(enabled!==true)return skip("disabled-or-unknown-preference");
 // Require positive readiness and explicit absence of protected work and direct destinations; unknown guards cannot authorize interruption.
 if(ready!==true||protectedTask!==false||directDestination!==false)return skip("protected-or-unknown-context");
 // Only recognized entry events are eligible; reloads and ordinary internal navigation do not request welcome.
 if(!["cold-launch","foreground","completed-sign-in","manual"].includes(event))return skip("non-entry-event");
 if(event==="manual")return show("manual");
 if(event==="completed-sign-in")return show("sign-in");
 if(!Number.isSafeInteger(nowMs)||nowMs<0||typeof localDay!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(localDay))return skip("invalid-clock");
 // First visit is an explicit host observation with no prior exit evidence, not an inference from missing storage.
 if(firstVisit===true&&event==="cold-launch"&&lastExitMs===null&&lastExitDay===null)return show("first-visit");
 if(firstVisit!==false||!Number.isSafeInteger(lastExitMs)||lastExitMs<0||lastExitMs>nowMs||typeof lastExitDay!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(lastExitDay))return skip("invalid-continuity");
 // Measure inactivity in milliseconds; a civil-day change alone does not override the one-hour threshold.
 const elapsed=nowMs-lastExitMs;
 if(elapsed<3600000)return skip("brief-return");
 return show(localDay===lastExitDay?"inactive-hour":"new-day");
}
