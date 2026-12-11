import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const library=JSON.parse(readFileSync(new URL("./nutrition-habits.json",import.meta.url),"utf8"));
assert.equal(library.schema,1);assert.equal(library.status,"draft");assert.equal(library.habits.length,34);
const categories=new Set(["food-knowledge","eating-routine","variety","hydration","planning","training-food","reflection"]);
const ids=new Set();
for(const h of library.habits){
 assert.match(h.id,/^nutrition-[a-z0-9-]+$/);assert.ok(!ids.has(h.id));ids.add(h.id);
 assert.ok(categories.has(h.category));assert.equal(h.version,h.id==="nutrition-pack-meal"?3:2);assert.equal(h.reviewStatus,"draft");assert.equal(h.defaultReminder,false);assert.equal(h.reminderCategory,"nutrition");
 for(const key of ["categoryLabel","title","action","cue","easier","next","why"])assert.ok(typeof h[key]==="string"&&h[key].trim()===h[key]&&h[key].length>0&&h[key].length<=260,key+" "+h.id);
 const copy=[h.title,h.action,h.cue,h.easier,h.next,h.why].join(" ");
 assert.ok(!/\b(?:burn off|earn your food|cheat meal|detox|skip meals|fast for|calorie deficit|lose \d|drink \d|force yourself|bad food)\b/i.test(copy),h.id);
}
assert.equal(new Set(library.habits.map(h=>h.category)).size,7);
for(const key of ["scope","safety","practice"])assert.ok(typeof library.guidance[key]==="string"&&library.guidance[key].length>0);
console.log("34 nutrition templates passed structural/default checks; semantic review remains separate");
const support=JSON.parse(readFileSync(new URL("./supporting-habits.draft.json",import.meta.url),"utf8"));
assert.equal(support.status,"draft-disabled");assert.equal(support.habits.length,6);
const supportIds=new Set();
for(const h of support.habits){
 assert.match(h.id,/^support-[0-9]+$/);assert.ok(!supportIds.has(h.id));supportIds.add(h.id);
 assert.ok(["training","recovery","routine","reflection"].includes(h.reminderCategory));
 assert.equal(h.reviewStatus,"draft");assert.equal(h.defaultReminder,false);
 for(const key of ["title","action","why","cue","easier","next"])assert.ok(typeof h[key]==="string"&&h[key].trim()===h[key]&&h[key].length>0&&h[key].length<=260);
}
console.log("6 disabled supporting habits passed structural checks");
