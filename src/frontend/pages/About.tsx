import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useLocale, useLocalePath } from '../i18n';

export default function About() {
  const zh = useLocale() === 'zh';
  const lp = useLocalePath();
  const tr = (a: string, b: string) => (zh ? a : b);

  useEffect(() => {
    document.title = `${tr('关于与核验方法', 'About & Methodology')} | OpenPriceHub`;
  }, [zh]);

  const principles = [
    {
      code: '01',
      title: tr('绝不混排不同计价维度', 'Never mix incompatible pricing units'),
      body: tr(
        '月付订阅、年付承诺、按张生图、按秒生视频、按字符语音与按百万 Token 的单价彼此独立。只有在相同类别和相同计量单位下，才会给出同维度对比。',
        'Monthly subscriptions, annual commitments, per-image, per-second video, per-character voice, and per-million token rates are kept separate. Costs are ranked only within matching units and conditions.',
      ),
    },
    {
      code: '02',
      title: tr('空值代表未知，免费必须显式为 0', 'Unknown is never treated as free'),
      body: tr(
        '当官方未公开单价、免费额度或积分换算比例时，系统明确显示“未知”，绝不用 0 补造，也不凭空估算字符转分钟或积分转次数。',
        'Missing prices, allowances, or credit conversion rules are displayed as Unknown—never coerced to 0 or estimated via guessed conversions.',
      ),
    },
    {
      code: '03',
      title: tr('渠道身份与域名验证分离', 'Clear channel identities and DNS boundaries'),
      body: tr(
        '官方渠道（official）、第三方渠道（third_party）和独立开发者产品（independent）由管理员审核标注。DNS TXT 记录仅证明域名控制权，不自动赋予官方身份或免审发布权。',
        'Official, third-party, and independent channels are explicitly labeled after review. DNS TXT verification proves domain control only and never bypasses price verification.',
      ),
    },
    {
      code: '04',
      title: tr('严格区分检查时间、核对时间与变更时间', 'Separate check, verification, and change timestamps'),
      body: tr(
        '页面抓取成功不等于价格核对通过，超过 7 天有效期的报价会标注“已过期”并从当前起价中排除；历史价格版本不可原地篡改。',
        'A successful HTTP check does not fabricate a price change. Quotes older than 7 days are flagged stale and excluded from current starting prices; published price history is append-only.',
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <header className="space-y-3">
        <span className="eyebrow">// OPENPRICEHUB · {tr('方法与原则', 'METHODOLOGY')}</span>
        <h1 className="font-display text-3xl font-bold text-ink">
          {tr('关于 OpenPriceHub 与价格核验方法', 'About OpenPriceHub & Verification Methodology')}
        </h1>
        <p className="max-w-3xl text-base text-ink-2">
          {tr(
            'OpenPriceHub 是一个面向 AI 创作者与独立开发者的开源 AI 工具价格对比与成本计算平台。我们专注可审计的价格事实、明确的适用条件以及基于实际工作量的成本计算。',
            'OpenPriceHub is an open-source AI tool price comparison and workload cost calculator for creators and independent developers. We focus on auditable pricing facts, explicit terms, and workload-based cost comparisons.',
          )}
        </p>
      </header>

      <section className="grid gap-4 md:grid-cols-2">
        {principles.map((p) => (
          <article key={p.code} className="card p-5 space-y-2">
            <span className="font-mono text-xs font-semibold text-primary">{p.code}</span>
            <h2 className="font-display text-lg font-semibold text-ink">{p.title}</h2>
            <p className="text-sm leading-relaxed text-ink-2">{p.body}</p>
          </article>
        ))}
      </section>

      <section className="card p-6 space-y-4">
        <h2 className="font-display text-xl font-bold text-ink">
          {tr('数据发布与开源架构', 'Publishing Workflow & Open Source')}
        </h2>
        <ul className="list-disc space-y-2 pl-5 text-sm text-ink-2">
          <li>
            {tr(
              '所有公开报价均来自官方定价页或经管理员核对发布的渠道提交，且保留来源链接与核对日期。',
              'All published quotes trace back to official pricing pages or administrator-reviewed channel submissions with source URLs and review dates.',
            )}
          </li>
          <li>
            {tr(
              '定时巡检任务仅监测页面变动或生成结构化候选，绝不自动覆盖线上报价；参考汇率同步自 Frankfurter 公开参考数据，可随时在计算器中切换为手动汇率。',
              'Scheduled checks only monitor page changes or create structured candidates—never auto-publishing prices. Reference exchange rates sync from Frankfurter and can be overridden manually in the calculator.',
            )}
          </li>
          <li>
            {tr(
              '不虚构质量评分或热度排名；推广或赞助位与自然成本排序完全隔离。',
              'No invented quality or popularity rankings; any sponsored slots are strictly isolated from objective cost sorting.',
            )}
          </li>
        </ul>

        <div className="flex flex-wrap gap-3 pt-2">
          <Link to={lp('/tools')} className="btn-primary">
            {tr('浏览已发布目录', 'Browse published catalog')} →
          </Link>
          <Link to={lp('/calculator')} className="btn-secondary">
            {tr('打开模型成本计算器', 'Open cost calculator')}
          </Link>
          <Link to={lp('/submit/website')} className="btn-secondary">
            {tr('提交网站与报价', 'Submit website & prices')}
          </Link>
          <a
            href="https://github.com/homxuwang/OpenPriceHub"
            target="_blank"
            rel="noopener noreferrer"
            className="btn-secondary"
          >
            GitHub ↗
          </a>
        </div>
      </section>
    </div>
  );
}
