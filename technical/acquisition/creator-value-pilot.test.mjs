// Synthetic aggregate evaluation contract only. No live telemetry or app integration.
import assert from 'node:assert/strict';
import test from 'node:test';

const count = n => Number.isSafeInteger(n) && n >= 0;
const sources = new Set(['creator','organic','direct','unknown']);
function ratio(n,d) { return d === 0 ? null : n / d; }
function assess(row) {
  if (!sources.has(row.source)) throw Error('unknown source category');
  const pairs = [
    ['activated','acquired'], ['d7Return','d7Eligible'],
    ['d30Return','d30Eligible'], ['paidStarts','paidEligible'],
    ['firstRenewals','renewalDue'], ['functionalUsers','functionalEligible'],
    ['referrers','referralEligible'], ['supportMotives','surveyResponses'],
  ];
  if (row.complete !== true) return { status:'hold', reason:'incomplete coverage' };
  if (row.comparable !== true) return { status:'hold', reason:'noncomparable window' };
  if (row.mature !== true) return { status:'hold', reason:'immature cohort' };
  if (row.giftsExcluded !== true) return { status:'hold', reason:'gift/test contamination' };
  for (const [n,d] of pairs) {
    if (!count(row[n]) || !count(row[d]) || row[n] > row[d]) throw Error('invalid numerator/denominator: '+n);
  }
  for (const key of ['d7Eligible','d30Eligible','paidEligible','referralEligible']) {
    if (row[key] > row.activated) throw Error('eligible cohort exceeds activated');
  }
  if (!Number.isFinite(row.supportMinutes) || row.supportMinutes < 0) throw Error('invalid support time');
  return {status:'descriptive-only', source:row.source,
    activation:ratio(row.activated,row.acquired),
    d7:ratio(row.d7Return,row.d7Eligible), d30:ratio(row.d30Return,row.d30Eligible),
    paidAdoption:ratio(row.paidStarts,row.paidEligible), renewal:ratio(row.firstRenewals,row.renewalDue),
    functionalUse:ratio(row.functionalUsers,row.functionalEligible), referrals:ratio(row.referrers,row.referralEligible),
    supporterSurveyShare:ratio(row.supportMotives,row.surveyResponses),
    supportMinutesPer100Activated:row.activated ? 100*row.supportMinutes/row.activated : null,
    priceAction:'none', spendAction:'none'};
}
function discountDelta(priceCents, subscriptionCents, discountBasisPoints, incremental) {
  if (![priceCents,subscriptionCents,discountBasisPoints].every(count) || discountBasisPoints > 10000 || typeof incremental !== 'boolean') throw Error('invalid discount inputs');
  return (incremental ? subscriptionCents : 0) - Math.round(priceCents*discountBasisPoints/10000);
}
const row = {source:'organic',complete:true,comparable:true,mature:true,giftsExcluded:true,acquired:100,activated:60,d7Eligible:60,d7Return:30,d30Eligible:50,d30Return:20,paidEligible:60,paidStarts:6,renewalDue:5,firstRenewals:4,functionalEligible:6,functionalUsers:4,referralEligible:60,referrers:12,surveyResponses:4,supportMotives:1,supportMinutes:30};
test('descriptive rates use their own denominators; no automatic pricing',()=>{const a=assess(row);assert.equal(a.activation,.6);assert.equal(a.d7,.5);assert.equal(a.d30,.4);assert.equal(a.paidAdoption,.1);assert.equal(a.renewal,.8);assert.equal(a.functionalUse,4/6);assert.equal(a.referrals,.2);assert.equal(a.supporterSurveyShare,.25);assert.equal(a.supportMinutesPer100Activated,50);assert.equal(a.priceAction,'none');assert.equal(a.spendAction,'none');});
test('unknown channel stays unknown',()=>assert.equal(assess({...row,source:'unknown'}).source,'unknown'));
test('source does not alter inferred motivations',()=>assert.equal(assess({...row,source:'creator'}).supporterSurveyShare,assess(row).supporterSurveyShare));
for (const key of ['complete','comparable','mature','giftsExcluded']) test('hold when '+key+' is false or absent',()=>{assert.equal(assess({...row,[key]:false}).status,'hold');assert.equal(assess({...row,[key]:undefined}).status,'hold');});
test('empty denominator is unknown, not zero conversion',()=>{const a=assess({...row,renewalDue:0,firstRenewals:0,surveyResponses:0,supportMotives:0});assert.equal(a.renewal,null);assert.equal(a.supporterSurveyShare,null);});
test('observed zero numerator with nonzero denominator is zero',()=>assert.equal(assess({...row,paidStarts:0}).paidAdoption,0));
test('invalid counts fail closed',()=>{for(const value of [undefined,-1,NaN,1.5,61]) assert.throws(()=>assess({...row,paidStarts:value}));assert.throws(()=>assess({...row,paidEligible:61}));assert.throws(()=>assess({...row,source:'unverified-creator'}));});
test('free referrals do not require paid adoption',()=>assert.equal(assess({...row,paidStarts:0}).referrals,.2));
test('subscription revenue cannot offset existing member discount twice',()=>{assert.equal(discountDelta(24900,499,1000,true),-1991);assert.equal(discountDelta(24900,499,1000,false),-2490);assert.equal(discountDelta(4990,499,1000,true),0);assert.equal(discountDelta(3500,499,1000,true),149);assert.throws(()=>discountDelta(3500,499,11000,true));});
