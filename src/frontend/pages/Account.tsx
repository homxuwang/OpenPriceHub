import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLocale, useLocalePath } from '../i18n';
import type { WebsiteDraft } from '../../shared/websiteSubmission';
import WebsiteEditor from '../websites/WebsiteEditor';

export async function accountApi(path: string, method = 'GET', data?: unknown, key?: string) {
  const r = await fetch('/api/' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(key ? { 'X-Admin-Key': key } : {}) },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  const b = await r.json();
  if (!r.ok || !b.success) throw Error(b.error || 'Request failed');
  return b.data;
}

interface OwnSubmission {
  id: string;
  draft_json: string;
  status: string;
  version: number;
  admin_notes: string;
  updated_at?: string;
}

interface DomainClaim {
  hostname: string;
  token: string;
  verified_at: string | null;
  expires_at: string;
}

export default function Account() {
  const zh = useLocale() === 'zh';
  const lp = useLocalePath();
  const t = (a: string, b: string) => (zh ? a : b);

  const [user, setUser] = useState<{ id: string; role: string } | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [hostname, setHostname] = useState('');
  const [domains, setDomains] = useState<DomainClaim[]>([]);
  const [rows, setRows] = useState<OwnSubmission[]>([]);
  const [selected, setSelected] = useState<OwnSubmission | null>(null);
  const [draft, setDraft] = useState<WebsiteDraft | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = `${t('开发者账户', 'Developer account')} | OpenPriceHub`;
  }, [zh]);

  const load = async () => {
    const me = await accountApi('accounts/me');
    setUser(me.user);
    if (me.user) {
      const [d, s] = await Promise.all([
        accountApi('accounts/domains'),
        accountApi('accounts/submissions'),
      ]);
      setDomains(d.domains);
      setRows(s.submissions);
    }
  };

  useEffect(() => {
    void load().catch(() => {});
  }, []);

  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMessage('');
    try {
      await fn();
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const domainStatus = (d: DomainClaim) => {
    const expired = Date.parse(d.expires_at) <= Date.now();
    if (expired) return { label: t('已过期', 'Expired'), cls: 'bg-danger-soft text-danger' };
    if (d.verified_at) return { label: t('已验证', 'Verified'), cls: 'bg-success-soft text-success' };
    return { label: t('待验证', 'Pending'), cls: 'bg-warn-soft text-warn' };
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <header className="space-y-2">
        <span className="eyebrow">// ACCOUNT</span>
        <h1 className="font-display text-3xl font-bold text-ink">{t('开发者账户', 'Developer account')}</h1>
        <p className="text-sm text-ink-2">
          {t(
            '账户通过密码登录；邮箱尚未经过邮件验证。域名所有权单独验证，有效期 30 天。网站和价格修改仍需管理员批准。',
            'Password-based accounts; email ownership is not verified. Domain ownership is checked separately and expires after 30 days. Website and pricing changes still require administrator approval.',
          )}
        </p>
      </header>

      {message && (
        <p role="status" className="card break-words border-primary/30 bg-primary-50/40 p-4 text-sm text-ink">
          {message}
        </p>
      )}

      {!user ? (
        <form
          className="card space-y-4 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            void act(async () => {
              await accountApi('accounts/login', 'POST', { email, password });
              setPassword('');
              await load();
            });
          }}
        >
          <label className="block">
            <span className="label">Email</span>
            <input
              className="input"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label className="block">
            <span className="label">{t('密码（8位以上，含大小写字母、数字和特殊字符）', 'Password (8+ chars: upper, lower, digit, symbol)')}</span>
            <input
              className="input"
              type="password"
              minLength={12}
              maxLength={128}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <div className="flex flex-wrap gap-3">
            <button disabled={busy} className="btn-primary">
              {t('登录', 'Sign in')}
            </button>
            <button
              disabled={busy}
              type="button"
              className="btn-secondary"
              onClick={() =>
                void act(async () => {
                  await accountApi('accounts/register', 'POST', { email, password });
                  setPassword('');
                  setMessage(t('账户已创建，请登录。', 'Account created. Please sign in.'));
                })
              }
            >
              {t('注册开发者账户', 'Register developer')}
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="card flex flex-wrap items-center gap-3 p-4 text-sm">
            <span className="rounded bg-surface-2 px-2.5 py-1 font-mono text-xs text-ink">
              {user.role} · {user.id}
            </span>
            <button
              className="font-medium text-primary hover:underline"
              onClick={() =>
                void act(async () => {
                  await accountApi('accounts/logout', 'POST', {});
                  setUser(null);
                  setRows([]);
                  setDomains([]);
                  setSelected(null);
                  setDraft(null);
                })
              }
            >
              {t('退出', 'Sign out')}
            </button>
            <Link className="font-medium text-primary hover:underline" to={lp('/submit/website')}>
              {t('提交新网站', 'Submit website')}
            </Link>
            {['admin', 'reviewer', 'bootstrap'].includes(user.role) && (
              <>
                <Link className="font-medium text-primary hover:underline" to={lp('/admin')}>
                  {t('进入价格审核', 'Review prices')}
                </Link>
                {['admin', 'bootstrap'].includes(user.role) && (
                  <Link className="font-medium text-primary hover:underline" to={lp('/admin/operations')}>
                    {t('数据与账户管理', 'Data operations')}
                  </Link>
                )}
              </>
            )}
          </div>

          <section className="card space-y-4 p-5">
            <h2 className="font-display text-xl font-semibold text-ink">
              {t('域名所有权验证', 'Domain ownership')}
            </h2>
            <div className="flex flex-wrap items-end gap-3">
              <label className="min-w-0 flex-1">
                <span className="label">
                  {t('网站完整主机名（例如 www.example.com）', 'Exact website hostname (e.g. www.example.com)')}
                </span>
                <input
                  className="input"
                  value={hostname}
                  onChange={(e) => setHostname(e.target.value)}
                  placeholder="www.example.com"
                />
              </label>
              <button
                disabled={busy}
                className="btn-secondary"
                onClick={() =>
                  void act(async () => {
                    const d = await accountApi('accounts/domains', 'POST', { hostname });
                    setHostname('');
                    setMessage(`${d.type}: ${d.name} = ${d.value}`);
                    await load();
                  })
                }
              >
                {t('生成 DNS TXT 挑战', 'Generate DNS TXT challenge')}
              </button>
            </div>

            {domains.length === 0 ? (
              <p className="text-sm text-ink-2">
                {t('尚未生成域名验证记录。', 'No domain verification records yet.')}
              </p>
            ) : (
              <div className="space-y-3">
                {domains.map((d) => {
                  const status = domainStatus(d);
                  return (
                    <div key={d.hostname} className="rounded-lg border border-line p-3.5 text-sm space-y-2 break-all">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-mono font-medium text-ink">TXT · _openpricehub.{d.hostname}</p>
                        <span className={`rounded px-2 py-0.5 text-xs font-medium ${status.cls}`}>
                          {status.label}
                        </span>
                      </div>
                      <code className="block rounded bg-surface-2 px-2.5 py-1.5 text-xs text-ink">{d.token}</code>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-2">
                        <span>
                          {t('有效期', 'Expires')}: {d.expires_at}
                        </span>
                        <button
                          disabled={busy}
                          className="font-semibold text-primary hover:underline"
                          onClick={() =>
                            void act(async () => {
                              await accountApi('accounts/domains/verify', 'POST', { hostname: d.hostname });
                              await load();
                              setMessage(t('域名验证成功', 'Domain verified'));
                            })
                          }
                        >
                          {t('检查 DNS', 'Check DNS')}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <details className="card p-5">
            <summary className="cursor-pointer font-semibold text-ink">{t('修改密码', 'Change password')}</summary>
            <div className="mt-4 space-y-3">
              <label className="block">
                <span className="label">{t('当前密码', 'Current password')}</span>
                <input
                  className="input"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
              <label className="block">
                <span className="label">{t('新密码（8位以上，含大小写字母、数字和特殊字符）', 'New password (8+ chars: upper, lower, digit, symbol)')}</span>
                <input
                  className="input"
                  type="password"
                  minLength={12}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </label>
              <button
                disabled={busy}
                className="btn-secondary"
                onClick={() =>
                  void act(async () => {
                    await accountApi('accounts/password', 'POST', {
                      currentPassword: password,
                      newPassword,
                    });
                    setPassword('');
                    setNewPassword('');
                    setUser(null);
                    setMessage(t('密码已更新，请重新登录。', 'Password changed. Please sign in again.'));
                  })
                }
              >
                {t('更新密码并撤销会话', 'Change password and revoke sessions')}
              </button>
            </div>
          </details>

          <section className="space-y-3">
            <h2 className="font-display text-xl font-semibold text-ink">{t('我的提交', 'My submissions')}</h2>
            {rows.length === 0 ? (
              <p className="card p-5 text-sm text-ink-2">
                {t('当前账户下还没有绑定的提交记录。', 'No submissions linked to this account yet.')}
              </p>
            ) : (
              <div className="space-y-2">
                {rows.map((r) => {
                  const parsed = JSON.parse(r.draft_json) as WebsiteDraft;
                  return (
                    <button
                      key={r.id}
                      className={`card block w-full p-4 text-left transition-colors ${
                        selected?.id === r.id ? 'border-primary' : ''
                      }`}
                      onClick={() => {
                        setSelected(r);
                        setDraft(parsed);
                      }}
                    >
                      <span className="font-semibold text-ink">{parsed.name}</span>
                      <span className="ml-2 text-xs text-ink-2">
                        · {r.status} · v{r.version}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {selected && draft && (
              <section className="space-y-4 pt-2">
                {selected.admin_notes && (
                  <p className="rounded-lg border border-line bg-surface-2 p-3 text-sm text-ink-2">
                    {t('审核备注：', 'Review notes: ')}
                    {selected.admin_notes}
                  </p>
                )}
                <WebsiteEditor value={draft} onChange={setDraft} />
                <button
                  disabled={busy}
                  className="btn-primary"
                  onClick={() =>
                    void act(async () => {
                      await accountApi('accounts/submissions/' + selected.id, 'PUT', {
                        version: selected.version,
                        draft,
                      });
                      setSelected(null);
                      setDraft(null);
                      await load();
                      setMessage(
                        t(
                          '已重新提交审核，公开价格保持不变。',
                          'Resubmitted for review; public prices unchanged.',
                        ),
                      );
                    })
                  }
                >
                  {t('保存并重新提交审核', 'Resubmit for review')}
                </button>
              </section>
            )}
          </section>
        </>
      )}
    </div>
  );
}
