import assert from "node:assert/strict";
import {decideWelcome} from "./welcome-policy.mjs";
const base={"event":"foreground","enabled":true,"ready":true,"protectedTask":false,"directDestination":false,"firstVisit":false,"nowMs":7200000,"lastExitMs":3600000,"localDay":"2026-12-23","lastExitDay":"2026-12-23"};
const cases=[
  [
    "exact hour",
    {},
    true,
    "inactive-hour"
  ],
  [
    "below hour",
    {
      "lastExitMs": 3600001
    },
    false,
    "brief-return"
  ],
  [
    "above hour",
    {
      "lastExitMs": 3599999
    },
    true,
    "inactive-hour"
  ],
  [
    "short switch",
    {
      "lastExitMs": 7199999
    },
    false,
    "brief-return"
  ],
  [
    "new day long",
    {
      "lastExitDay": "2026-12-22"
    },
    true,
    "new-day"
  ],
  [
    "midnight short",
    {
      "lastExitDay": "2026-12-22",
      "lastExitMs": 7199999
    },
    false,
    "brief-return"
  ],
  [
    "first visit",
    {
      "event": "cold-launch",
      "firstVisit": true,
      "lastExitMs": null,
      "lastExitDay": null
    },
    true,
    "first-visit"
  ],
  [
    "first visit foreground",
    {
      "firstVisit": true,
      "lastExitMs": null,
      "lastExitDay": null
    },
    false,
    "invalid-continuity"
  ],
  [
    "first visit contradictory",
    {
      "event": "cold-launch",
      "firstVisit": true
    },
    false,
    "invalid-continuity"
  ],
  [
    "sign in",
    {
      "event": "completed-sign-in"
    },
    true,
    "sign-in"
  ],
  [
    "manual",
    {
      "event": "manual"
    },
    true,
    "manual"
  ],
  [
    "reload",
    {
      "event": "reload"
    },
    false,
    "non-entry-event"
  ],
  [
    "history",
    {
      "event": "history"
    },
    false,
    "non-entry-event"
  ],
  [
    "internal",
    {
      "event": "navigate"
    },
    false,
    "non-entry-event"
  ],
  [
    "disabled",
    {
      "enabled": false
    },
    false,
    "disabled-or-unknown-preference"
  ],
  [
    "unknown preference",
    {
      "enabled": "__undefined__"
    },
    false,
    "disabled-or-unknown-preference"
  ],
  [
    "active task",
    {
      "protectedTask": true
    },
    false,
    "protected-or-unknown-context"
  ],
  [
    "unknown draft",
    {
      "protectedTask": "__undefined__"
    },
    false,
    "protected-or-unknown-context"
  ],
  [
    "direct link",
    {
      "directDestination": true
    },
    false,
    "protected-or-unknown-context"
  ],
  [
    "unknown link",
    {
      "directDestination": "__undefined__"
    },
    false,
    "protected-or-unknown-context"
  ],
  [
    "unready",
    {
      "ready": false
    },
    false,
    "protected-or-unknown-context"
  ],
  [
    "sign-in with task",
    {
      "event": "completed-sign-in",
      "protectedTask": true
    },
    false,
    "protected-or-unknown-context"
  ],
  [
    "manual protected",
    {
      "event": "manual",
      "protectedTask": true
    },
    false,
    "protected-or-unknown-context"
  ],
  [
    "future exit",
    {
      "lastExitMs": 7200001
    },
    false,
    "invalid-continuity"
  ],
  [
    "missing exit",
    {
      "lastExitMs": null
    },
    false,
    "invalid-continuity"
  ],
  [
    "negative exit",
    {
      "lastExitMs": -1
    },
    false,
    "invalid-continuity"
  ],
  [
    "NaN clock",
    {
      "nowMs": "__NaN__"
    },
    false,
    "invalid-clock"
  ],
  [
    "fractional clock",
    {
      "nowMs": 7200000.1
    },
    false,
    "invalid-clock"
  ],
  [
    "missing day",
    {
      "localDay": null
    },
    false,
    "invalid-clock"
  ],
  [
    "bad exit day",
    {
      "lastExitDay": "yesterday"
    },
    false,
    "invalid-continuity"
  ],
  [
    "string clock",
    {
      "nowMs": "7200000"
    },
    false,
    "invalid-clock"
  ],
  [
    "unknown event",
    {
      "event": "restore"
    },
    false,
    "non-entry-event"
  ],
  [
    "cold returning",
    {
      "event": "cold-launch"
    },
    true,
    "inactive-hour"
  ],
  [
    "zero elapsed",
    {
      "lastExitMs": 7200000
    },
    false,
    "brief-return"
  ]
];
let passed=0;
for(const [name,patch,show,reason] of cases){for(const k of Object.keys(patch)){if(patch[k]==="__undefined__")patch[k]=undefined;else if(patch[k]==="__NaN__")patch[k]=NaN;}const input=Object.freeze({...base,...patch});assert.deepEqual(decideWelcome(input),{show,reason},name);passed++;}
for(const input of [null,undefined,[],1,""]){assert.deepEqual(decideWelcome(input),{show:false,reason:"invalid-context"});passed++;}
console.log(passed+" welcome policy cases passed");
