import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLocale, useLocalePath } from '../i18n';
import { emptyWebsiteDraft, validateWebsiteDraft } from '../../shared/websiteSubmission';
import WebsiteEditor from '../websites/WebsiteEditor';
import { websiteApi, websiteRequestId } from '../websites/api';

export default function DeveloperSubmit() {
  const zh = useLocale() === 'zh';
  const lp = useLocalePath();
  const tr = (a: string, b: string) => (zh ? a : b);

  const [draft, setDraft] = useState(emptyWebsiteDraft);
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [company, setCompany] = useState('');
  const [requestId, setRequestId] = useState(() => websiteRequestId());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [received, setReceived] = useState('');

  useEffect(() => {
    document.title = `${tr('提交我的 AI 网站', 'Submit my AI website')} | OpenPriceHub`;
  }, [zh]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      validateWebsiteDraft(draft);
      setBusy(true);
      const result = await websiteApi<{ id: string }>('/submissions', {
        method: 'POST',
        body: JSON.stringify({ requestId, draft, contactEmail: email, consent, company }),
      });
      setReceived(result.id);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <header className="space-y-2">
        <span className="eyebrow">// DEVELOPER SUBMIT</span>
        <h1 className="font-display text-3xl font-bold text-ink">
          {tr('提交我的 AI 网站', 'Submit my AI website')}
        </h1>
        <p className="text-sm text-ink-2">
          {tr(
            '欢迎独立开发者、官方服务和第三方渠道提交。提交后进入审核，管理员核对并编辑价格后才会公开；提交不代表获得官方身份认证。联系邮箱仅用于管理审核，不公开展示。',
            'Independent developers, official services and third-party channels are welcome. An administrator reviews and edits prices before publication. Submission does not verify official ownership. Your email is private.',
          )}
        </p>
        <div className="flex flex-wrap gap-4 text-sm font-medium text-primary">
          <Link to={lp('/websites')} className="hover:underline">
            {tr('查看已审核的网站与价格', 'View reviewed websites and prices')}
          </Link>
          <Link to={lp('/account')} className="hover:underline">
            {tr('登录后管理自己的提交', 'Sign in to manage your submissions')}
          </Link>
        </div>
      </header>

      {received ? (
        <div className="card space-y-3 p-6" role="status">
          <h2 className="font-display text-xl font-semibold text-ink">
            {tr('已提交，等待审核', 'Received — awaiting review')}
          </h2>
          <p className="text-sm">
            {tr('提交编号', 'Submission ID')}: <code className="font-mono">{received}</code>
          </p>
          <p className="text-sm text-ink-2">
            {tr(
              '价格尚未公开，需由管理员核对后发布；请保留提交编号。若你已登录开发者账户，可在账户页验证域名后自助重新提交更新。',
              'Prices are not public until reviewed and published by an administrator. Keep this ID. If you were signed in, you can verify domain ownership in your account page to submit updates.',
            )}
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <button
              className="btn-secondary"
              onClick={() => {
                setReceived('');
                setDraft(emptyWebsiteDraft());
                setRequestId(websiteRequestId());
                setConsent(false);
              }}
            >
              {tr('再提交一个网站', 'Submit another website')}
            </button>
            <Link to={lp('/account')} className="btn-primary">
              {tr('前往开发者账户', 'Go to developer account')} →
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-5">
          <WebsiteEditor value={draft} onChange={setDraft} />
          <section className="card space-y-4 p-5">
            <label className="block">
              <span className="label">{tr('联系邮箱（仅管理员可见）', 'Contact email (administrator only)')}</span>
              <input
                required
                type="email"
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <div className="hidden" aria-hidden="true">
              <label>
                Company
                <input tabIndex={-1} autoComplete="off" value={company} onChange={(e) => setCompany(e.target.value)} />
              </label>
            </div>
            <label className="flex items-start gap-2 text-sm">
              <input
                required
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              {tr(
                '我有权提交以上内容，同意管理员编辑并公开网站信息和价格；邮箱不会公开。',
                'I may submit this information and consent to administrator edits and publication of website/pricing details. My email stays private.',
              )}
            </label>
          </section>
          {error && (
            <p role="alert" className="rounded-lg border border-warn p-3 text-sm break-words">
              {error}
            </p>
          )}
          <button className="btn-primary" disabled={busy}>
            {busy ? tr('提交中…', 'Submitting…') : tr('提交审核', 'Submit for review')}
          </button>
        </form>
      )}
    </div>
  );
}
