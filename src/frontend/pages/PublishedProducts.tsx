import { useEffect, useMemo } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useUnified, CatalogStatus } from '../data/UnifiedProvider';
import { useLocale, useLocalePath } from '../i18n';
import { useCompare } from '../context/CompareContext';
import { formatUnifiedPlanLabel, parseCompareSlugs, type UnifiedCatalog, type UnifiedPlan, type UnifiedProduct } from '../../shared/unifiedCatalog';
import { UNIT_LABELS, type ManualUnit } from '../../shared/manualUnits';
import { ToolLogo } from '../components/ToolLogo';

type ViewMode = 'detail' | 'compare' | 'alternatives' | 'alternatives-index';

function relationshipLabel(rel: string, zh: boolean): string {
  if (rel === 'official') return zh ? '官方渠道' : 'Official channel';
  if (rel === 'third_party') return zh ? '第三方渠道' : 'Third-party channel';
  if (rel === 'independent') return zh ? '独立开发者' : 'Independent developer';
  return rel;
}

function categoryLabel(category: UnifiedProduct['category'], zh: boolean): string {
  const map: Record<UnifiedProduct['category'], [string, string]> = {
    image: ['AI 生图', 'AI Image'],
    video: ['AI 生视频', 'AI Video'],
    voice: ['语音 / TTS', 'Voice / TTS'],
    music: ['音乐生成', 'AI Music'],
    'llm-api': ['LLM / API', 'LLM / API'],
  };
  return zh ? map[category][0] : map[category][1];
}

function formatPlanHeadline(plan: UnifiedPlan, zh: boolean): string {
  const label = formatUnifiedPlanLabel(plan);
  if (label !== '—') return label;
  const amount = plan.amount ?? (zh ? '未知' : 'Unknown');
  return `${amount} ${plan.currency} / ${plan.billing}`;
}

