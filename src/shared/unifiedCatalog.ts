import { emptyWebsitePlan, type WebsitePlan } from './websiteSubmission';
import type { Tool } from './types';
import type { Catalog } from './catalog/types';
import { decimalNumber } from './creditPurchase';
import { OFFICIAL_VENDOR_SEEDS } from './officialVendors';

export interface UnifiedProduct {
  id: string;
  slug: string;
  name: string;
  category: 'image' | 'video' | 'voice' | 'music' | 'llm-api';
  website: string;
  description: string;
  descriptionZh?: string;
  providerId: string | null;
  modelIds: string[];
}

export interface UnifiedPlan extends WebsitePlan {
  id: string;
  offerId: string;
  verifiedAt: string | null;
  stale: boolean;
  precision: 'decimal-text' | 'legacy-number';
  legacyConditions?: unknown;
}

export interface UnifiedCatalog {
  revision: string;
  storage: 'database' | 'static-preview';
  updatedAt?: string | null;
  products: UnifiedProduct[];
  providers: { id: string; name: string }[];
  models: { id: string; name: string; productId: string | null }[];
  channels: { id: string; name: string; website: string; relationship: string }[];
  offers: { id: string; productId: string; channelId: string; modelId: string | null; planIds: string[] }[];
  plans: UnifiedPlan[];
  alternatives: { originalId: string; alternativeId: string; reason: string }[];
}

const STATIC_UNIT_MAP: Record<string, string> = {
  image: 'per_image',
  second: 'per_second',
  video: 'per_video',
  characters: 'per_character',
  minute: 'per_minute',
  song: 'per_song',
  generation: 'per_generation',
  credit: 'per_credit',
};

const SHORT_UNIT_LABEL: Record<string, string> = {
  per_image: 'image',
  per_second: 'sec',
  per_video: 'video',
  per_character: 'char',
  per_minute: 'min',
  per_song: 'song',
  per_generation: 'gen',
  per_credit: 'credit',
  per_million_tokens: '1M tokens',
  per_1k_tokens: '1K tokens',
  per_request: 'req',
};

export function formatUnifiedPlanLabel(plan: UnifiedPlan): string {
  const firstRateComponent = plan.components.find((x) => x.rate !== null);
  const formatComponent = (c: { rate: string | null; unit: string }) => {
    const unit = SHORT_UNIT_LABEL[c.unit] || c.unit.replace(/^per_/, '').replace(/_/g, ' ');
    return `${c.rate} ${plan.currency} / ${unit}`;
  };

  if (plan.billing === 'usage') {
    if (firstRateComponent) return formatComponent(firstRateComponent);
    if (plan.amount !== null && plan.amount !== '0') return `${plan.amount} ${plan.currency} / usage`;
    return '—';
  }
  if (plan.amount !== null) {
    return `${plan.amount} ${plan.currency} / ${plan.billing}`;
  }
  if (firstRateComponent) {
    return formatComponent(firstRateComponent);
  }
  return '—';
}

function initialsForName(name: string): string {
  const words = name
    .replace(/\([^)]*\)/g, ' ')
    .trim()
    .split(/[\s/.-]+/)
    .filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return name.replace(/\s+/g, '').slice(0, 2).toUpperCase() || 'AI';
}

