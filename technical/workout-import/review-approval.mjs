// Review approval controls for imported workout drafts.
// This module has no persistence, BFit ID allocation, or execution authority.
// Individual approval, selected-item bulk approval, and approve-all are explicit review actions.
const clone = value => JSON.parse(JSON.stringify(value));
const validId = value => typeof value === "string" && value.length > 0 && value.length <= 160;

function normalize(items) {
  if (!Array.isArray(items) || items.length > 5000) throw new Error("invalid review items");
  const seen = new Set();
  return items.map(item => {
    if (!item || !validId(item.id) || seen.has(item.id)) throw new Error("invalid or duplicate review item id");
    seen.add(item.id);
    const blockers = item.blockers === undefined ? [] : item.blockers;
    if (!Array.isArray(blockers) || blockers.some(x => typeof x !== "string" || !x.trim())) throw new Error("invalid blockers");
    const status = ["pending", "approved", "rejected"].includes(item.status) ? item.status : "pending";
    return { ...clone(item), blockers: [...blockers], status };
  });
}

function update(items, ids, status) {
  const selected = new Set(ids);
  return items.map(item => {
    if (!selected.has(item.id)) return item;
    if (status === "approved" && item.blockers.length) return item;
    return { ...item, status };
  });
}

export function approveReviewItem(items, id) {
  const normalized = normalize(items);
  if (!validId(id) || !normalized.some(x => x.id === id)) throw new Error("unknown review item");
  return update(normalized, [id], "approved");
}

export function approveSelectedReviewItems(items, ids) {
  const normalized = normalize(items);
  if (!Array.isArray(ids) || !ids.length || ids.some(id => !validId(id)) || new Set(ids).size !== ids.length) throw new Error("invalid selection");
  const known = new Set(normalized.map(x => x.id));
  if (ids.some(id => !known.has(id))) throw new Error("unknown review item");
  return update(normalized, ids, "approved");
}

export function approveAllEligibleReviewItems(items) {
  const normalized = normalize(items);
  return update(normalized, normalized.filter(x => !x.blockers.length).map(x => x.id), "approved");
}

export function rejectReviewItem(items, id) {
  const normalized = normalize(items);
  if (!validId(id) || !normalized.some(x => x.id === id)) throw new Error("unknown review item");
  return update(normalized, [id], "rejected");
}

export function rejectSelectedReviewItems(items, ids) {
  const normalized = normalize(items);
  if (!Array.isArray(ids) || !ids.length || ids.some(id => !validId(id)) || new Set(ids).size !== ids.length) throw new Error("invalid selection");
  const known = new Set(normalized.map(x => x.id));
  if (ids.some(id => !known.has(id))) throw new Error("unknown review item");
  return update(normalized, ids, "rejected");
}

// Final review confirmation freezes only the approved subset. The caller must still
// perform the separate explicit Save action through the existing Personal local store.
export function confirmApprovedReviewSelection(items, { purpose = "save" } = {}) {\n  if (!["save", "source"].includes(purpose)) throw new Error("invalid confirmation purpose");
  const normalized = normalize(items);
  const unresolved = normalized.filter(x => x.status === "pending");
  const approved = normalized.filter(x => x.status === "approved");
  const blockedApproved = approved.filter(x => x.blockers.length);
  if (!approved.length) return { status: "BLOCKED", reason: "nothing approved", approvedIds: [], authority: "none", saveAuthorized: false, executionAuthorized: false };
  if (unresolved.length) return { status: "BLOCKED", reason: "review items remain unresolved", approvedIds: [], unresolvedIds: unresolved.map(x => x.id), authority: "none", saveAuthorized: false, executionAuthorized: false };
  if (blockedApproved.length) return { status: "BLOCKED", reason: "approved items have unresolved blockers", approvedIds: [], blockedIds: blockedApproved.map(x => x.id), authority: "none", saveAuthorized: false, executionAuthorized: false };
  return { status: purpose === "source" ? "CONFIRMED_FOR_REVIEW" : "CONFIRMED_FOR_SAVE", approvedIds: approved.map(x => x.id), rejectedIds: normalized.filter(x => x.status === "rejected").map(x => x.id), authority: "none", saveAuthorized: false, executionAuthorized: false };
}

