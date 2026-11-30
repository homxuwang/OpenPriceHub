-- Seed enabled official vendor page-watch monitors for daily Cloudflare Cron & GitHub Actions checks.
-- Idempotent; preserves any existing monitor records.
PRAGMA foreign_keys = ON;
INSERT OR IGNORE INTO source_monitors (id,url,adapter,submission_id,interval_hours,enabled,vendor_slug,validity_days,manifest_mode) VALUES
  ('mon-official-openai','https://openai.com/api/pricing/','page-watch','sub-official-openai',12,1,'openai',3,'standard'),
  ('mon-official-anthropic','https://www.anthropic.com/pricing','page-watch','sub-official-anthropic',12,1,'anthropic',3,'standard'),
  ('mon-official-replicate','https://replicate.com/pricing','page-watch',NULL,12,1,'replicate',3,'standard'),
  ('mon-official-runway','https://runwayml.com/pricing','page-watch',NULL,24,1,'runway',7,'standard'),
  ('mon-official-elevenlabs','https://elevenlabs.io/pricing','page-watch',NULL,24,1,'elevenlabs',7,'standard'),
  ('mon-official-suno','https://suno.com/pricing','page-watch',NULL,24,1,'suno',7,'standard'),
  ('mon-official-midjourney','https://docs.midjourney.com/hc/en-us/articles/27870484040333-Comparing-Midjourney-Plans','page-watch',NULL,24,1,'midjourney',7,'standard'),
  ('mon-official-seedance','https://www.volcengine.com/docs/82379/1544106','page-watch','sub-official-seedance',24,1,'seedance',7,'standard'),
  ('mon-official-google-gemini','https://aistudio.google.com/docs/pricing','page-watch','sub-official-google-gemini',12,1,'google-gemini',3,'standard'),
  ('mon-official-deepseek','https://api-docs.deepseek.com/quick_start/pricing/','page-watch','sub-official-deepseek',12,1,'deepseek',3,'standard'),
  ('mon-official-xai-grok','https://docs.x.ai/developers/pricing','page-watch','sub-official-xai-grok',12,1,'xai-grok',3,'standard'),
  ('mon-official-mistral','https://docs.mistral.ai/inference/pricing','page-watch','sub-official-mistral',12,1,'mistral',3,'standard'),
  ('mon-official-qwen','https://www.alibabacloud.com/help/en/model-studio/model-pricing','page-watch','sub-official-qwen',12,1,'qwen',3,'standard'),
  ('mon-official-bfl-flux','https://docs.bfl.ml/quick_start/pricing','page-watch','sub-official-bfl',24,1,'bfl-flux',7,'standard'),
  ('mon-official-ideogram','https://ideogram.ai/pricing/','page-watch','sub-official-ideogram',24,1,'ideogram',7,'standard'),
  ('mon-official-minimax-hailuo','https://platform.minimax.io/docs/pricing/overview','page-watch','sub-official-minimax-hailuo',24,1,'minimax-hailuo',7,'standard'),
  ('mon-official-luma-ai','https://lumalabs.ai/pricing','page-watch','sub-official-luma',24,1,'luma-ai',7,'standard'),
  ('mon-official-udio','https://help.udio.com/en/articles/10739134-credits-and-credit-limits','page-watch','sub-official-udio',24,1,'udio',7,'standard');