export function unifiedFromCatalog(c: Catalog): UnifiedCatalog {
  const result: UnifiedCatalog = {
    revision: `static-${c.updatedAt || 'snapshot'}`,
    storage: 'static-preview',
    updatedAt: c.updatedAt || null,
    products: [],
    providers: [],
    models: [],
    channels: [],
    offers: [],
    plans: [],
    alternatives: c.alternatives
      .filter((a) => a.status === 'verified')
      .map((a) => ({
        originalId: 'catalog:' + a.original,
        alternativeId: 'catalog:' + a.alternative,
        reason: a.reason,
      })),
  };

  for (const p of c.products) {
    const id = 'catalog:' + p.id;
    const channelId = 'official:' + p.id;
    const offerId = 'catalog-offer:' + p.id;
    if (!result.providers.some((x) => x.id === p.provider)) {
      result.providers.push({ id: p.provider, name: p.provider });
    }
    const modelIds = p.models.map((name, i) => {
      const mid = `catalog-model:${p.id}-model-${i}`;
      result.models.push({ id: mid, name, productId: id });
      return mid;
    });
    result.products.push({
      id,
      slug: p.slug,
      name: p.name,
      category: p.category,
      website: p.website,
      description: p.summary,
      descriptionZh: p.summaryZh,
      providerId: p.provider,
      modelIds,
    });
    result.channels.push({ id: channelId, name: p.provider, website: p.website, relationship: 'official' });

    const planIds: string[] = [];
    for (const plan of p.plans) {
      const planId = 'catalog-plan:' + plan.id;
      planIds.push(planId);
      result.plans.push({
        ...emptyWebsitePlan(),
        id: planId,
        offerId,
        name: plan.name,
        currency: plan.currency,
        amount: plan.amount === null ? null : String(plan.amount),
        billing: plan.billing === 'pay-as-you-go' ? 'usage' : plan.billing === 'package' ? 'package' : plan.billing,
        pricingModels: plan.pricingModels,
        sourceUrl: c.sources.find((s) => plan.sourceIds.includes(s.id))?.url || p.website,
        freeAllowance: plan.freeAllowance,
        restrictions: plan.limits.join('\n'),
        verifiedAt: plan.verifiedAt,
        stale: plan.status !== 'verified',
        precision: 'legacy-number',
        legacyConditions: plan,
        components: plan.components.map((x) => ({
          unit: STATIC_UNIT_MAP[x.unit] || x.unit,
          rate: x.rate === null ? null : decimalNumber(x.rate).div(decimalNumber(x.unitSize)).text(),
          included: x.included === null ? null : String(x.included),
          overage: null,
          creditsPerUnit: x.creditsPerUnit === null ? null : String(x.creditsPerUnit),
          modelName: x.model,
          resolution: x.resolution,
          quality: x.quality,
          durationSeconds: x.durations.length === 1 ? String(x.durations[0]) : null,
        })),
      });
    }
    result.offers.push({ id: offerId, productId: id, channelId, modelId: null, planIds });
  }

  for (const seed of OFFICIAL_VENDOR_SEEDS) {
    const productId =
      seed.productId && result.products.some((prod) => prod.id === 'catalog:' + seed.productId)
        ? 'catalog:' + seed.productId
        : 'listing:' + seed.id;
    const channelId = 'channel:' + seed.channelId;
    const offerId = 'listing-offer:' + seed.id;
    if (!result.products.some((prod) => prod.id === productId)) {
      result.products.push({
        id: productId,
        slug: 'channel-' + seed.id,
        name: seed.draft.name,
        category: seed.draft.category,
        website: seed.draft.website,
        description: seed.draft.description,
        descriptionZh: seed.descriptionZh,
        providerId: null,
        modelIds: [],
      });
    }
    result.channels.push({
      id: channelId,
      name: seed.draft.name,
      website: seed.draft.website,
      relationship: seed.draft.relationship,
    });
    const planIds: string[] = [];
    seed.draft.plans.forEach((plan, i) => {
      const planId = `listing-plan:${seed.versionId}:${i}`;
      planIds.push(planId);
      result.plans.push({
        ...plan,
        id: planId,
        offerId,
        verifiedAt: seed.verifiedAt,
        stale: false,
        precision: 'decimal-text',
      });
    });
    result.offers.push({ id: offerId, productId, channelId, modelId: null, planIds });
  }

  return result;
}

export interface UnifiedRepository {
  load(signal?: AbortSignal): Promise<UnifiedCatalog>;
}

export class UnifiedApiRepository implements UnifiedRepository {
  constructor(private readonly fetcher: typeof fetch = (...args) => globalThis.fetch(...args)) {}

  async load(signal?: AbortSignal): Promise<UnifiedCatalog> {
    const r = await this.fetcher('/api/unified/catalog', { signal, cache: 'no-store' });
    if (!r.ok) throw Error(`Catalog HTTP ${r.status}`);
    const b = await r.json();
    if (!b.success || !b.data || !Array.isArray(b.data.products) || !Array.isArray(b.data.plans)) {
      throw Error('Invalid unified catalog');
    }
    return b.data as UnifiedCatalog;
  }
}

