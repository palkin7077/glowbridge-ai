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

/** Matches competitor benchmark rows belonging to a specific partner (e.g. boots.com listings for Boots UK). */
export function competitorsForPartner(partner, competitors = []) {
  if (!partner) return [];
  const hostTokens = (url) => {
    try {
      const h = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
      const base = h.split('.')[0].replace(/-uk$/, '');
      return base ? [h, base] : [h];
    } catch {
      return [];
    }
  };
  const nameTokens = String(partner.name || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4 && !['uk', 'shop', 'shops', 'retailer', 'retailers', 'wholesale', 'marketplace', 'distributor', 'distributors', 'not', 'yet', 'identified', 'named', 'independent'].includes(w));
  const partnerKeys = new Set([
    ...hostTokens(partner.source_url),
    ...(Array.isArray(partner.additional_source_urls) ? partner.additional_source_urls.flatMap(hostTokens) : []),
    ...nameTokens,
  ]);
  if (partnerKeys.size === 0) return [];
  return competitors.filter((c) => {
    const cmpHosts = hostTokens(c.source_url);
    return cmpHosts.some((h) => [...partnerKeys].some((k) => h === k || h.startsWith(`${k}.`) || h.includes(`${k}.`)));
  });
}

function parsePriceRange(text) {
  if (!text) return null;
  const nums = [...String(text).matchAll(/£\s*(\d+(?:\.\d+)?)/g)].map((m) => Number(m[1])).filter(Number.isFinite);
  if (nums.length === 0) return null;
  return { lo: Math.min(...nums), hi: Math.max(...nums) };
}

/**
 * Derives partner-product fit strictly per partner from that partner's database record,
 * any benchmark data belonging specifically to that partner, and product/test-case records.
 * Never leaks one partner's benchmarks to another or invents partner requirements.
 */
export function derivePartnerFit(product, partner, competitors = [], testCases = []) {
  if (!product || !partner) {
    return { status: 'UNKNOWN', label: 'Insufficient data', summary: 'Select a product and partner to assess fit.' };
  }
  if (partner.data_status === 'NOT_COLLECTED') {
    const note = partner.status_note ? ` (${partner.status_note})` : '';
    return {
      status: 'NOT_COLLECTED',
      label: 'Cannot assess yet',
      summary: `No price benchmark collected for ${partner.name}. Named partner details are not collected yet${note}, so fit for ${product.product_id} (${product.product_name}) cannot be assessed.`,
    };
  }

  const rrp = Number(product.rrp_gbp);
  const prodCmps = competitorsForPartner(partner, competitors.filter((c) => c.related_product_id === product.product_id));
  const prices = prodCmps.map((c) => Number(c.benchmark_price_gbp)).filter(Number.isFinite);
  const hasPartnerCmps = prices.length > 0;
  const parsedPos = parsePriceRange(partner.price_positioning);

  const parts = [];
  let status = 'MODERATE';
  let label = 'No price benchmark collected';

  const compareRange = (lo, hi, desc) => {
    if (rrp > hi) {
      status = 'CHALLENGE';
      label = `Priced above ${partner.name} benchmarks`;
      parts.push(`Proposed RRP (£${rrp.toFixed(2)}) sits above ${desc} (£${lo.toFixed(2)}–£${hi.toFixed(2)}).`);
    } else if (rrp < lo) {
      status = 'STRONG';
      label = `Priced below ${partner.name} benchmarks`;
      parts.push(`Proposed RRP (£${rrp.toFixed(2)}) sits below ${desc} (£${lo.toFixed(2)}–£${hi.toFixed(2)}).`);
    } else {
      status = 'STRONG';
      label = `Within ${partner.name} benchmarks`;
      parts.push(`Proposed RRP (£${rrp.toFixed(2)}) sits within ${desc} (£${lo.toFixed(2)}–£${hi.toFixed(2)}).`);
    }
  };

  if (partner.price_positioning && parsedPos && Number.isFinite(rrp)) {
    compareRange(parsedPos.lo, parsedPos.hi, `recorded ${partner.name} price positioning`);
  } else if (partner.price_positioning) {
    label = 'Partner price positioning recorded';
    parts.push(`Recorded price positioning for ${partner.name}: ${partner.price_positioning}. Proposed RRP for ${product.product_id} is £${Number.isFinite(rrp) ? rrp.toFixed(2) : 'unknown'}.`);
  } else if (hasPartnerCmps && Number.isFinite(rrp)) {
    const lo = Math.min(...prices);
    const hi = Math.max(...prices);
    const refs = [...new Set(prodCmps.map((c) => c.source_id).filter(Boolean))];
    const refText = refs.length ? ` (${refs.join(', ')})` : '';
    compareRange(lo, hi, `observed ${partner.name} ${product.category.toLowerCase()} listings${refText}`);
    parts.push(`Partner price_positioning field is null.`);
  } else {
    parts.push(`No price benchmark collected for ${partner.name}; cannot compare ${product.product_id} (${product.size_value} ${product.size_unit} ${product.category.toLowerCase()}, proposed RRP £${Number.isFinite(rrp) ? rrp.toFixed(2) : 'unknown'}) on price yet.`);
  }

  if (partner.product_fit) {
    parts.push(partner.product_fit);
  }

  if (partner.data_status === 'PENDING_VERIFICATION') {
    const note = partner.status_note ? ` — ${partner.status_note}` : '';
    parts.push(`Partner record is PENDING_VERIFICATION${note}.`);
  } else if (partner.contact_route) {
    parts.push(`Verified route on record: ${partner.contact_route}.`);
  }

  if (!partner.typical_requirements) {
    parts.push(`Partner-side requirements are not collected (null).`);
  }

  const prodTests = testCases.filter((t) => t.product_id === product.product_id);
  if (prodTests.length > 0) {
    parts.push(`${product.product_id} has restricted-ingredient QA test cases on record (not a compliance or safety sign-off).`);
  }

  return { status, label, summary: parts.join(' ') };
}

