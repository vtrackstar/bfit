/** BFit scheduled support — isolated Apps Script candidate.
 * No production sends or writes. No customer data in this repository.
 * The private workbook is authoritative; do not create another order ledger.
 * Use an approved adapter to supply verified, current enrollment/event snapshots.
 */
function bfitDecideEvent_(event, enrollment, nowIso, remaining, maxAgeMinutes) {
  const hold = reason => ({state:"held",reason:reason,sendAllowed:false});
  const suppress = reason => ({state:"suppressed",reason:reason,sendAllowed:false});
  if (!event || !enrollment || !event.order_id || !event.sequence_instance_id ||
      event.order_id !== enrollment.order_id ||
      event.sequence_instance_id !== enrollment.sequence_instance_id)
    return hold("identity_mismatch");
  if (enrollment.payment_state === "refunded" || enrollment.payment_state === "disputed" || enrollment.payment_state === "partially_refunded")
    return suppress("payment_exception");
  if (enrollment.support_opt_out === true) return suppress("support_opt_out");
  if (enrollment.paused === true) return hold("paused");
  if (enrollment.safety_hold !== false) return hold("safety_hold_or_unknown");
  if (enrollment.payment_state !== "paid" || enrollment.eligible !== true ||
      enrollment.recipient_verified !== true || enrollment.delivered !== true ||
      enrollment.start_confirmed !== true || enrollment.support_opt_out !== false ||
      enrollment.paused !== false) return hold("unverified_enrollment");
  if (event.state !== "queued") return hold("reconcile_existing_state");
  if (!Number.isFinite(maxAgeMinutes) || maxAgeMinutes <= 0 || maxAgeMinutes > 15) return hold("invalid_freshness_limit");
  const now = Date.parse(nowIso), due = Date.parse(event.due_at_utc),
    verified = Date.parse(enrollment.verified_at), start = Date.parse(enrollment.start_at_utc);
  if (![now,due,verified,start].every(Number.isFinite) || verified > now ||
      now-verified > maxAgeMinutes*60000 || due < start)
    return hold("invalid_or_stale_snapshot");
  if (now < start || now < due) return hold("not_due");
  if (now-due >= 24*3600000) return hold("late_event_review"); // no backlog burst
  if (!Number.isInteger(remaining) || remaining < 1) return hold("quota");
  if (![4,8,12].includes(enrollment.duration_weeks) ||
      !Number.isInteger(event.week_index) || event.week_index < 0 ||
      event.week_index > enrollment.duration_weeks ||
      event.kind !== (event.week_index === 0 ? "welcome" :
                      event.week_index === enrollment.duration_weeks ? "final" : "weekly"))
    return hold("unsupported_event");
  if (event.copy_approved !== true || event.links_verified !== true ||
      event.promotional !== false || enrollment.sequence_approved !== true)
    return hold("unapproved_copy_or_promotion");
  return {state:"ready_for_review",reason:"verified_snapshot",sendAllowed:false};
}
function bfitEventKey_(event) {
  return JSON.stringify([event.order_id,event.sequence_instance_id,event.kind,event.week_index]);
}
/** Read-only planning helper; never writes, calls Gmail or creates a trigger. */
function bfitPlanDryRun_(events,enrollments,nowIso,remaining) {
  const orders=new Map(),duplicates=new Set(),keys=new Map(),sequencesByOrder=new Map();
  let available=Number.isInteger(remaining)&&remaining>=0?remaining:0;
  for(const e of enrollments){
    const k=JSON.stringify([e.order_id,e.sequence_instance_id]);
    if(orders.has(k))duplicates.add(k); else orders.set(k,e);
    if(!sequencesByOrder.has(e.order_id))sequencesByOrder.set(e.order_id,new Set());
    sequencesByOrder.get(e.order_id).add(e.sequence_instance_id);
  }
  for(const e of events){const k=bfitEventKey_(e);keys.set(k,(keys.get(k)||0)+1);
    if(!sequencesByOrder.has(e.order_id))sequencesByOrder.set(e.order_id,new Set());
    sequencesByOrder.get(e.order_id).add(e.sequence_instance_id);
  }
  return events.map(e=>{
    const k=JSON.stringify([e.order_id,e.sequence_instance_id]);
    const decision=duplicates.has(k)||keys.get(bfitEventKey_(e))>1||sequencesByOrder.get(e.order_id)?.size>1?
      {state:"held",reason:"duplicate_snapshot",sendAllowed:false}:
      bfitDecideEvent_(e,orders.get(k),nowIso,available,15);
    if(decision.state==="ready_for_review")available--;
    return {event_key:bfitEventKey_(e),...decision};
  });
}
/** Safe owner-run sanity check after installation. No email, no trigger. */
function bfitDryRunSelfTest() {
  const now="2026-12-06T15:00:00.000Z";
  const enrollment={order_id:"SYN-1",sequence_instance_id:"A",payment_state:"paid",
    eligible:true,recipient_verified:true,delivered:true,start_confirmed:true,support_opt_out:false,
    paused:false,safety_hold:false,verified_at:now,start_at_utc:"2026-12-06T14:00:00.000Z",
    duration_weeks:4,sequence_approved:true};
  const event={order_id:"SYN-1",sequence_instance_id:"A",kind:"welcome",week_index:0,
    due_at_utc:now,state:"queued",copy_approved:true,links_verified:true,promotional:false};
  const result=bfitPlanDryRun_([event],[enrollment],now,1);
  if(result[0].state!=="ready_for_review"||result[0].sendAllowed!==false)throw Error("Dry run failed");
  console.log("BFit dry run passed. No email was sent.");
}