export default function PublishedProducts({ mode }: { mode: ViewMode }) {
  const { catalog, loading, error } = useUnified();
  const locale = useLocale();
  const zh = locale === 'zh';
  const lp = useLocalePath();
  const { slug, pair } = useParams();
  const [params, setParams] = useSearchParams();
  const compare = useCompare();
  const t = (a: string, b: string) => (zh ? a : b);

  const base = useMemo(
    () => (slug ? catalog?.products.find((p) => p.slug === slug) ?? null : null),
    [catalog, slug],
  );

  const outgoingAlternatives = useMemo(() => {
    if (!catalog || !base) return [];
    return catalog.alternatives
      .filter((a) => a.originalId === base.id)
      .map((a) => ({
        ...a,
        product: catalog.products.find((p) => p.id === a.alternativeId) ?? null,
      }))
      .filter((a): a is { originalId: string; alternativeId: string; reason: string; product: UnifiedProduct } => !!a.product);
  }, [catalog, base]);

  const compareSlugs = useMemo(
    () => parseCompareSlugs(compare.slugs, params, pair),
    [compare.slugs, params, pair],
  );

  const selected = useMemo(() => {
    if (!catalog) return [];
    if (mode === 'detail') return base ? [base] : [];
    if (mode === 'alternatives') {
      return base ? [base, ...outgoingAlternatives.map((a) => a.product)] : [];
    }
    if (mode === 'compare') {
      const bySlug = new Map(catalog.products.map((p) => [p.slug, p]));
      return compareSlugs.map((s) => bySlug.get(s)).filter((p): p is UnifiedProduct => !!p);
    }
    return [];
  }, [catalog, mode, base, outgoingAlternatives, compareSlugs]);

  const pageTitle = useMemo(() => {
    if (mode === 'detail') return base ? `${base.name} | OpenPriceHub` : `${t('产品详情', 'Product details')} | OpenPriceHub`;
    if (mode === 'alternatives') {
      return base
        ? `${t(`${base.name} 的替代方案`, `Alternatives to ${base.name}`)} | OpenPriceHub`
        : `${t('有依据的替代方案', 'Documented alternatives')} | OpenPriceHub`;
    }
    if (mode === 'alternatives-index') return `${t('已核验平替目录', 'Documented AI alternatives')} | OpenPriceHub`;
    return selected.length === 2
      ? `${selected[0].name} vs ${selected[1].name} | OpenPriceHub`
      : `${t('产品与渠道比较', 'Product and channel comparison')} | OpenPriceHub`;
  }, [mode, base, selected, zh]);

  useEffect(() => {
    document.title = pageTitle;
  }, [pageTitle]);

  const updateCompareSelection = (nextSlugs: string[]) => {
    const unique = [...new Set(nextSlugs)].slice(0, 4);
    const next = new URLSearchParams(params);
    next.delete('tools');
    if (unique.length) next.set('products', unique.join(','));
    else next.delete('products');
    setParams(next, { replace: true });
  };

  const renderProductCard = (
    p: UnifiedProduct,
    cat: UnifiedCatalog,
    options?: { badge?: string; reason?: string; compareAgainst?: UnifiedProduct },
  ) => {
    const productOffers = cat.offers.filter((o) => o.productId === p.id);
    const inCompare = compare.has(p.slug);
    return (
      <article className="card space-y-4 p-5" key={p.id}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-start gap-3.5">
            <ToolLogo slug={p.slug} name={p.name} url={p.website} category={p.category} size="lg" />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-surface-2 px-2 py-0.5 text-xs font-medium text-ink-2">
                  {categoryLabel(p.category, zh)}
                </span>
                {options?.badge && (
                  <span className="rounded bg-primary-50 px-2 py-0.5 text-xs font-medium text-primary-700">
                    {options.badge}
                  </span>
                )}
              </div>
              <h2 className="font-display text-xl font-semibold text-ink">{p.name}</h2>
              <p className="text-sm text-ink-2">{zh ? p.descriptionZh || p.description : p.description}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => compare.toggle(p.slug)}
              aria-pressed={inCompare}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                inCompare
                  ? 'border-primary bg-primary text-white'
                  : 'border-line bg-surface text-ink-2 hover:border-primary-200 hover:text-primary'
              }`}
            >
              {inCompare ? t('✓ 已在对比栏', '✓ In compare') : t('+ 加入对比', '+ Compare')}
            </button>
            {mode === 'compare' && (
              <button
                type="button"
                onClick={() => updateCompareSelection(compareSlugs.filter((s) => s !== p.slug))}
                className="rounded-lg border border-line px-2.5 py-1.5 text-xs text-ink-2 hover:text-ink"
              >
                {t('移出', 'Remove')}
              </button>
            )}
          </div>
        </div>

        {options?.reason && (
          <div className="rounded-lg border border-primary-100 bg-primary-50/50 p-3 text-sm text-ink">
            <span className="font-semibold text-primary-700">{t('替代依据：', 'Documented rationale: ')}</span>
            {options.reason}
          </div>
        )}

        <div className="flex flex-wrap gap-3 text-sm font-medium text-primary">
          <a href={p.website} target="_blank" rel="noopener noreferrer" className="hover:underline">
            {t('访问网站', 'Visit website')} ↗
          </a>
          <Link to={lp('/tools/' + p.slug)} className="hover:underline">
            {t('详情', 'Details')}
          </Link>
          <Link to={lp('/alternatives/' + p.slug)} className="hover:underline">
            {t('替代方案', 'Alternatives')}
          </Link>
          {options?.compareAgainst && (
            <Link to={lp(`/compare/${options.compareAgainst.slug}-vs-${p.slug}`)} className="hover:underline">
              {t('直接对比', 'Compare side-by-side')} →
            </Link>
          )}
          <Link to={lp('/calculator')} className="hover:underline">
            {t('模型成本计算器', 'Model cost calculator')}
          </Link>
        </div>

        {productOffers.length === 0 ? (
          <p className="rounded-lg border border-line p-3 text-sm text-ink-2">
            {t('暂无已发布渠道报价。', 'No published channel offers yet.')}
          </p>
        ) : (
          <div className="space-y-3">
            {productOffers.map((o) => {
              const channel = cat.channels.find((c) => c.id === o.channelId);
              const mappedModel = o.modelId ? cat.models.find((m) => m.id === o.modelId) : null;
              const offerPlans = cat.plans.filter((plan) => plan.offerId === o.id);
              return (
                <section key={o.id} className="rounded-lg border border-line bg-surface-2/30 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-semibold text-ink">
                      {channel?.name || o.channelId}
                      <span className="ml-2 rounded bg-surface px-2 py-0.5 text-xs font-normal text-ink-2 border border-line">
                        {relationshipLabel(channel?.relationship || '', zh)}
                      </span>
                    </h3>
                    <span className="text-xs text-ink-2">
                      {mappedModel
                        ? `${t('标准模型', 'Canonical model')}: ${mappedModel.name}`
                        : t('尚未绑定标准模型；不作同模型成本排名', 'No canonical model mapping; excluded from same-model cost ranking')}
                    </span>
                  </div>

                  {offerPlans.map((plan) => (
                    <div key={plan.id} className="rounded-lg border border-line bg-surface p-3.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold text-ink">
                          {plan.name}{' '}
                          <span className="font-mono text-primary">· {formatPlanHeadline(plan, zh)}</span>
                        </p>
                        <div className="flex flex-wrap gap-1.5 text-xs">
                          <span
                            className={`rounded px-2 py-0.5 font-medium ${
                              plan.stale
                                ? 'bg-warn-soft text-warn'
                                : 'bg-success-soft text-success'
                            }`}
                          >
                            {plan.stale ? t('已过期（历史参考）', 'Stale (reference)') : t('有效期内', 'Within validity window')}
                          </span>
                          <span className="rounded bg-surface-2 px-2 py-0.5 text-ink-2">
                            {plan.precision === 'decimal-text'
                              ? t('精确文本报价', 'Exact decimal')
                              : t('目录快照', 'Legacy snapshot')}
                          </span>
                        </div>
                      </div>

                      {plan.pricingModels.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {plan.pricingModels.map((pm) => (
                            <span key={pm} className="rounded bg-surface-2 px-2 py-0.5 text-xs text-ink-2">
                              {pm}
                            </span>
                          ))}
                        </div>
                      )}

                      {plan.creditAmount !== null && (
                        <p className="text-xs text-ink-2">
                          {t('包含积分', 'Included credits')}: <span className="font-mono text-ink">{plan.creditAmount}</span>
                          {plan.creditPool ? ` · ${t('积分池', 'Pool')}: ${plan.creditPool}` : ''}
                          {plan.stackable !== null
                            ? ` · ${t('可叠加', 'Stackable')}: ${plan.stackable ? t('是', 'Yes') : t('否', 'No')}`
                            : ''}
                        </p>
                      )}

                      {plan.components.length > 0 && (
                        <div className="space-y-1 border-t border-line-2 pt-2">
                          {plan.components.map((c, i) => {
                            const unitText = UNIT_LABELS[locale][c.unit as ManualUnit] || c.unit;
                            return (
                              <p className="text-sm text-ink break-words" key={i}>
                                {c.modelName ? <span className="font-medium">{c.modelName} · </span> : null}
                                <span className="font-mono">
                                  {c.rate ?? t('未知', 'Unknown')} {plan.currency} / {unitText}
                                </span>
                                {c.creditsPerUnit !== null ? ` · ${c.creditsPerUnit} ${t('积分/单位', 'credits/unit')}` : ''}
                                {c.resolution ? ` · ${c.resolution}` : ''}
                                {c.quality ? ` · ${c.quality}` : ''}
                                {c.durationSeconds ? ` · ${c.durationSeconds}s` : ''}
                                {c.included !== null ? ` · ${t('免费计量', 'Included units')}: ${c.included}` : ''}
                                {c.overage !== null ? ` · ${t('超额', 'Overage')}: ${c.overage} ${plan.currency}` : ''}
                              </p>
                            );
                          })}
                        </div>
                      )}

                      {(plan.freeAllowance || plan.restrictions) && (
                        <p className="text-xs text-ink-2 whitespace-pre-wrap break-words">
                          {[plan.freeAllowance, plan.restrictions].filter(Boolean).join('\n')}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-2 pt-2 text-xs text-ink-2">
                        <span>
                          {t('核对时间', 'Verified')}: {plan.verifiedAt || '—'}
                        </span>
                        <a
                          className="font-medium text-primary hover:underline"
                          target="_blank"
                          rel="noopener noreferrer"
                          href={plan.sourceUrl}
                        >
                          {t('价格来源', 'Pricing source')} ↗
                        </a>
                      </div>
                    </div>
                  ))}
                </section>
              );
            })}
          </div>
        )}
      </article>
    );
  };

  if (mode === 'alternatives-index') {
    const grouped = catalog
      ? catalog.products
          .map((orig) => ({
            orig,
            alts: catalog.alternatives
              .filter((a) => a.originalId === orig.id)
              .map((a) => ({ ...a, target: catalog.products.find((p) => p.id === a.alternativeId) }))
              .filter((a): a is { originalId: string; alternativeId: string; reason: string; target: UnifiedProduct } => !!a.target),
          }))
          .filter((g) => g.alts.length > 0)
      : [];

    return (
      <div className="space-y-6">
        <CatalogStatus />
        <div>
          <span className="eyebrow">// {t('定向替代方案', 'DOCUMENTED ALTERNATIVES')}</span>
          <h1 className="mt-2 font-display text-3xl font-bold text-ink">
            {t('已核验平替目录', 'Documented AI alternatives')}
          </h1>
          <p className="mt-2 max-w-3xl text-sm text-ink-2">
            {t(
              '仅展示具备明确方向与功能依据的替代关系，不自动按最低价猜测或推导反向替代。',
              'Only directional alternatives with documented capability rationales are shown. Price alone never establishes equivalence.',
            )}
          </p>
        </div>

        {loading && !catalog && <p className="card p-6 text-sm text-ink-2">{t('加载已发布目录…', 'Loading published catalog…')}</p>}
        {!loading && grouped.length === 0 && (
          <div className="card p-6 space-y-3">
            <p className="text-sm text-ink-2">{t('当前目录尚未录入定向替代关系。', 'No documented alternative relationships in the current catalog.')}</p>
            <Link className="btn-secondary inline-flex" to={lp('/tools')}>
              {t('浏览工具库', 'Browse tools')} →
            </Link>
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          {grouped.map(({ orig, alts }) => (
            <section key={orig.id} className="card p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <ToolLogo slug={orig.slug} name={orig.name} url={orig.website} category={orig.category} size="sm" />
                  <h2 className="font-display text-lg font-bold text-ink truncate">
                    <Link to={lp('/alternatives/' + orig.slug)} className="hover:text-primary">
                      {t(`${orig.name} 的替代方案`, `Alternatives to ${orig.name}`)}
                    </Link>
                  </h2>
                </div>
                <span className="rounded bg-surface-2 px-2 py-0.5 text-xs text-ink-2 shrink-0">
                  {categoryLabel(orig.category, zh)}
                </span>
              </div>
              <ul className="space-y-2.5">
                {alts.map((a) => (
                  <li key={a.target.id} className="rounded-lg border border-line p-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link to={lp('/tools/' + a.target.slug)} className="flex items-center gap-2 font-semibold text-primary hover:underline">
                        <ToolLogo slug={a.target.slug} name={a.target.name} url={a.target.website} category={a.target.category} size="sm" />
                        <span>{a.target.name}</span>
                      </Link>
                      <Link to={lp(`/compare/${orig.slug}-vs-${a.target.slug}`)} className="text-xs font-medium text-ink-2 hover:text-primary">
                        {t('对比', 'Compare')} →
                      </Link>
                    </div>
                    <p className="mt-1 text-xs text-ink-2">{a.reason}</p>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    );
  }

  const missingProduct = !loading && !error && catalog && (mode === 'detail' || mode === 'alternatives') && !base;

  return (
    <div className="space-y-5">
      <CatalogStatus />

      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs text-ink-2">
        <Link to={lp('/')} className="hover:text-primary">{t('首页', 'Home')}</Link>
        <span>/</span>
        <Link to={lp('/tools')} className="hover:text-primary">{t('AI 工具库', 'AI Tools')}</Link>
        {base && (
          <>
            <span>/</span>
            <Link to={lp('/tools/' + base.slug)} className="hover:text-primary">{base.name}</Link>
          </>
        )}
        {mode === 'alternatives' && (
          <>
            <span>/</span>
            <span className="text-ink">{t('替代方案', 'Alternatives')}</span>
          </>
        )}
        {mode === 'compare' && (
          <>
            <span>/</span>
            <span className="text-ink">{t('产品比较', 'Compare')}</span>
          </>
        )}
      </nav>

      <header className="space-y-2">
        <h1 className="font-display text-3xl font-bold text-ink">
          {mode === 'detail'
            ? base?.name || t('产品详情', 'Product details')
            : mode === 'alternatives'
              ? base
                ? t(`${base.name} 的有依据替代方案`, `Documented alternatives to ${base.name}`)
                : t('有依据的替代方案', 'Documented alternatives')
              : t('产品与渠道比较', 'Product and channel comparison')}
        </h1>
        <p className="text-sm text-ink-2">
          {t(
            '统一读取已发布版本；不同单位、币种、套餐条件不能直接排名。过期价格只作历史参考。',
            'One published catalog version. Different units, currencies and terms cannot be ranked directly. Stale prices are historical reference only.',
          )}
        </p>
      </header>

      {mode === 'compare' && catalog && (
        <section className="card p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold text-ink">
              {t('选择要比较的已发布产品（最多 4 个）', 'Select published products to compare (up to 4)')}
            </span>
            {compareSlugs.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  compare.clear();
                  updateCompareSelection([]);
                }}
                className="text-xs font-medium text-ink-2 hover:text-ink"
              >
                {t('清空选择', 'Clear selection')}
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {catalog.products.map((p) => {
              const active = compareSlugs.includes(p.slug);
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={active}
                  disabled={!active && compareSlugs.length >= 4}
                  onClick={() =>
                    updateCompareSelection(
                      active ? compareSlugs.filter((s) => s !== p.slug) : [...compareSlugs, p.slug],
                    )
                  }
                  className={`chip ${active ? 'chip-active' : ''} disabled:opacity-40`}
                >
                  {p.name}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {loading && !catalog && (
        <div className="card p-6 text-sm text-ink-2" role="status">
          {t('正在加载已发布数据…', 'Loading published catalog data…')}
        </div>
      )}

      {missingProduct && (
        <div className="card p-6 space-y-3">
          <h2 className="font-display text-lg font-semibold text-ink">
            {t('未找到该已发布产品', 'Published product not found')}
          </h2>
          <p className="text-sm text-ink-2">
            {t(
              '该产品可能尚未通过审核发布，或链接地址不正确。',
              'This product may not be published yet, or the URL slug is invalid.',
            )}
          </p>
          <div className="flex flex-wrap gap-3">
            <Link className="btn-primary" to={lp('/tools')}>
              {t('返回工具库', 'Back to directory')}
            </Link>
            <Link className="btn-secondary" to={lp('/websites')}>
              {t('查看网站与渠道报价', 'View channel prices')}
            </Link>
          </div>
        </div>
      )}

      {!loading && mode === 'compare' && !selected.length && (
        <div className="card p-6 space-y-3">
          <p className="text-sm text-ink-2">
            {t('请在上方选择产品，或前往工具库点击 + 加入对比。', 'Select products above or use + in the catalog to start comparing.')}
          </p>
          <div className="flex flex-wrap gap-3">
            <Link className="btn-primary" to={lp('/tools')}>
              {t('请先在工具库选择产品', 'Select products in the catalog first')}
            </Link>
            <Link className="btn-secondary" to={lp('/calculator')}>
              {t('打开模型成本计算器', 'Open cost calculator')}
            </Link>
          </div>
        </div>
      )}

      {mode === 'compare' && catalog && selected.length >= 2 && (
        <section className="overflow-x-auto rounded-card border border-line bg-surface">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs font-semibold uppercase tracking-label text-ink-2">
                <th className="px-4 py-3">{t('对比维度', 'Dimension')}</th>
                {selected.map((p) => (
                  <th key={p.id} className="px-4 py-3 text-ink">
                    <Link to={lp('/tools/' + p.slug)} className="hover:text-primary">
                      {p.name}
                    </Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-line-2">
                <td className="px-4 py-3 font-medium text-ink-2">{t('分类', 'Category')}</td>
                {selected.map((p) => (
                  <td key={p.id} className="px-4 py-3">{categoryLabel(p.category, zh)}</td>
                ))}
              </tr>
              <tr className="border-b border-line-2">
                <td className="px-4 py-3 font-medium text-ink-2">{t('已发布渠道数', 'Published channels')}</td>
                {selected.map((p) => {
                  const offers = catalog.offers.filter((o) => o.productId === p.id);
                  const names = offers
                    .map((o) => catalog.channels.find((c) => c.id === o.channelId)?.name)
                    .filter(Boolean);
                  return (
                    <td key={p.id} className="px-4 py-3">
                      {offers.length} {names.length ? `(${names.join(', ')})` : ''}
                    </td>
                  );
                })}
              </tr>
              <tr className="border-b border-line-2">
                <td className="px-4 py-3 font-medium text-ink-2">{t('有效期内套餐', 'Current plans')}</td>
                {selected.map((p) => {
                  const offerIds = new Set(catalog.offers.filter((o) => o.productId === p.id).map((o) => o.id));
                  const plans = catalog.plans.filter((pl) => offerIds.has(pl.offerId));
                  const active = plans.filter((pl) => !pl.stale);
                  return (
                    <td key={p.id} className="px-4 py-3 font-mono text-xs">
                      {active.length
                        ? active.map((pl) => `${pl.name}: ${formatPlanHeadline(pl, zh)}`).join(' · ')
                        : plans.length
                          ? t('所有已记录报价均已过期', 'All recorded quotes are stale')
                          : '—'}
                    </td>
                  );
                })}
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium text-ink-2">{t('最近核对日期', 'Latest verified')}</td>
                {selected.map((p) => {
                  const offerIds = new Set(catalog.offers.filter((o) => o.productId === p.id).map((o) => o.id));
                  const latest = catalog.plans
                    .filter((pl) => offerIds.has(pl.offerId))
                    .map((pl) => pl.verifiedAt || '')
                    .filter(Boolean)
                    .sort()
                    .at(-1);
                  return (
                    <td key={p.id} className="px-4 py-3 font-mono text-xs text-ink-2">
                      {latest || '—'}
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </section>
      )}

      {mode === 'alternatives' && base && outgoingAlternatives.length === 0 && (
        <div className="card p-5 text-sm text-ink-2">
          {t(
            '暂时没有具备充分依据的替代关系，不自动按最低价猜测推荐。',
            'No sufficiently documented alternatives; price alone does not establish equivalence.',
          )}
        </div>
      )}

      {catalog && mode === 'detail' && base && (
        <>
          {renderProductCard(base, catalog)}
          <section className="card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-ink">
                {t('有依据的平替关系', 'Documented alternatives')} ({outgoingAlternatives.length})
              </h2>
              <Link to={lp('/alternatives/' + base.slug)} className="text-sm font-medium text-primary hover:underline">
                {t('查看完整平替页', 'View alternatives page')} →
              </Link>
            </div>
            {outgoingAlternatives.length === 0 ? (
              <p className="text-sm text-ink-2">
                {t(
                  '暂时没有针对该产品的已核验平替关系。',
                  'No verified alternative relationships recorded for this product yet.',
                )}
              </p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {outgoingAlternatives.map((alt) => (
                  <div key={alt.product.id} className="rounded-lg border border-line p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <Link to={lp('/tools/' + alt.product.slug)} className="font-semibold text-primary hover:underline">
                        {alt.product.name}
                      </Link>
                      <Link
                        to={lp(`/compare/${base.slug}-vs-${alt.product.slug}`)}
                        className="text-xs font-medium text-ink-2 hover:text-primary"
                      >
                        {t('直接对比', 'Compare')} →
                      </Link>
                    </div>
                    <p className="text-sm text-ink-2">{alt.reason}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {catalog && mode === 'alternatives' && base && (
        <div className="space-y-4">
          {renderProductCard(base, catalog, { badge: t('基准产品', 'Reference product') })}
          {outgoingAlternatives.map((alt) =>
            renderProductCard(alt.product, catalog, {
              badge: t('已记录平替', 'Documented alternative'),
              reason: alt.reason,
              compareAgainst: base,
            }),
          )}
        </div>
      )}

      {catalog && mode === 'compare' && selected.length > 0 && (
        <div className="space-y-4">
          {selected.map((p) => renderProductCard(p, catalog))}
        </div>
      )}

      {catalog && (
        <p className="break-all font-mono text-xs text-ink-2">Revision: {catalog.revision}</p>
      )}
    </div>
  );
}
