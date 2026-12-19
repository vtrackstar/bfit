import { createWorkoutEnginePlan } from "./workout-engine-contract.mjs";
// Review-only execution planner for the shared BFIT workout engine.
// Produces ordered work items and validates actual results without writing to storage.
const object = value => !!value && typeof value === "object" && !Array.isArray(value);
const clone = value => JSON.parse(JSON.stringify(value));
const validStamp = value => typeof value === "string" && Number.isFinite(Date.parse(value));
const quantity = value => {
  if (Number.isFinite(value) && value >= 0) return { value, unit: null };
  if (object(value) && Number.isFinite(value.value) && value.value >= 0 &&
      (value.unit === undefined || typeof value.unit === "string")) return { value: value.value, unit: value.unit ?? null };
  return null;
};
const setCount = movement => {
  const value = movement.prescription?.sets;
  if (Number.isSafeInteger(value) && value > 0) return value;
  if (Array.isArray(value) && Number.isSafeInteger(value[1]) && value[1] > 0) return value[1];
  return 1;
};
const pairingLabel = movement => {
  const label = movement.group ?? movement.pairingGroup;
  const match = typeof label === "string" ? /^([A-Z]+)([1-9][0-9]*)$/i.exec(label.trim()) : null;
  return match ? { block: match[1].toUpperCase(), position: Number(match[2]) } : null;
};

function buildWorkItem(movementIndex, setIndex, movement) {
  const p = movement.prescription ?? {};
  const kind = movement.kind ?? "other";
  let measure = "reps";
  let target = p.reps ?? p.contacts ?? null;
  if (["sprint", "endurance", "agility", "throw"].includes(kind) && p.distance != null) {
    measure = "distance"; target = p.distance;
  } else if (["isometric", "mobility"].includes(kind) && p.hold != null) {
    measure = "duration"; target = p.hold;
  } else if (["conditioning", "circuit"].includes(kind) && p.work != null) {
    measure = "duration"; target = p.work;
  } else if (p.time != null && target == null) {
    measure = "duration"; target = p.time;
  }
  return {
    movementIndex, setIndex, movementName: movement.name, kind,
    measure, target: clone(target), rest: clone(p.rest ?? null),
    prescribedLoad: clone(p.load ?? null), group: movement.group ?? null
  };
}

export function buildWorkoutExecutionQueue(plan) {
  if (!object(plan) || plan.schema !== "bfit-workout-engine-plan-v1" ||
      !Array.isArray(plan.sessions) || !plan.sessions.length) {
    throw new Error("A reviewed shared-engine workout plan is required.");
  }
  const queue = [];
  const sessionSummaries = [];
  for (const [sessionIndex, session] of plan.sessions.entries()) {
    const movements = session.movements ?? [];
    const parsed = movements.map((movement, index) => ({ movement, index, pair: pairingLabel(movement) }));
    const pairedBlocks = new Map();
    for (const item of parsed) {
      if (!item.pair) continue;
      if (!pairedBlocks.has(item.pair.block)) pairedBlocks.set(item.pair.block, []);
      pairedBlocks.get(item.pair.block).push(item);
    }
    const consumed = new Set();
    for (const item of parsed) {
      if (consumed.has(item.index)) continue;
      const block = item.pair && pairedBlocks.get(item.pair.block);
      if (block && block.length > 1) {
        const ordered = [...block].sort((a,b) => a.pair.position - b.pair.position || a.index - b.index);
        const maxSets = Math.max(...ordered.map(x => setCount(x.movement)));
        for (let setIndex = 0; setIndex < maxSets; setIndex += 1) {
          for (const member of ordered) {
            if (setIndex < setCount(member.movement)) {
              queue.push({ sessionIndex, ...buildWorkItem(member.index, setIndex, member.movement), pairingBlock: item.pair.block, executionMode: "alternating" });
            }
          }
        }
        ordered.forEach(x => consumed.add(x.index));
      } else {
        for (let setIndex = 0; setIndex < setCount(item.movement); setIndex += 1) {
          queue.push({ sessionIndex, ...buildWorkItem(item.index, setIndex, item.movement), pairingBlock: null, executionMode: "sequential" });
        }
        consumed.add(item.index);
      }
    }
    sessionSummaries.push({ sessionIndex, label: session.label, workItemCount: queue.filter(item => item.sessionIndex === sessionIndex).length });
  }
  return {
    schema: "bfit-execution-queue-v1",
    items: queue,
    sessions: sessionSummaries,
    authority: "review-only",
    persistenceAuthorized: false,
    executionAuthorized: false
  };
}

export function recordWorkoutResult(queue, state, actual, { recordedAt } = {}) {
  if (!object(queue) || queue.schema !== "bfit-execution-queue-v1" ||
      !object(state) || state.schema !== "bfit-execution-state-v1" ||
      state.status !== "active" || !validStamp(recordedAt) || !object(actual)) {
    throw new Error("An active review-only run, result, and valid timestamp are required.");
  }
  const item = queue.items[state.activeIndex];
  if (!item) throw new Error("There is no remaining work item.");
  const normalized = quantity(actual.value);
  if (!normalized) throw new Error("Actual result must be a non-negative numeric value.");
  if (item.measure === "reps" && !Number.isSafeInteger(normalized.value)) throw new Error("Repetitions must be a whole number.");
  const target = quantity(item.target);
  if (target && target.unit && actual.unit !== target.unit) throw new Error("Actual result unit must match the prescription unit.");
  if (target && !target.unit && actual.unit != null) throw new Error("Do not add a unit when the prescription has none.");
  const entry = {
    ...clone(item), actual: { value: normalized.value, unit: actual.unit ?? null },
    recordedAt,
    belowTarget: target ? normalized.value < target.value : null,
    aboveTarget: target ? normalized.value > target.value : null,
    effort: actual.effort ?? null,
    notes: typeof actual.notes === "string" ? actual.notes.slice(0, 1000) : null
  };
  const next = clone(state);
  next.entries.push(entry);
  next.activeIndex += 1;
  if (next.activeIndex >= queue.items.length) {
    next.status = "completed";
    next.completedAt = recordedAt;
  }
  return next;
}


