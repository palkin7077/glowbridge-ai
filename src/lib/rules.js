// Pure business rules for GlowBridge AI.
// No AI and no network: the same input always gives the same result,
// so these functions are unit-tested in tests/rules.test.js.

export const isNum = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));

/** Builds one concentration rule per ingredient from the Compliance_Test_Case table. */
export function buildRules(testCases) {
  const rules = {};
  for (const t of testCases) {
    if (!rules[t.ingredient_id]) {
      rules[t.ingredient_id] = {
        limit: Number(t.limit_pct_ww),
        scope: t.rule_scope,
        jur: t.jurisdiction,
        guide: t.guidance_source_id,
        legal: t.legal_source_id,
        product: t.product_id,
      };
    }
  }
  return rules;
}

/**
 * Screens one ingredient concentration against its rule.
 * Returns status NO_RULE | NEEDS_INFORMATION | EXCEEDS_LIMIT | WITHIN_LIMIT.
 * A missing value is never assumed to be compliant.
 */
export function screen(rule, value) {
  if (!rule) {
    return { status: 'NO_RULE', title: 'No GB limit on record', msg: 'The database holds no concentration rule for this ingredient yet. It stays "not assessed" until someone researches it.' };
  }
  if (!isNum(value)) {
    return { status: 'NEEDS_INFORMATION', rule, title: 'More information needed', msg: 'The concentration is missing. Enter it before screening; the checker will not assume a value or mark the product compliant.' };
  }
  const v = Number(value);
  if (v > rule.limit) {
    return { status: 'EXCEEDS_LIMIT', rule, v, title: `${v}% exceeds the ${rule.limit}% limit`, msg: 'Regulatory warning: revise the formula before launch. This test value has not been saved to the product record.' };
  }
  return { status: 'WITHIN_LIMIT', rule, v, title: `${v}% is within the ${rule.limit}% limit`, msg: 'Within the scoped concentration limit only. Other regulatory requirements remain unassessed.' };
}

/** Runs every test case and reports expected vs actual. */
export function runTestCases(testCases) {
  const rules = buildRules(testCases);
  return testCases.map((t) => {
    const actual = screen(rules[t.ingredient_id], t.input_concentration_pct_ww).status;
    return { id: t.test_case_id, expected: t.expected_status, actual, pass: actual === t.expected_status };
  });
}

/**
 * Landed cost and margin at the proposed retail price.
 * All money in GBP except costCad and freightCadPerKg. Percentages as whole numbers (25 = 25%).
 */
export function landedCost({ costCad, weightG, freightCadPerKg, fx, dutyPct, complianceGbp, distributorPct, retailerPct, rrpGbp }) {
  const pct = (x) => Math.min(Math.max(x, 0), 95) / 100;
  const goods = costCad * fx;
  const freight = (weightG / 1000) * freightCadPerKg * fx;
  const customsValue = goods + freight;
  const duty = customsValue * dutyPct / 100;
  const landed = customsValue + duty + complianceGbp;
  const exVat = rrpGbp / 1.2;
  const toRetailer = exVat * (1 - pct(retailerPct));
  const toDistributor = toRetailer * (1 - pct(distributorPct));
  const margin = toDistributor - landed;
  return {
    goods, freight, customsValue, duty, compliance: complianceGbp, landed,
    exVat, toRetailer, toDistributor, margin,
    marginPct: toDistributor > 0 ? margin / toDistributor : 0,
    vat: rrpGbp - exVat,
    importVat: (customsValue + duty) * 0.2,
  };
}

/** Groups open tasks by the decision they are waiting on, largest group first. */
export function groupBlockers(tasks) {
  const groups = {};
  for (const t of tasks) {
    if (t.status === 'done' || !t.waitingOn || !t.waitingOn.trim()) continue;
    const k = t.waitingOn.trim();
    (groups[k] = groups[k] || []).push(t);
  }
  return Object.entries(groups).sort((a, b) => b[1].length - a[1].length);
}
