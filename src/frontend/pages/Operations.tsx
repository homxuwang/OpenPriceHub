import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLocale, useLocalePath } from '../i18n';
import { OFFICIAL_VENDOR_PRESETS, type OfficialVendorPreset } from '../../shared/vendorPresets';
import type { CandidateDiffSummary } from '../../shared/pricingManifest';
import { accountApi } from './Account';

interface OperationsAdminData {
  sources: Array<{
    id: string;
    url: string;
    adapter: string;
    manifest_mode?: string | null;
    vendor_slug?: string | null;
    validity_days?: number | null;
    last_status?: string | null;
    submission_id: string | null;
    interval_hours: number;
    enabled: number;
    last_attempt_at: string | null;
    last_success_at: string | null;
    last_error: string | null;
  }>;
  candidates: Array<{
    id: string;
    source_id: string;
    submission_id: string;
    base_version: number;
    payload_json: string;
    diff_summary_json?: string | null;
    risk_flags_json?: string | null;
    status: string;
    created_at: string;
  }>;
  checks: Array<{
    id: string;
    source_id: string;
    status: string;
    content_hash: string | null;
    error: string | null;
    created_at: string;
  }>;
  auditLogs?: Array<{
    id: string;
    actor: string;
    action: string;
    target: string;
    created_at: string;
  }>;
  notificationLogs?: Array<{
    id: string;
    recipient_hash: string;
    event_type: string;
    target_id: string;
    provider: string;
    status: string;
    error: string | null;
    created_at: string;
  }>;
  blockedDomains?: Array<{
    hostname: string;
    reason: string;
    created_at: string;
  }>;
  fxSnapshot?: {
    baseCurrency: string;
    rateDate: string;
    sourceUrl: string;
    checkedAt: string;
    currencyCount: number;
  } | null;
  linkTargets?: {
    listings: Array<{
      id: string;
      name: string;
      category: string;
      product_id: string | null;
      model_id: string | null;
      product_model_id: string | null;
    }>;
    products: Array<{ id: string; name: string; category_id: string }>;
    models: Array<{ id: string; name: string; category: string }>;
    productModels: Array<{ id: string; name: string; product_id: string }>;
    submissions: Array<{
      id: string;
      name: string;
      status: string;
      ownerUserId: string | null;
      updatedAt: string;
    }>;
  };
}

interface AdminUserRow {
  id: string;
  email: string;
  role: string;
  disabled: number;
  created_at: string;
}

interface AdminFeedbackRow {
  id: string;
  type: string;
  title: string;
  message: string;
  reference_url: string;
  contact_email: string;
  status: string;
  admin_notes: string;
  email_status: string;
  created_at: string;
}