export function createExecutionQueueFromNativeSession(nativePlan) {
  if (!object(nativePlan) || nativePlan.version !== "bfit-native-session-candidate-v1" ||
      !Array.isArray(nativePlan.movements) || !nativePlan.movements.length) {
    throw new Error("A reviewed native session candidate is required.");
  }
  const movements = nativePlan.movements.map(item => {
    const source = item.sourceMovement ?? {};
    return {
      ...source,
      name: item.name,
      kind: item.kind ?? source.kind ?? "other",
      group: item.group ?? source.pairingGroup ?? source.group ?? null,
      prescription: source.prescription ?? {}
    };
  });
  const plan = createWorkoutEnginePlan({
    name: nativePlan.sourceSessionLabel ?? "Imported workout",
    source: { source: "native-session-candidate", sourceContext: nativePlan.sourceContext ?? {} },
    sessions: [{ label: nativePlan.sourceSessionLabel ?? "Session 1", movements }]
  });
  return buildWorkoutExecutionQueue(plan);
}

export function startWorkoutExecution(queue, startedAt) {
  if (!object(queue) || queue.schema !== "bfit-execution-queue-v1" ||
      !Array.isArray(queue.items) || !queue.items.length || !validStamp(startedAt)) {
    throw new Error("A non-empty reviewed execution queue and valid start time are required.");
  }
  return { schema: "bfit-execution-state-v1", status: "active", startedAt,
    completedAt: null, activeIndex: 0, entries: [], authority: "review-only",
    persistenceAuthorized: false };
}

export function runTests() {
  const results = [];
  const test = (name, fn) => { try { if (!fn()) throw new Error("assertion failed"); results.push({name,pass:true}); } catch(error) { results.push({name,pass:false,error:String(error)}); } };
  const plan = { schema:"bfit-workout-engine-plan-v1", sessions:[{label:"Monday",movements:[
    {name:"Squat",kind:"strength",group:"A1",prescription:{sets:2,reps:5,load:{value:100,unit:"lb"}}},
    {name:"Row",kind:"strength",group:"A2",prescription:{sets:2,reps:8}},
    {name:"Sprint",kind:"sprint",prescription:{sets:2,distance:{value:20,unit:"m"}}},
    {name:"Split squat hold",kind:"isometric",prescription:{sets:1,hold:{value:30,unit:"sec"}}}
  ]}]};
  const queue = buildWorkoutExecutionQueue(plan);
  test("alternates paired A1/A2 sets before proceeding to next exercise", () =>
    queue.items.slice(0,4).map(x=>x.movementName+":"+x.setIndex).join("|")==="Squat:0|Row:0|Squat:1|Row:1");
  test("preserves per-exercise targets and unequal work types", () =>
    queue.items[4].measure==="distance" && queue.items[4].target.unit==="m" &&
    queue.items[6].measure==="duration" && queue.items[6].target.value===30);
  test("records typed actual results and completes the queue", () => {
    let state=startWorkoutExecution(queue,"2026-12-18T12:00:00Z");
    for (let i=0;i<queue.items.length;i++) {
      const item=queue.items[i];
      const unit=quantity(item.target)?.unit ?? null;
      state=recordWorkoutResult(queue,state,{value:item.measure==="reps"?5:(quantity(item.target)?.value ?? 1),unit},{recordedAt:"2026-12-18T12:01:00Z"});
    }
    return state.status==="completed" && state.entries.length===queue.items.length && state.entries[4].actual.unit==="m";
  });
  test("rejects mismatched units", () => {
    try { const state=startWorkoutExecution(queue,"2026-12-18T12:00:00Z"); recordWorkoutResult(queue,state,{value:20,unit:"ft"},{recordedAt:"2026-12-18T12:01:00Z"}); return false; } catch { return true; }
  });

  test("adapts the existing native-session candidate into the shared engine", () => {
    const native = {version:"bfit-native-session-candidate-v1",sourceSessionLabel:"AM",sourceContext:{week:1},movements:[
      {name:"Squat",kind:"strength",group:"A1",sourceMovement:{name:"Squat",kind:"strength",pairingGroup:"A1",prescription:{sets:2,reps:5}}},
      {name:"Row",kind:"strength",group:"A2",sourceMovement:{name:"Row",kind:"strength",pairingGroup:"A2",prescription:{sets:2,reps:8}}}
    ]};
    const adapted=createExecutionQueueFromNativeSession(native);
    return adapted.items.length===4 && adapted.items[0].movementName==="Squat" && adapted.items[1].movementName==="Row";
  });
  test("keeps execution and persistence authority disabled", () => !queue.executionAuthorized && !queue.persistenceAuthorized);
  return {passed:results.filter(x=>x.pass).length,failed:results.filter(x=>!x.pass).length,results};
}