function tests() {
  const results = [], test = (name, fn) => { try { if (!fn()) throw Error("assertion"); results.push({name,pass:true}); } catch (e) { results.push({name,pass:false,error:String(e)}); } };
  const base = [{id:"row-2",blockers:[]},{id:"row-3",blockers:[]},{id:"row-4",blockers:["ambiguous load unit"]}];
  test("individual approval changes only the selected item",()=>{const r=approveReviewItem(base,"row-2");return r[0].status==="approved"&&r[1].status==="pending"&&r[2].status==="pending";});
  test("selected bulk approval changes only selected eligible items",()=>{const r=approveSelectedReviewItems(base,["row-2","row-3"]);return r[0].status==="approved"&&r[1].status==="approved"&&r[2].status==="pending";});
  test("approve all approves eligible items and leaves blocked items pending",()=>{const r=approveAllEligibleReviewItems(base);return r[0].status==="approved"&&r[1].status==="approved"&&r[2].status==="pending";});
  test("blocked item cannot be individually approved",()=>approveReviewItem(base,"row-4")[2].status==="pending");
  test("bulk approval cannot bypass blockers",()=>approveSelectedReviewItems(base,["row-2","row-4"])[2].status==="pending");
  test("final confirmation waits for unresolved items",()=>{const r=confirmApprovedReviewSelection(approveAllEligibleReviewItems(base));return r.status==="BLOCKED"&&r.reason==="review items remain unresolved"&&!r.saveAuthorized;});
  test("a previously approved item cannot retain approval after a blocker appears",()=>{const approved=approveReviewItem(base,"row-2");const changed=approved.map(x=>x.id==="row-2"?{...x,blockers:["tracking mapping removed"]}:x);const r=confirmApprovedReviewSelection(changed);return r.status==="BLOCKED"&&!r.saveAuthorized&&!r.executionAuthorized;});
  test("individual and bulk approvals can be combined before final confirmation",()=>{const r=approveReviewItem(approveSelectedReviewItems(base,["row-2"]),"row-3");const c=confirmApprovedReviewSelection(rejectReviewItem(r,"row-4"));return c.status==="CONFIRMED_FOR_SAVE"&&c.approvedIds.join(",")==="row-2,row-3"&&c.rejectedIds[0]==="row-4"&&!c.saveAuthorized&&!c.executionAuthorized;});
  test("nothing is confirmed when no item is approved",()=>confirmApprovedReviewSelection(rejectReviewItem(base,"row-2")).status==="BLOCKED");
  test("source-preservation confirmation is distinct from save confirmation",()=>{const items=approveReviewItem(base,"row-2");const r=confirmApprovedReviewSelection(rejectReviewItem(approveReviewItem(approveReviewItem(items,"row-3"),"row-4"),"row-4"),{purpose:"source"});return r.status==="CONFIRMED_FOR_REVIEW"&&!r.saveAuthorized&&!r.executionAuthorized;});\n
  test("malformed blocker data is rejected instead of silently approved",()=>{try{approveReviewItem([{id:"unsafe",blockers:"ambiguous load unit"}],"unsafe");return false;}catch{return true;}});
  test("unknown ids are rejected",()=>{try{approveReviewItem(base,"missing");return false;}catch{return true;}});
  test("duplicate ids are rejected",()=>{try{approveSelectedReviewItems(base,["row-2","row-2"]);return false;}catch{return true;}});
  test("source review data is not mutated",()=>{const before=JSON.stringify(base);approveAllEligibleReviewItems(base);return JSON.stringify(base)===before;});
  test("deterministic output",()=>JSON.stringify(approveAllEligibleReviewItems(base))===JSON.stringify(approveAllEligibleReviewItems(base)));
  return results;
}
export function runTests(){return tests();}
if (typeof process !== "undefined" && process.argv[1] && new URL(import.meta.url).pathname.endsWith("/"+process.argv[1].split("/").pop())) {
  const results = tests(); console.log(JSON.stringify(results,null,2)); if (results.some(x=>!x.pass)) process.exitCode=1;
}
