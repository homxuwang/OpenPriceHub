-- Additive schema for user feedback (missing official channels, price errors, feature requests).
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS user_feedback (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK(type IN ('missing_vendor','price_error','feature_request','other')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  reference_url TEXT NOT NULL DEFAULT '',
  contact_email TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','reviewed','resolved','closed')),
  admin_notes TEXT NOT NULL DEFAULT '',
  email_status TEXT NOT NULL DEFAULT 'stored_only',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_user_feedback_status ON user_feedback(status, created_at);