export default function Operations() {
  const zh = useLocale() === 'zh';
  const lp = useLocalePath();
  const t = (a: string, b: string) => (zh ? a : b);

  const [key, setKey] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [data, setData] = useState<OperationsAdminData | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [feedbackList, setFeedbackList] = useState<AdminFeedbackRow[]>([]);

  // Source monitoring form state.
  const [url, setUrl] = useState('');
  const [adapter, setAdapter] = useState('page-watch');
  const [vendorSlug, setVendorSlug] = useState('');
  const [validityDays, setValidityDays] = useState('7');
  const [sourceSubmissionId, setSourceSubmissionId] = useState('');
  const [hours, setHours] = useState('24');

  // Blocked domains form state.
  const [blockHost, setBlockHost] = useState('');
  const [blockReason, setBlockReason] = useState('');

  // Account creation form state.
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('reviewer');

  // Identity mapping & owner assignment form state.
  const [listing, setListing] = useState('');
  const [product, setProduct] = useState('');
  const [model, setModel] = useState('');
  const [assignSubmissionId, setAssignSubmissionId] = useState('');
  const [owner, setOwner] = useState('');

  useEffect(() => {
    document.title = `${t('数据与账户管理', 'Data and account operations')} | OpenPriceHub`;
  }, [zh]);

  const call = (p: string, m = 'GET', b?: unknown) => accountApi(p, m, b, key || undefined);

  const load = async () => {
    const [ops, accountList, fb] = await Promise.all([
      call('operations/admin') as Promise<OperationsAdminData>,
      call('accounts/admin/users') as Promise<{ users: AdminUserRow[] }>,
      (call('feedback/admin') as Promise<{ feedback: AdminFeedbackRow[] }>).catch(() => ({ feedback: [] })),
    ]);
    setData(ops);
    setUsers(accountList.users);
    setFeedbackList(fb.feedback || []);
  };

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

  const applyPreset = (preset: OfficialVendorPreset) => {
    setUrl(preset.defaultUrl);
    setAdapter(preset.manifestMode === 'well-known-v1' ? 'well-known-json-v1' : preset.recommendedAdapter);
    setHours(String(preset.intervalHours));
    setValidityDays(String(preset.validityDays));
    setVendorSlug(preset.slug);
    setMessage(`${preset.name}: ${zh ? preset.notesZh : preset.notes}`);
  };

  const input = (
    label: string,
    value: string,
    set: (v: string) => void,
    type = 'text',
    list?: string,
  ) => (
    <label className="block">
      <span className="label">{label}</span>
      <input
        className="input"
        type={type}
        list={list}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <header className="space-y-2">
        <span className="eyebrow">// ADMIN · OPERATIONS</span>
        <h1 className="font-display text-3xl font-bold text-ink">
          {t('数据与账户管理', 'Data and account operations')}
        </h1>
        <p className="text-sm text-ink-2">
          {t(
            '使用管理员账户会话或初始化密钥。定时任务只生成变更候选；价格仍须人工审核发布。',
            'Use an administrator session or bootstrap key. Scheduled jobs create candidates; publication still requires review.',
          )}
        </p>
        <div className="flex flex-wrap gap-4 text-sm font-medium text-primary">
          <Link to={lp('/account')} className="hover:underline">
            {t('账户登录', 'Account sign in')}
          </Link>
          <Link to={lp('/admin')} className="hover:underline">
            {t('价格审核', 'Price review')}
          </Link>
        </div>
      </header>

      <section className="card flex flex-wrap items-end gap-3 p-5">
        <div className="min-w-0 flex-1">
          {input(
            t('初始化管理员密钥（账户会话可留空）', 'Bootstrap key (optional with admin session)'),
            key,
            setKey,
            'password',
          )}
        </div>
        <button className="btn-primary" disabled={busy} onClick={() => void act(load)}>
          {t('加载管理数据', 'Load operations')}
        </button>
      </section>

      {message && (
        <p role="status" className="card break-words border-primary/30 bg-primary-50/40 p-4 text-sm text-ink">
          {message}
        </p>
      )}

      {data && (
        <>
          <section className="card space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-semibold text-ink">
                {t('来源检查与采集', 'Source monitoring and collection')}
              </h2>
              {data.fxSnapshot ? (
                <span className="rounded bg-success-soft px-2.5 py-1 text-xs font-medium text-success">
                  {t('最新参考汇率', 'Latest FX')}: {data.fxSnapshot.rateDate} ({data.fxSnapshot.currencyCount}{' '}
                  {t('种币种', 'currencies')})
                </span>
              ) : (
                <span className="rounded bg-surface-2 px-2.5 py-1 text-xs text-ink-2">
                  {t('尚未同步参考汇率', 'No FX snapshot synced yet')}
                </span>
              )}
            </div>

            <div className="space-y-2 rounded-lg border border-line bg-surface-2/40 p-3">
              <p className="text-xs font-semibold uppercase tracking-label text-ink-2">
                {t('主流官方网站预设（一键填入，遇反爬自动转人工）', 'Mainstream official vendor presets (one-click fill; anti-bot escalates to manual)')}
              </p>
              <div className="flex flex-wrap gap-2">
                {OFFICIAL_VENDOR_PRESETS.map((preset) => (
                  <button
                    key={preset.slug}
                    type="button"
                    className={`chip ${vendorSlug === preset.slug ? 'chip-active' : ''}`}
                    onClick={() => applyPreset(preset)}
                  >
                    {preset.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {input('HTTPS URL', url, setUrl, 'url')}
              <label className="block">
                <span className="label">{t('适配器', 'Adapter')}</span>
                <select className="input" value={adapter} onChange={(e) => setAdapter(e.target.value)}>
                  <option value="page-watch">{t('页面变化监控（不猜测价格）', 'Page change monitoring')}</option>
                  <option value="well-known-json-v1">
                    {t('开放清单 (/.well-known/openpricehub-pricing.json)', 'Open manifest (/.well-known/openpricehub-pricing.json)')}
                  </option>
                  <option value="website-json-v1">Website JSON v1</option>
                </select>
              </label>
              {input(
                t('目标提交 ID（JSON/清单采集必填）', 'Target submission ID (required for JSON/manifest)'),
                sourceSubmissionId,
                setSourceSubmissionId,
                'text',
                'ops-submissions-list',
              )}
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="label">{t('检查间隔', 'Check interval')}</span>
                  <select className="input" value={hours} onChange={(e) => setHours(e.target.value)}>
                    <option value="24">24h</option>
                    <option value="12">12h</option>
                  </select>
                </label>
                <label className="block">
                  <span className="label">{t('有效期', 'Freshness window')}</span>
                  <select className="input" value={validityDays} onChange={(e) => setValidityDays(e.target.value)}>
                    <option value="3">3d (API)</option>
                    <option value="7">7d ({t('订阅', 'Plan')})</option>
                    <option value="14">14d</option>
                    <option value="30">30d</option>
                  </select>
                </label>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                className="btn-primary"
                disabled={busy}
                onClick={() =>
                  void act(async () => {
                    await call('operations/admin/sources', 'POST', {
                      url,
                      adapter,
                      vendorSlug: vendorSlug || null,
                      validityDays: Number(validityDays),
                      submissionId: sourceSubmissionId || null,
                      intervalHours: Number(hours),
                      enabled: true,
                    });
                    setUrl('');
                    setVendorSlug('');
                    setSourceSubmissionId('');
                    await load();
                    setMessage(t('来源已添加。', 'Source monitor added.'));
                  })
                }
              >
                {t('添加来源', 'Add source')}
              </button>
              <button
                className="btn-secondary"
                disabled={busy}
                onClick={() =>
                  void act(async () => {
                    await call('operations/admin/check', 'POST', {});
                    await load();
                    setMessage(t('检查完成，查看日志及候选。', 'Check complete. Review logs and candidates.'));
                  })
                }
              >
                {t('立即检查来源', 'Check sources now')}
              </button>
              <button
                className="btn-secondary"
                disabled={busy}
                onClick={() =>
                  void act(async () => {
                    await call('operations/admin/fx-sync', 'POST', {});
                    await load();
                    setMessage(
                      t(
                        '汇率同步完成；近期已同步时保留当前快照。',
                        'FX synchronized, or recent snapshot retained.',
                      ),
                    );
                  })
                }
              >
                {t('同步官方参考汇率', 'Sync reference exchange rates')}
              </button>
            </div>

            {data.sources.length === 0 ? (
              <p className="text-sm text-ink-2">
                {t('尚未配置任何监控来源。', 'No source monitors configured yet.')}
              </p>
            ) : (
              <div className="space-y-2">
                {data.sources.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line p-3 text-sm break-all"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-ink">{s.url}</span>
                        {s.vendor_slug && (
                          <span className="rounded bg-primary-50 px-2 py-0.5 text-xs font-medium text-primary-700">
                            {s.vendor_slug}
                          </span>
                        )}
                        <span className="rounded bg-surface-2 px-2 py-0.5 text-xs text-ink-2">
                          {s.manifest_mode === 'well-known-v1' ? 'well-known-v1' : s.adapter} · {s.interval_hours}h ·{' '}
                          {s.validity_days ?? 7}d
                        </span>
                        {s.last_status === 'blocked_manual_required' && (
                          <span className="rounded bg-warn-soft px-2 py-0.5 text-xs font-medium text-warn">
                            {t('遇反爬，需人工核对', 'Anti-bot: manual check required')}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-ink-2">
                        {s.enabled ? t('已启用', 'Enabled') : t('已停用', 'Disabled')} ·{' '}
                        {s.last_error
                          ? `${t('上次提示', 'Last notice')}: ${s.last_error}`
                          : `${t('上次成功', 'Last success')}: ${s.last_success_at || '—'}`}
                      </p>
                    </div>
                    <button
                      disabled={busy}
                      className="text-xs font-semibold text-primary hover:underline"
                      onClick={() =>
                        void act(async () => {
                          if (s.enabled) {
                            await call('operations/admin/disable-source', 'POST', { id: s.id });
                          } else {
                            await call('operations/admin/toggle-source', 'POST', { id: s.id, enabled: true });
                          }
                          await load();
                        })
                      }
                    >
                      {s.enabled ? t('停用', 'Disable') : t('重新启用', 'Re-enable')}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="card space-y-3 p-5">
            <h2 className="font-display text-xl font-semibold text-ink">
              {t('采集候选（不会自动发布）', 'Collected candidates (not auto-published)')} ({data.candidates.length})
            </h2>
            {data.candidates.length === 0 ? (
              <p className="text-sm text-ink-2">
                {t('当前没有待处理的采集候选。', 'No pending source candidates.')}
              </p>
            ) : (
              data.candidates.map((c) => {
                let riskFlags: string[] = [];
                let diffSummary: CandidateDiffSummary | null = null;
                try {
                  if (c.risk_flags_json) riskFlags = JSON.parse(c.risk_flags_json);
                  if (c.diff_summary_json) diffSummary = JSON.parse(c.diff_summary_json);
                } catch {
                  // Ignore malformed legacy metadata.
                }
                return (
                  <details key={c.id} className="rounded-lg border border-line p-3">
                    <summary className="cursor-pointer text-sm font-medium text-ink">
                      {c.submission_id} · v{c.base_version} · {c.created_at}
                      {riskFlags.length > 0 && (
                        <span className="ml-2 rounded bg-danger-soft px-2 py-0.5 text-xs font-semibold text-danger">
                          {t('高风险变动', 'High-risk diff')}: {riskFlags.join(', ')}
                        </span>
                      )}
                    </summary>
                    {diffSummary && diffSummary.changes.length > 0 && (
                      <div className="mt-2 rounded-lg border border-line bg-surface-2/60 p-3 text-xs space-y-1">
                        <p className="font-semibold text-ink">
                          {t('变更摘要', 'Diff summary')}: +{diffSummary.addedPlans} / -{diffSummary.removedPlans} / ~
                          {diffSummary.modifiedPlans}
                        </p>
                        {diffSummary.changes.map((ch, idx) => (
                          <p key={idx} className="text-ink-2">
                            [{ch.change}] <strong>{ch.planName}</strong>: {ch.notes.join('; ')}
                          </p>
                        ))}
                      </div>
                    )}
                    <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap break-all rounded bg-surface-2 p-2 text-xs">
                      {c.payload_json}
                    </pre>
                    <div className="mt-3 flex flex-wrap gap-3">
                      {(['apply', 'reject'] as const).map((action) => (
                        <button
                          key={action}
                          disabled={busy}
                          className="btn-secondary"
                          onClick={() =>
                            void act(async () => {
                              await call('operations/admin/candidate', 'POST', { id: c.id, action });
                              await load();
                              setMessage(
                                t(
                                  '候选已处理；应用草稿后请到价格审核页确认发布。',
                                  'Candidate processed. Review the draft before publishing.',
                                ),
                              );
                            })
                          }
                        >
                          {action === 'apply' ? t('应用到审核草稿', 'Apply to review draft') : t('拒绝', 'Reject')}
                        </button>
                      ))}
                    </div>
                  </details>
                );
              })
            )}
          </section>

          <section className="card space-y-4 p-5">
            <h2 className="font-display text-xl font-semibold text-ink">
              {t('反垃圾域名黑名单', 'Anti-spam domain blocklist')}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {input(t('域名（如 spam.example.com）', 'Hostname (e.g. spam.example.com)'), blockHost, setBlockHost)}
              {input(t('拦截原因', 'Block reason'), blockReason, setBlockReason)}
            </div>
            <button
              disabled={busy}
              className="btn-secondary"
              onClick={() =>
                void act(async () => {
                  await call('operations/admin/blocked-domains', 'POST', {
                    hostname: blockHost,
                    reason: blockReason,
                  });
                  setBlockHost('');
                  setBlockReason('');
                  await load();
                  setMessage(t('域名已加入拦截名单。', 'Domain added to blocklist.'));
                })
              }
            >
              {t('加入黑名单', 'Block domain')}
            </button>
            {(data.blockedDomains || []).length > 0 && (
              <div className="space-y-2">
                {(data.blockedDomains || []).map((b) => (
                  <div
                    key={b.hostname}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line p-3 text-sm"
                  >
                    <div>
                      <span className="font-mono font-medium text-ink">{b.hostname}</span>
                      <span className="ml-2 text-xs text-ink-2">{b.reason}</span>
                    </div>
                    <button
                      disabled={busy}
                      className="text-xs font-semibold text-primary hover:underline"
                      onClick={() =>
                        void act(async () => {
                          await call('operations/admin/blocked-domains', 'DELETE', { hostname: b.hostname });
                          await load();
                        })
                      }
                    >
                      {t('移除', 'Unblock')}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="card space-y-4 p-5">
            <h2 className="font-display text-xl font-semibold text-ink">
              {t('多管理员账户', 'Administrator accounts')}
            </h2>
            <div className="grid gap-3 sm:grid-cols-3">
              {input('Email', email, setEmail, 'email')}
              {input(
                t('初始密码（8位以上，含大小写字母、数字和特殊字符）', 'Initial password (8+ chars: upper, lower, digit, symbol)'),
                password,
                setPassword,
                'password',
              )}
              <label className="block">
                <span className="label">{t('角色', 'Role')}</span>
                <select className="input" aria-label="Account role" value={role} onChange={(e) => setRole(e.target.value)}>
                  <option value="reviewer">reviewer</option>
                  <option value="admin">admin</option>
                  <option value="developer">developer</option>
                </select>
              </label>
            </div>
            <button
              disabled={busy}
              className="btn-primary"
              onClick={() =>
                void act(async () => {
                  await call('accounts/admin/users', 'POST', { email, password, role });
                  setEmail('');
                  setPassword('');
                  await load();
                  setMessage(t('账户已创建。', 'Account created.'));
                })
              }
            >
              {t('创建账户', 'Create account')}
            </button>

            <div className="space-y-2">
              {users.map((u) => (
                <div
                  key={u.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line p-3 text-sm break-all"
                >
                  <div>
                    <span className="font-medium text-ink">{u.email}</span>
                    <span className="ml-2 rounded bg-surface-2 px-2 py-0.5 text-xs text-ink-2">{u.role}</span>
                    <span
                      className={`ml-2 rounded px-2 py-0.5 text-xs ${
                        u.disabled ? 'bg-danger-soft text-danger' : 'bg-success-soft text-success'
                      }`}
                    >
                      {u.disabled ? 'disabled' : 'active'}
                    </span>
                    <span className="block font-mono text-xs text-ink-2">{u.id}</span>
                  </div>
                  {!u.disabled && (
                    <button
                      disabled={busy}
                      className="text-xs font-semibold text-primary hover:underline"
                      onClick={() =>
                        void act(async () => {
                          await call('accounts/admin/disable', 'POST', { id: u.id });
                          await load();
                        })
                      }
                    >
                      {t('停用并撤销会话', 'Disable and revoke sessions')}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="card space-y-4 p-5">
            <h2 className="font-display text-xl font-semibold text-ink">
              {t('显式数据关联', 'Explicit identity mapping')}
            </h2>

            <datalist id="ops-listings-list">
              {(data.linkTargets?.listings || []).map((l) => (
                <option key={l.id} value={l.id}>
                  {`${l.name} (${l.category})`}
                </option>
              ))}
            </datalist>
            <datalist id="ops-products-list">
              {(data.linkTargets?.products || []).map((p) => (
                <option key={p.id} value={p.id}>
                  {`${p.name} (${p.category_id})`}
                </option>
              ))}
            </datalist>
            <datalist id="ops-models-list">
              {(data.linkTargets?.models || []).map((m) => (
                <option key={m.id} value={m.id}>
                  {`${m.name} (${m.category})`}
                </option>
              ))}
            </datalist>
            <datalist id="ops-submissions-list">
              {(data.linkTargets?.submissions || []).map((s) => (
                <option key={s.id} value={s.id}>
                  {`${s.name} (${s.status})`}
                </option>
              ))}
            </datalist>
            <datalist id="ops-users-list">
              {users
                .filter((u) => !u.disabled)
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {`${u.email} (${u.role})`}
                  </option>
                ))}
            </datalist>

            <div className="grid gap-3 sm:grid-cols-3">
              {input('Listing ID', listing, setListing, 'text', 'ops-listings-list')}
              {input('Catalog product ID (raw ID, optional)', product, setProduct, 'text', 'ops-products-list')}
              {input('Legacy model ID (raw ID, optional)', model, setModel, 'text', 'ops-models-list')}
            </div>
            <button
              disabled={busy}
              className="btn-secondary"
              onClick={() =>
                void act(async () => {
                  await call('unified/admin/link', 'PUT', {
                    listingId: listing,
                    productId: product || null,
                    modelId: model || null,
                  });
                  await load();
                  setMessage(t('已关联，主目录刷新后生效。', 'Linked; refresh the main catalog.'));
                })
              }
            >
              {t('保存产品/模型关联', 'Save product/model mapping')}
            </button>

            <div className="grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
              {input(
                t('旧提交 ID（需要明确分配才可由开发者管理）', 'Existing submission ID for explicit owner assignment'),
                assignSubmissionId,
                setAssignSubmissionId,
                'text',
                'ops-submissions-list',
              )}
              {input('Owner user ID', owner, setOwner, 'text', 'ops-users-list')}
            </div>
            <button
              disabled={busy}
              className="btn-secondary"
              onClick={() =>
                void act(async () => {
                  await call('accounts/admin/assign', 'POST', {
                    submissionId: assignSubmissionId,
                    userId: owner,
                  });
                  await load();
                  setMessage(
                    t(
                      '所有者已分配，不按邮箱自动认领。',
                      'Owner assigned explicitly. Email matching does not claim ownership.',
                    ),
                  );
                })
              }
            >
              {t('分配提交所有者', 'Assign submission owner')}
            </button>
          </section>

          <section className="card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-ink">
                {t('用户反馈收件箱', 'User feedback inbox')} ({feedbackList.length})
              </h2>
              <Link to={lp('/feedback')} className="text-xs font-medium text-primary hover:underline">
                {t('查看公开反馈页', 'Open public feedback form')} ↗
              </Link>
            </div>
            {feedbackList.length === 0 ? (
              <p className="text-sm text-ink-2">{t('暂无用户反馈。', 'No user feedback yet.')}</p>
            ) : (
              <div className="space-y-2.5">
                {feedbackList.map((fb) => (
                  <div key={fb.id} className="rounded-lg border border-line p-3.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-surface-2 px-2 py-0.5 text-xs font-medium text-ink-2">{fb.type}</span>
                        <span className="font-semibold text-sm text-ink">{fb.title}</span>
                        <span className="rounded bg-primary-50 px-2 py-0.5 text-xs text-primary-700">{fb.status}</span>
                        <span className="text-xs text-ink-2">email: {fb.email_status}</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(['reviewed', 'resolved', 'closed'] as const).map((nextStatus) => (
                          <button
                            key={nextStatus}
                            type="button"
                            disabled={busy || fb.status === nextStatus}
                            onClick={() =>
                              void act(async () => {
                                await call(`feedback/admin/${fb.id}`, 'PUT', { status: nextStatus });
                                await load();
                              })
                            }
                            className="rounded border border-line px-2 py-1 text-xs text-ink-2 hover:border-primary hover:text-primary disabled:opacity-40"
                          >
                            {nextStatus}
                          </button>
                        ))}
                      </div>
                    </div>
                    <p className="text-sm text-ink-2 whitespace-pre-wrap">{fb.message}</p>
                    <div className="flex flex-wrap gap-3 text-xs text-ink-2">
                      {fb.reference_url && (
                        <a href={fb.reference_url} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                          {fb.reference_url} ↗
                        </a>
                      )}
                      {fb.contact_email && <span>{t('联系邮箱', 'Contact')}: {fb.contact_email}</span>}
                      <span>{fb.created_at}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <details className="card p-5">
            <summary className="cursor-pointer font-semibold text-ink">
              {t('检查日志', 'Source check logs')} ({data.checks.length})
            </summary>
            <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap break-all text-xs">
              {JSON.stringify(data.checks, null, 2)}
            </pre>
          </details>

          {data.notificationLogs && (
            <details className="card p-5">
              <summary className="cursor-pointer font-semibold text-ink">
                {t('邮件通知日志（收件人已哈希脱敏）', 'Email notification logs (hashed recipients)')} (
                {data.notificationLogs.length})
              </summary>
              <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap break-all text-xs">
                {JSON.stringify(data.notificationLogs, null, 2)}
              </pre>
            </details>
          )}

          {data.auditLogs && (
            <details className="card p-5">
              <summary className="cursor-pointer font-semibold text-ink">
                {t('运营审计日志（不可变）', 'Operations audit logs (immutable)')} ({data.auditLogs.length})
              </summary>
              <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap break-all text-xs">
                {JSON.stringify(data.auditLogs, null, 2)}
              </pre>
            </details>
          )}
        </>
      )}
    </div>
  );
}
