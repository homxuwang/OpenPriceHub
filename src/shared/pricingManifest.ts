import { D } from './discovery/decimal';
import { validateWebsiteDraft, type WebsiteDraft, type WebsitePlan } from './websiteSubmission';

export const PRICING_MANIFEST_SPEC = 'openpricehub-pricing-v1' as const;
export const WELL_KNOWN_PRICING_PATH = '/.well-known/openpricehub-pricing.json' as const;

export interface OpenPriceHubPricingManifest {
  spec: typeof PRICING_MANIFEST_SPEC;
  schemaVersion: 1;
  updatedAt: string;
  website: WebsiteDraft;
}

export type CandidateRiskFlag =
  | 'price_drop_over_50pct'
  | 'price_spike_over_200pct'
  | 'price_to_zero'
  | 'plan_removed'
  | 'currency_changed'
  | 'unit_changed'
  | 'billing_changed';

export interface CandidatePlanDiff {
  planName: string;
  change: 'added' | 'removed' | 'modified';
  previousAmount?: string | null;
  nextAmount?: string | null;
  previousCurrency?: string;
  nextCurrency?: string;
  deltaPercent?: string | null;
  notes: string[];
}

export interface CandidateDiffSummary {
  addedPlans: number;
  removedPlans: number;
  modifiedPlans: number;
  changes: CandidatePlanDiff[];
  riskFlags: CandidateRiskFlag[];
  requiresManualElevation: boolean;
}

export function buildPricingManifest(draft: WebsiteDraft, updatedAt = new Date().toISOString()): OpenPriceHubPricingManifest {
  return {
    spec: PRICING_MANIFEST_SPEC,
    schemaVersion: 1,
    updatedAt,
    website: validateWebsiteDraft(draft),
  };
}

export function parsePricingManifest(input: unknown): WebsiteDraft {
  if (!input || typeof input !== 'object') {
    throw new Error('Invalid pricing manifest payload');
  }
  const obj = input as Record<string, unknown>;
  if (obj.spec !== undefined || obj.schemaVersion !== undefined) {
    if (obj.spec !== PRICING_MANIFEST_SPEC || obj.schemaVersion !== 1) {
      throw new Error(`Unsupported pricing manifest spec (expected ${PRICING_MANIFEST_SPEC} v1)`);
    }
    return validateWebsiteDraft(obj.website);
  }
  return validateWebsiteDraft(input);
}

function compareDecimalAmounts(
  prev: string | null,
  next: string | null,
  riskFlags: Set<CandidateRiskFlag>,
  notes: string[],
): string | null {
  if (prev === next) return null;
  if (prev !== null && next === '0') {
    const prevDec = D.parse(prev);
    if (prevDec.n > 0n) {
      riskFlags.add('price_to_zero');
      notes.push(`Price dropped from ${prev} to 0`);
      return '-100';
    }
  }
  if (prev === null || next === null) {
    notes.push(`Amount changed: ${prev ?? 'unknown'} → ${next ?? 'unknown'}`);
    return null;
  }
  const prevDec = D.parse(prev);
  const nextDec = D.parse(next);
  if (prevDec.n === 0n) {
    if (nextDec.n > 0n) notes.push(`Price changed from 0 to ${next}`);
    return null;
  }
  // Exact ratio: (next - prev) / prev * 100
  const halfPrev = prevDec.div(D.parse('2'));
  const triplePrev = prevDec.mul(D.parse('3'));
  if (nextDec.cmp(halfPrev) < 0) {
    riskFlags.add('price_drop_over_50pct');
  } else if (nextDec.cmp(triplePrev) > 0) {
    riskFlags.add('price_spike_over_200pct');
  }
  const pct = ((Number(next) - Number(prev)) / Number(prev)) * 100;
  const formatted = Number.isFinite(pct) ? pct.toFixed(1) : null;
  notes.push(`Amount changed: ${prev} → ${next}${formatted ? ` (${Number(formatted) > 0 ? '+' : ''}${formatted}%)` : ''}`);
  return formatted;
}

function planSignatureMap(plans: WebsitePlan[]): Map<string, WebsitePlan> {
  return new Map(plans.map((p) => [p.name.trim().toLowerCase(), p]));
}

export function computeCandidateDiff(current: WebsiteDraft, candidate: WebsiteDraft): CandidateDiffSummary {
  const prevMap = planSignatureMap(current.plans);
  const nextMap = planSignatureMap(candidate.plans);
  const riskFlags = new Set<CandidateRiskFlag>();
  const changes: CandidatePlanDiff[] = [];

  let addedPlans = 0;
  let removedPlans = 0;
  let modifiedPlans = 0;

  for (const [key, prev] of prevMap.entries()) {
    const next = nextMap.get(key);
    if (!next) {
      removedPlans += 1;
      riskFlags.add('plan_removed');
      changes.push({
        planName: prev.name,
        change: 'removed',
        previousAmount: prev.amount,
        previousCurrency: prev.currency,
        notes: ['Plan removed from candidate'],
      });
      continue;
    }

    const notes: string[] = [];
    if (prev.currency !== next.currency) {
      riskFlags.add('currency_changed');
      notes.push(`Currency changed: ${prev.currency} → ${next.currency}`);
    }
    if (prev.billing !== next.billing) {
      riskFlags.add('billing_changed');
      notes.push(`Billing cycle changed: ${prev.billing} → ${next.billing}`);
    }

    const deltaPercent = compareDecimalAmounts(prev.amount, next.amount, riskFlags, notes);

    const prevUnits = prev.components.map((c) => c.unit).sort().join(',');
    const nextUnits = next.components.map((c) => c.unit).sort().join(',');
    if (prevUnits !== nextUnits) {
      riskFlags.add('unit_changed');
      notes.push(`Component units changed: [${prevUnits || 'none'}] → [${nextUnits || 'none'}]`);
    }

    // Check per-component cash rate changes when matching unit + modelName.
    const prevCompMap = new Map(prev.components.map((c) => [`${c.unit}::${c.modelName.toLowerCase()}`, c]));
    for (const nc of next.components) {
      const pc = prevCompMap.get(`${nc.unit}::${nc.modelName.toLowerCase()}`);
      if (pc && pc.rate !== nc.rate) {
        compareDecimalAmounts(pc.rate, nc.rate, riskFlags, notes);
      }
    }

    if (notes.length > 0 || JSON.stringify(prev) !== JSON.stringify(next)) {
      modifiedPlans += 1;
      changes.push({
        planName: next.name,
        change: 'modified',
        previousAmount: prev.amount,
        nextAmount: next.amount,
        previousCurrency: prev.currency,
        nextCurrency: next.currency,
        deltaPercent,
        notes: notes.length ? notes : ['Plan metadata or terms updated'],
      });
    }
  }

  for (const [key, next] of nextMap.entries()) {
    if (!prevMap.has(key)) {
      addedPlans += 1;
      changes.push({
        planName: next.name,
        change: 'added',
        nextAmount: next.amount,
        nextCurrency: next.currency,
        notes: ['New plan added in candidate'],
      });
    }
  }

  const flags = [...riskFlags];
  return {
    addedPlans,
    removedPlans,
    modifiedPlans,
    changes,
    riskFlags: flags,
    requiresManualElevation: flags.length > 0,
  };
}
