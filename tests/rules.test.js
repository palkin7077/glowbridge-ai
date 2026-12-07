// Unit tests for the business rules. Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildRules, screen, runTestCases, landedCost, groupBlockers, derivePartnerFit } from '../src/lib/rules.js';

const data = JSON.parse(readFileSync(new URL('../src/data/glowbridge_data.json', import.meta.url)));

test('all compliance test cases from the shared database pass (TC001–TC003)', () => {
  const results = runTestCases(data.testCases);
  assert.equal(results.length, 3);
  for (const r of results) assert.ok(r.pass, `${r.id}: expected ${r.expected}, got ${r.actual}`);
});

test('salicylic acid: 1% within, 3% exceeds, missing needs information', () => {
  const rule = buildRules(data.testCases).ING008;
  assert.equal(rule.limit, 2);
  assert.equal(screen(rule, 1).status, 'WITHIN_LIMIT');
  assert.equal(screen(rule, 2).status, 'WITHIN_LIMIT'); // the limit itself is allowed
  assert.equal(screen(rule, 3).status, 'EXCEEDS_LIMIT');
  assert.equal(screen(rule, null).status, 'NEEDS_INFORMATION');
  assert.equal(screen(rule, '').status, 'NEEDS_INFORMATION');
});

test('an ingredient with no rule is never marked compliant', () => {
  assert.equal(screen(undefined, 0.5).status, 'NO_RULE');
});

test('landed cost and margin for MG001 at default assumptions', () => {
  const r = landedCost({ costCad: 6, weightG: 190, freightCadPerKg: 12, fx: 0.54, dutyPct: 0, complianceGbp: 0.4, distributorPct: 25, retailerPct: 40, rrpGbp: 15 });
  assert.equal(r.landed.toFixed(2), '4.87');
  assert.equal(r.toDistributor.toFixed(2), '5.63');
  assert.equal(r.margin.toFixed(2), '0.75');
  assert.equal(r.vat.toFixed(2), '2.50');
});

test('blocker digest groups open tasks by decision and ignores done tasks', () => {
  const g = groupBlockers([
    { title: 'a', status: 'todo', waitingOn: 'Price sign-off' },
    { title: 'b', status: 'doing', waitingOn: 'Price sign-off ' },
    { title: 'c', status: 'done', waitingOn: 'Price sign-off' },
    { title: 'd', status: 'todo', waitingOn: '' },
  ]);
  assert.equal(g.length, 1);
  assert.equal(g[0][0], 'Price sign-off');
  assert.equal(g[0][1].length, 2);
});

test('derivePartnerFit derives fit from product, benchmarks, and partner status', () => {
  const mg001 = data.products.find((p) => p.product_id === 'MG001');
  const mg004 = data.products.find((p) => p.product_id === 'MG004');
  const boots = data.distributorRetailers.find((p) => p.partner_id === 'DR001');
  const distPlaceholder = data.distributorRetailers.find((p) => p.partner_id === 'DR005');

  const fit1 = derivePartnerFit(mg001, boots, data.competitors, data.testCases);
  assert.equal(fit1.status, 'MODERATE');
  assert.match(fit1.summary, /£15\.00/);

  const bootsWithPos = { ...boots, price_positioning: 'Observed £6.10–£28.00' };
  assert.equal(derivePartnerFit(mg001, bootsWithPos, data.competitors, data.testCases).status, 'STRONG');

  const fit4 = derivePartnerFit(mg004, bootsWithPos, data.competitors, data.testCases);
  assert.equal(fit4.status, 'CHALLENGE');
  assert.match(fit4.summary, /restricted-ingredient QA test cases/i);

  const fitPlaceholder = derivePartnerFit(mg001, distPlaceholder, data.competitors, data.testCases);
  assert.equal(fitPlaceholder.status, 'NOT_COLLECTED');
});
