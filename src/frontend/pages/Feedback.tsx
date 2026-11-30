import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLocale, useLocalePath } from '../i18n';

type FeedbackType = 'missing_vendor' | 'price_error' | 'feature_request' | 'other';

const DEFAULT_EMAIL = (import.meta.env.VITE_FEEDBACK_EMAIL as string | undefined)?.trim() || 'Dogepowerful@gmail.com';

const OPTIONS: { value: FeedbackType; zh: string; en: string; hintZh: string; hintEn: string }[] = [
  {
    value: 'missing_vendor',
    zh: '缺少官方渠道',
    en: 'Missing official channel',
    hintZh: '例如：希望补充某家 AI 厂商的官方定价页',
    hintEn: 'e.g. Request adding an official AI provider pricing page',
  },
  {
    value: 'price_error',
    zh: '价格纠错 / 变动',
    en: 'Price correction',
    hintZh: '例如：某模型已降价或套餐积分规则调整',
    hintEn: 'e.g. Official rate changed or credit rule updated',
  },
  {
    value: 'feature_request',
    zh: '功能建议',
    en: 'Feature request',
    hintZh: '例如：计算器新单位、对比维度、筛选条件等',
    hintEn: 'e.g. New calculator unit, filter, or comparison view',
  },
  {
    value: 'other',
    zh: '其他反馈',
    en: 'Other',
    hintZh: '任何体验问题、合作咨询或改进意见',
    hintEn: 'UX issues, partnership inquiries, or general feedback',
  },
];

