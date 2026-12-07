import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root));
const registry = JSON.parse(read('storefront/release.json'));
const hash = b => createHash('sha256').update(b).digest('hex');
function exact(record) {
  const b = read(record.path);
  assert.equal(b.length, record.bytes, 'Byte count mismatch');
  assert.equal(hash(b), record.sha256, 'SHA-256 mismatch');
  return b.toString('utf8');
}
assert.equal(registry.schema, 1);
assert.equal(registry.hosted_url, 'https://bfittraining.tiiny.site/');
assert.equal(registry.archive.classification, 'superseded_recovery_only');
const archived = exact(registry.archive);
assert.equal([...archived.matchAll(/data-interest-offer="/g)].length, 36);
if (registry.status === 'blocked') {
  assert.equal(registry.current, null);
  assert.ok(registry.blockers.length);
  assert.ok(!existsSync(new URL('storefront/current.html.txt', root)), 'Unregistered candidate');
  assert.ok(!process.argv.includes('--require-candidate'), 'Release blocked: no audited current candidate');
  console.log('Registry integrity passed; release remains BLOCKED.');
} else {
  assert.ok(['candidate','hosted_verified'].includes(registry.status));
  const c = registry.current;
  assert.equal(c.path, 'storefront/current.html.txt');
  const html = exact(c);
  assert.ok(/^<!doctype html>/i.test(html));
  assert.ok(!/(?:sk|rk)_(?:live|test)_[A-Za-z0-9]+/.test(html), 'Secret-like key');
  assert.ok(!/data-billing-option="[^"]+_(?:3m|6m)"|every [36] months|[Tt]hree- and six-month plans|[Ss]elf-directed plan ·/i.test(html), 'Superseded commercial copy');
  for (const id of ['terms','privacy']) assert.ok(html.includes('id="'+id+'"'), 'Missing '+id);
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length,'Duplicate ID');
  for (const m of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(m[1]), 'Unresolved anchor '+m[1]);
  const offers = [...html.matchAll(/<a\b[^>]*data-interest-offer="([^"]+)"[^>]*href="([^"]+)"[^>]*>/g)].map(m=>[m[1],m[2]]);
  const legacyKeys = [...archived.matchAll(/data-interest-offer="([^"]+)"/g)].map(m=>m[1]);
  assert.ok(c.offers.length>=legacyKeys.length,'Existing catalog may not be silently reduced');
  for (const key of legacyKeys) assert.ok(c.offers.some(o=>o.key===key),'Missing existing offer '+key);
  assert.equal(offers.length,c.offers.length,'Offer count');
  assert.equal([...html.matchAll(/data-interest-offer="/g)].length,offers.length,'Unparsed offer action');
  const paid = offers.filter(o=>o[1].startsWith('https://buy.stripe.com/')).map(o=>o[1]);
  assert.equal(new Set(paid).size,paid.length,'Duplicate checkout destination');
  assert.equal(new Set(offers.map(o=>o[0])).size,offers.length,'Duplicate offer');
  assert.equal(new Set(c.offers.map(o=>o.key)).size,c.offers.length,'Duplicate registry offer');
  for (const [key,url] of offers) {
    const expected=c.offers.find(o=>o.key===key);
    assert.ok(expected && Number.isInteger(expected.cents) && expected.cents>0,'Unregistered price/offer '+key);
    assert.equal(url,expected.href,'Route mismatch '+key);
    assert.ok(['checkout','inquiry','schedule_first'].includes(expected.route));
    if(expected.route==='checkout') assert.ok(/^https:\/\/buy\.stripe\.com\/[A-Za-z0-9_-]+$/.test(url),'Not live-format checkout');
    else assert.ok(/^(mailto:|https:\/\/(?:docs\.google\.com\/forms\/|forms\.gle\/))/.test(url),'Unexpected inquiry route');
    if(key.startsWith('coaching_')) assert.equal(expected.route,'inquiry');
  }
  for(const k of ['catalog','provider_routes','terms_privacy','fulfillment','browser_accessibility','language_safety','owner_approval']) assert.ok(typeof c.evidence?.[k]==='string'&&c.evidence[k].trim().length>0,'Missing evidence reference '+k);
  if(registry.status==='hosted_verified') assert.ok(c.hosted?.verified_at && c.hosted?.evidence && c.hosted?.candidate_sha256===c.sha256,'Missing hosted proof');
  console.log('Static candidate checks passed; referenced evidence must be independently reviewed.');
}