export function parseCompareSlugs(
  compareSlugs: string[],
  searchParams: Pick<URLSearchParams, 'get'>,
  pairParam?: string,
): string[] {
  const fromPair = pairParam
    ? pairParam
        .split('-vs-')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  const fromProducts = (searchParams.get('products') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const fromTools = (searchParams.get('tools') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  // Explicit URL selection takes precedence over ambient compare bar when a pair or query param is supplied.
  const explicit = [...fromPair, ...fromProducts, ...fromTools];
  const combined = explicit.length > 0 ? explicit : compareSlugs;
  return [...new Set(combined)];
}

export function confidenceRank(confidence: Tool['confidence']): number {
  switch (confidence) {
    case 'official':
      return 0;
    case 'verified':
      return 1;
    case 'promotional':
    case 'regional':
    case 'user-submitted':
      return 2;
    case 'outdated':
      return 3;
    case 'pending':
      return 4;
    default:
      return 3;
  }
}

export function unifiedTools(c: UnifiedCatalog): Tool[] {
  const channelById = new Map(c.channels.map((ch) => [ch.id, ch]));
  const modelById = new Map(c.models.map((m) => [m.id, m]));

  return c.products
    .map((p): Tool => {
      const productOffers = c.offers.filter((o) => o.productId === p.id);
      const offerIds = new Set(productOffers.map((o) => o.id));
      const plans = c.plans.filter((x) => offerIds.has(x.offerId));
      const current = plans.filter((x) => !x.stale);

      const pickHeadlinePlan = (list: UnifiedPlan[]) =>
        list.find((x) => x.billing !== 'free' && formatUnifiedPlanLabel(x) !== '—') ||
        list.find((x) => formatUnifiedPlanLabel(x) !== '—') ||
        list[0];

      const headlinePlan = pickHeadlinePlan(current) || pickHeadlinePlan(plans);
      const label = headlinePlan ? formatUnifiedPlanLabel(headlinePlan) : '—';

      const modelSource = current.length ? current : plans;
      const pricingModels = [
        ...new Set(
          modelSource.flatMap((plan) =>
            plan.pricingModels.map((m) =>
              m === 'monthly' || m === 'annual'
                ? 'subscription'
                : m === 'credit-based'
                  ? 'credit'
                  : m === 'free'
                    ? 'free'
                    : 'usage',
            ),
          ),
        ),
      ] as Tool['pricingModel'][];

      const channels = productOffers.map((o) => channelById.get(o.channelId)?.name || '').filter(Boolean);
      const officialChannel = productOffers.some((o) => channelById.get(o.channelId)?.relationship === 'official');
      const channelCount = new Set(productOffers.map((o) => o.channelId)).size;
      const searchTerms = [
        ...p.modelIds.map((id) => modelById.get(id)?.name || '').filter(Boolean),
        ...channels,
      ];

      const dateSource = current.length ? current : plans;
      const lastUpdated =
        dateSource
          .map((x) => x.verifiedAt || '')
          .filter(Boolean)
          .sort()
          .at(-1) || '';

      const primaryPlan = headlinePlan || plans[0];

      return {
        pricingModels,
        searchTerms,
        officialChannel,
        channelCount,
        id: p.id,
        slug: p.slug,
        name: p.name,
        logoText: initialsForName(p.name),
        toolCategory: p.category,
        tagline: p.descriptionZh || p.description,
        taglineEn: p.description,
        url: p.website,
        pricingModel: primaryPlan?.pricingModels.includes('credit-based')
          ? 'credit'
          : primaryPlan?.billing === 'monthly' || primaryPlan?.billing === 'annual'
            ? 'subscription'
            : primaryPlan?.billing === 'free'
              ? 'free'
              : 'usage',
        fromPrice: null,
        fromCurrency: headlinePlan?.currency || primaryPlan?.currency || 'USD',
        priceDisplay: label,
        live: true,
        freePlan: current.some((x) => x.billing === 'free' && x.amount === '0'),
        commercialUse: 'unclear',
        watermark: 'unknown',
        regions: [],
        audiences: [],
        tags: [],
        bestFor: [],
        notIdealFor: [],
        confidence: current.length ? 'verified' : plans.length ? 'outdated' : 'pending',
        lastUpdated,
        plans: [],
        popularity: 0,
      };
    })
    .sort(
      (a, b) =>
        confidenceRank(a.confidence) - confidenceRank(b.confidence) ||
        b.lastUpdated.localeCompare(a.lastUpdated) ||
        a.name.localeCompare(b.name),
    );
}
