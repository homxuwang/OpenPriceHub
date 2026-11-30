-- Additive SaaS upgrade: vendor metadata, diff/risk guards, anti-spam domain blocklist, and privacy-preserving notification logs.
-- Compatible with Cloudflare Free Tier (D1 + KV + Cron + Turnstile + optional Resend HTTP API).

ALTER TABLE source_monitors ADD COLUMN vendor_slug TEXT;
ALTER TABLE source_monitors ADD COLUMN validity_days INTEGER NOT NULL DEFAULT 7 CHECK(validity_days IN (3, 7, 14, 30));
ALTER TABLE source_monitors ADD COLUMN last_status TEXT;

-- Recreate source_monitors adapter check is not needed if we keep existing table and allow well-known-json-v1 via a new column or compatible table?
-- Note: SQLite ALTER TABLE cannot drop an inline CHECK constraint on source_monitors.adapter.
-- We therefore store well-known-json-v1 manifests using adapter='website-json-v1' + vendor_slug / manifest_mode='well-known-v1',
-- OR add manifest_mode without breaking any existing foreign keys or rows!
ALTER TABLE source_monitors ADD COLUMN manifest_mode TEXT NOT NULL DEFAULT 'standard' CHECK(manifest_mode IN ('standard', 'well-known-v1'));

ALTER TABLE source_candidates ADD COLUMN diff_summary_json TEXT CHECK(diff_summary_json IS NULL OR json_valid(diff_summary_json));
ALTER TABLE source_candidates ADD COLUMN risk_flags_json TEXT CHECK(risk_flags_json IS NULL OR json_valid(risk_flags_json));

CREATE TABLE blocked_domains (
  hostname TEXT PRIMARY KEY,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE notification_logs (
  id TEXT PRIMARY KEY,
  recipient_hash TEXT NOT NULL,
  event_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  provider TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('sent', 'skipped_unconfigured', 'failed')),
  error TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX idx_notification_logs_event ON notification_logs(event_type, target_id, created_at);
CREATE INDEX idx_source_monitors_schedule ON source_monitors(enabled, last_attempt_at);