export default function Feedback() {
  const locale = useLocale();
  const zh = locale === 'zh';
  const lp = useLocalePath();
  const t = (a: string, b: string) => (zh ? a : b);

  const [type, setType] = useState<FeedbackType>('missing_vendor');
  const [title, setTitle] = useState('');
  const [referenceUrl, setReferenceUrl] = useState('');
  const [message, setMessage] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState<{ id: string; emailStatus: string; fallbackEmail: string } | null>(null);

  useEffect(() => {
    document.title = `${t('意见反馈与渠道建议', 'Feedback & Channel Requests')} | OpenPriceHub`;
  }, [zh]);

  const activeOption = OPTIONS.find((o) => o.value === type) || OPTIONS[0];

  const mailtoHref = useMemo(() => {
    const typeLabel = zh ? activeOption.zh : activeOption.en;
    const subject = `[OpenPriceHub 反馈] [${typeLabel}] ${title.trim() || typeLabel}`;
    const bodyLines = [
      `${t('反馈类型', 'Category')}: ${typeLabel}`,
      title.trim() ? `${t('标题', 'Title')}: ${title.trim()}` : '',
      referenceUrl.trim() ? `${t('官方链接', 'Official URL')}: ${referenceUrl.trim()}` : '',
      contactEmail.trim() ? `${t('联系邮箱', 'Reply email')}: ${contactEmail.trim()}` : '',
      '',
      `${t('详细说明', 'Details')}:`,
      message.trim() || t('（请在此填写缺少的官方渠道、价格变动或功能建议）', '(Please describe the missing official channel, price change, or feature request)'),
    ].filter(Boolean);
    return `mailto:${DEFAULT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyLines.join('\n'))}`;
  }, [activeOption, title, referenceUrl, contactEmail, message, zh]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitted(null);

    if (title.trim().length < 2) {
      setError(t('请填写至少 2 个字的标题。', 'Please enter a title of at least 2 characters.'));
      return;
    }
    if (message.trim().length < 5) {
      setError(t('请填写至少 5 个字的详细说明。', 'Please enter details of at least 5 characters.'));
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type,
          title: title.trim(),
          referenceUrl: referenceUrl.trim(),
          message: message.trim(),
          contactEmail: contactEmail.trim(),
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || `HTTP ${res.status}`);
      }
      setSubmitted(json.data);
      setTitle('');
      setReferenceUrl('');
      setMessage('');
    } catch (err) {
      setError(
        err instanceof Error
          ? `${t('在线提交暂不可用：', 'Online submission unavailable: ')}${err.message} — ${t('你仍可点击下方「通过邮件发送」直接反馈。', 'You can still click "Send via Email" below.')}`
          : t('提交失败，请使用下方邮件反馈。', 'Submission failed; please use email feedback below.'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="space-y-2">
        <span className="inline-flex rounded-full bg-primary-50 px-3 py-1 text-xs font-semibold text-primary-700">
          {t('社区共建 · 官方渠道补充', 'Community · Channel Requests')}
        </span>
        <h1 className="font-display text-3xl font-bold text-ink">
          {t('意见反馈与官方渠道补充', 'Feedback & Official Channel Requests')}
        </h1>
        <p className="text-sm text-ink-2">
          {t(
            '发现缺少某家 AI 官方定价渠道、价格有更新，或想要新的比价功能？可以直接在线提交，或一键通过邮件反馈给我们。',
            'Spotted a missing official AI pricing channel, an outdated rate, or have a feature idea? Submit online or email us directly.',
          )}
        </p>
      </header>

      <section className="card p-6 space-y-5">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-ink">
              {t('反馈类型', 'Feedback category')}
            </label>
            <div className="grid gap-2 sm:grid-cols-2">
              {OPTIONS.map((opt) => {
                const active = opt.value === type;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setType(opt.value)}
                    aria-pressed={active}
                    className={`rounded-xl border p-3 text-left transition-colors ${
                      active
                        ? 'border-primary bg-primary-50/70 text-ink'
                        : 'border-line bg-surface hover:border-primary-200'
                    }`}
                  >
                    <div className="text-sm font-semibold">{zh ? opt.zh : opt.en}</div>
                    <div className="mt-0.5 text-xs text-ink-2">{zh ? opt.hintZh : opt.hintEn}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="fb-title" className="block text-sm font-semibold text-ink">
              {t('标题', 'Title')} <span className="text-danger">*</span>
            </label>
            <input
              id="fb-title"
              type="text"
              required
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                type === 'missing_vendor'
                  ? t('例如：建议补充 Kimi / 智谱 GLM 官方 API 定价', 'e.g. Add Perplexity / Cohere official API pricing')
                  : t('简要描述你的建议或发现的问题', 'Briefly describe your request or issue')
              }
              className="w-full rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="fb-url" className="block text-sm font-semibold text-ink">
              {t('官方定价页面链接（选填）', 'Official pricing URL (optional)')}
            </label>
            <input
              id="fb-url"
              type="url"
              value={referenceUrl}
              onChange={(e) => setReferenceUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="fb-message" className="block text-sm font-semibold text-ink">
              {t('详细说明', 'Details')} <span className="text-danger">*</span>
            </label>
            <textarea
              id="fb-message"
              required
              rows={5}
              maxLength={2000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={t(
                '请补充具体型号、计费方式、官网链接或你期望的功能细节…',
                'Include model names, billing units, official links, or feature details…',
              )}
              className="w-full rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="fb-email" className="block text-sm font-semibold text-ink">
              {t('你的联系邮箱（选填，方便同步处理结果）', 'Your email (optional, for follow-up)')}
            </label>
            <input
              id="fb-email"
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm text-ink focus:border-primary focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
              {error}
            </div>
          )}

          {submitted && (
            <div className="rounded-lg border border-success/30 bg-success-soft px-4 py-3 text-sm text-success space-y-1">
              <div className="font-semibold">
                {t('感谢反馈！我们已收到你的提交', 'Thank you! Your feedback has been recorded')}（ID: {submitted.id}）
              </div>
              <div className="text-xs">
                {submitted.emailStatus === 'sent'
                  ? t('已自动发送邮件通知站长处理。', 'An email notification has been sent to the site maintainer.')
                  : t(
                      '反馈已安全保存至后台队列，站长会在审核面板查看；如需加急也可直接点击右侧「通过邮件发送」。',
                      'Saved to the admin review queue. You can also click "Send via Email" for direct email contact.',
                    )}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button type="submit" disabled={submitting} className="btn-primary disabled:opacity-50">
              {submitting ? t('提交中…', 'Submitting…') : t('提交反馈', 'Submit feedback')}
            </button>
            <a href={mailtoHref} className="btn-secondary">
              ✉ {t('通过邮件发送反馈', 'Send via Email')}
            </a>
          </div>
        </form>
      </section>

      <section className="card p-5 flex flex-wrap items-center justify-between gap-4 bg-surface-2/40">
        <div className="space-y-1">
          <h2 className="font-display text-base font-semibold text-ink">
            {t('直接邮件联系', 'Direct email contact')}
          </h2>
          <p className="text-xs text-ink-2">
            {t('也可以直接发送邮件至 ', 'You can also email us directly at ')}
            <a href={mailtoHref} className="font-mono font-semibold text-primary hover:underline">
              {DEFAULT_EMAIL}
            </a>
            {t('；如果你是网站或模型服务方，欢迎使用自助入驻通道。', '; if you operate an AI platform, use the self-service listing flow.')}
          </p>
        </div>
        <Link to={lp('/submit/website')} className="text-sm font-medium text-primary hover:underline">
          {t('网站 / API 渠道入驻', 'Submit a website / channel')} →
        </Link>
      </section>
    </div>
  );
}
