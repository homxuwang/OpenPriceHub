import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useLocale, useLocalePath } from '../i18n';

export default function Guides() {
  const zh = useLocale() === 'zh';
  const lp = useLocalePath();
  const tr = (a: string, b: string) => (zh ? a : b);

  useEffect(() => {
    document.title = `${tr('比价与成本计算指南', 'Pricing & Cost Guides')} | OpenPriceHub`;
  }, [zh]);

  const guides = [
    {
      id: 'image',
      badge: tr('AI 生图', 'AI Image'),
      title: tr('AI 生图：订阅 GPU 时长 vs 积分包 vs 按张 API', 'AI Image: GPU Subscriptions vs Credit Packs vs Per-Image API'),
      points: [
        tr('先固定同一模型、分辨率（如 1024×1024）和质量档位，再比较相同出图张数下的成本。', 'Lock the exact model, resolution (e.g., 1024×1024), and quality tier before comparing cost per image.'),
        tr('订阅制 GPU 时长（如 Fast Hours）并非固定张数，不能硬换算为固定单张价。', 'GPU-hour subscriptions (e.g., Fast Hours) do not guarantee fixed image counts and should not be guessed as fixed per-image prices.'),
        tr('积分包需核对是否可叠加、过期周期以及不同积分池是否隔离。', 'For credit packs, check stackability, expiration windows, and whether separate credit pools exist.'),
      ],
      toolsPath: '/tools?category=image',
      calcPath: '/calculator?type=image',
    },
    {
      id: 'video',
      badge: tr('AI 生视频', 'AI Video'),
      title: tr('AI 生视频：按秒计费、按条计费与分辨率倍率', 'AI Video: Per-Second, Per-Clip & Resolution Multipliers'),
      points: [
        tr('同是 5 秒视频，720p 与 1080p 的积分或现金消耗常相差 1.5–2 倍。', '720p vs 1080p often differs by 1.5x–2x in credit or cash cost for the same 5-second clip.'),
        tr('把“每秒单价”和“每条 5s/10s 报价”统一折算为你的实际总时长后再比较。', 'Normalize per-second rates and 5s/10s clip quotes to your actual target duration before comparing.'),
        tr('注意网页订阅积分与独立 API 计费通常分开结算，额度不可互通。', 'Web subscription credits and standalone API billing are usually billed separately and cannot be shared.'),
      ],
      toolsPath: '/tools?category=video',
      calcPath: '/calculator?type=video',
    },
    {
      id: 'voice',
      badge: tr('语音 / TTS', 'Voice / TTS'),
      title: tr('TTS 语音合成：字符数、分钟估算与免费额度陷阱', 'Voice & TTS: Character Counts, Minutes & Free Allowance Rules'),
      points: [
        tr('按字符计费与按分钟计费受语速和语言影响很大，默认不要用经验系数硬换算。', 'Character-based and minute-based tariffs vary widely by language and speech pace; avoid guessed conversions.'),
        tr('核对 SSML 标签、空格和标点是否计入字符数，以及免费额度是月度刷新还是一次性赠送。', 'Check whether SSML tags, spaces, and punctuation count as billable characters, and whether free quotas reset monthly or are one-time.'),
      ],
      toolsPath: '/tools?category=voice',
      calcPath: '/calculator?type=tts',
    },
    {
      id: 'music',
      badge: tr('音乐生成', 'AI Music'),
      title: tr('AI 音乐生成：单次生成出几首与商用版权边界', 'AI Music: Songs per Generation & Commercial Rights'),
      points: [
        tr('部分平台 1 次生成产出 2 首曲目（如 10 积分/次），比较单曲成本时要明确除以产出首数。', 'Some platforms produce 2 songs per generation; clarify whether a tariff is per generation or per song.'),
        tr('免费版通常禁止商用或限制无损下载，商业项目必须核对付费套餐条款。', 'Free tiers often prohibit commercial rights or downloads; verify paid-plan commercial terms before production use.'),
      ],
      toolsPath: '/tools?category=music',
      calcPath: '/calculator?type=music',
    },
    {
      id: 'llm-api',
      badge: 'LLM / API',
      title: tr('LLM API：输入、输出与缓存 Token 分开估算', 'LLM API: Separating Input, Output & Cached Tokens'),
      points: [
        tr('输出 Token 单价往往是输入的 3–5 倍，不能把输入/输出单价直接相加或简单求平均。', 'Output tokens often cost 3x–5x more than input tokens; never average or add unlike token prices together.'),
        tr('在计算器中按你的真实读写比例（如 1000 万输入 + 200 万输出 + 缓存命中）统一估算。', 'Use the calculator with your actual input/output/cached token mix to compute realistic monthly totals.'),
      ],
      toolsPath: '/tools?category=llm-api',
      calcPath: '/calculator?type=text',
    },
    {
      id: 'fx',
      badge: tr('汇率与整包', 'FX & Bundles'),
      title: tr('跨币种换算与年付预付款检查清单', 'Multi-Currency FX & Annual Commitment Checklist'),
      points: [
        tr('公开目录始终以原币种展示；需要跨币种比较时，在计算器内使用已同步的参考汇率或明确填写手动汇率。', 'The catalog always displays original currencies; use synchronized reference FX or explicit manual rates inside the calculator.'),
        tr('年付折合月价更低，但实际需一次性预付全年金额，预算评估应同时查看预付总额。', 'Annual plans show a lower monthly equivalent but require full upfront payment—always verify total upfront spend.'),
      ],
      toolsPath: '/websites',
      calcPath: '/calculator',
    },
  ];

  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <span className="eyebrow">// {tr('比价指南', 'PRICING GUIDES')}</span>
        <h1 className="font-display text-3xl font-bold text-ink">
          {tr('AI 工具比价与成本核算指南', 'AI Tool Pricing & Cost Comparison Guides')}
        </h1>
        <p className="max-w-3xl text-ink-2">
          {tr(
            '在比较 AI 工具套餐之前，先确认计价单位、额度周期、参数倍率与商用限制，避免被“看起来更便宜”的表面单价误导。',
            'Before comparing AI plans, verify billing units, quota resets, quality multipliers, and commercial rights so headline prices do not mislead your budget.',
          )}
        </p>
      </header>

      <div className="grid gap-5 md:grid-cols-2">
        {guides.map((g) => (
          <article key={g.id} className="card flex flex-col justify-between p-5 space-y-4">
            <div className="space-y-3">
              <span className="inline-block rounded bg-primary-50 px-2.5 py-0.5 text-xs font-semibold text-primary-700">
                {g.badge}
              </span>
              <h2 className="font-display text-lg font-bold text-ink">{g.title}</h2>
              <ul className="list-disc space-y-2 pl-5 text-sm text-ink-2">
                {g.points.map((pt, idx) => (
                  <li key={idx}>{pt}</li>
                ))}
              </ul>
            </div>
            <div className="flex flex-wrap gap-3 border-t border-line-2 pt-3 text-sm font-medium">
              <Link to={lp(g.calcPath)} className="text-primary hover:underline">
                {tr('按我的用量试算', 'Estimate my usage')} →
              </Link>
              <Link to={lp(g.toolsPath)} className="text-ink-2 hover:text-primary">
                {tr('查看相关目录', 'Browse category')}
              </Link>
            </div>
          </article>
        ))}
      </div>

      <section className="card flex flex-col items-start justify-between gap-4 p-6 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-lg font-bold text-ink">
            {tr('了解我们的核验标准与数据原则', 'Read our verification and comparison methodology')}
          </h2>
          <p className="mt-1 text-sm text-ink-2">
            {tr(
              '查看过期策略、来源要求、域名验证边界与历史不可篡改机制。',
              'Learn about freshness windows, source links, DNS ownership boundaries, and append-only price history.',
            )}
          </p>
        </div>
        <Link to={lp('/about')} className="btn-secondary flex-none">
          {tr('查看关于与方法', 'View methodology')} →
        </Link>
      </section>
    </div>
  );
}
