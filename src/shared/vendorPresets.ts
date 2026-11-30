import type { WEBSITE_CATEGORIES } from './websiteSubmission';

export interface OfficialVendorPreset {
  slug: string;
  name: string;
  category: (typeof WEBSITE_CATEGORIES)[number];
  defaultUrl: string;
  recommendedAdapter: 'page-watch' | 'website-json-v1';
  manifestMode: 'standard' | 'well-known-v1';
  intervalHours: 12 | 24;
  validityDays: 3 | 7;
  notes: string;
  notesZh: string;
}

export const OFFICIAL_VENDOR_PRESETS: OfficialVendorPreset[] = [
  {
    slug: 'openai',
    name: 'OpenAI API',
    category: 'llm-api',
    defaultUrl: 'https://openai.com/api/pricing/',
    recommendedAdapter: 'page-watch',
    manifestMode: 'standard',
    intervalHours: 12,
    validityDays: 3,
    notes: 'High-frequency LLM/image/audio API tariffs. Uses noise-reduced page watch; stops immediately if anti-bot challenge appears.',
    notesZh: '高频 LLM/生图/语音 API 单价。使用去噪页面变动哨兵；遇反爬挑战立即转人工核对。',
  },
  {
    slug: 'anthropic',
    name: 'Anthropic Claude',
    category: 'llm-api',
    defaultUrl: 'https://www.anthropic.com/pricing',
    recommendedAdapter: 'page-watch',
    manifestMode: 'standard',
    intervalHours: 12,
    validityDays: 3,
    notes: 'Monitors Claude API and subscription pricing changes with 3-day API freshness window.',
    notesZh: '监控 Claude API 与订阅定价变动，API 报价默认 3 天有效期。',
  },
  {
    slug: 'replicate',
    name: 'Replicate',
    category: 'image',
    defaultUrl: 'https://replicate.com/pricing',
    recommendedAdapter: 'page-watch',
    manifestMode: 'standard',
    intervalHours: 12,
    validityDays: 3,
    notes: 'Per-second hardware and per-output model tariffs (e.g. FLUX, Kling).',
    notesZh: '按秒硬件及按次模型单价（如 FLUX、Kling 托管渠道）。',
  },
  {
    slug: 'runway',
    name: 'Runway',
    category: 'video',
    defaultUrl: 'https://runwayml.com/pricing',
    recommendedAdapter: 'page-watch',
    manifestMode: 'standard',
    intervalHours: 24,
    validityDays: 7,
    notes: 'Web subscription credits and separate API pricing; verify credit consumption rules on change.',
    notesZh: '网页订阅积分与独立 API 计费分开核算；页面变动后人工核对积分消耗规则。',
  },
  {
    slug: 'elevenlabs',
    name: 'ElevenLabs',
    category: 'voice',
    defaultUrl: 'https://elevenlabs.io/pricing',
    recommendedAdapter: 'page-watch',
    manifestMode: 'standard',
    intervalHours: 24,
    validityDays: 7,
    notes: 'TTS credit/character tiers; exclude introductory promo discounts when verifying.',
    notesZh: 'TTS 积分/字符套餐；人工核对时排除首月促销价。',
  },
  {
    slug: 'suno',
    name: 'Suno',
    category: 'music',
    defaultUrl: 'https://suno.com/pricing',
    recommendedAdapter: 'page-watch',
    manifestMode: 'standard',
    intervalHours: 24,
    validityDays: 7,
    notes: 'Music generation credit plans; verify commercial rights and songs-per-generation rules.',
    notesZh: '音乐生成积分套餐；核对商用条款及每次生成曲目数。',
  },
  {
    slug: 'midjourney',
    name: 'Midjourney',
    category: 'image',
    defaultUrl: 'https://docs.midjourney.com/hc/en-us/articles/27870484040333-Comparing-Midjourney-Plans',
    recommendedAdapter: 'page-watch',
    manifestMode: 'standard',
    intervalHours: 24,
    validityDays: 7,
    notes: 'Official plan comparison doc (Fast GPU hours; never infer fixed per-image cost).',
    notesZh: '官方套餐对比文档（Fast GPU 时长制；绝不虚构固定单张图片成本）。',
  },
  {
    slug: 'seedance',
    name: 'Seedance (火山引擎 / 即梦)',
    category: 'video',
    defaultUrl: 'https://www.volcengine.com/docs/82379/1544106',
    recommendedAdapter: 'page-watch',
    manifestMode: 'standard',
    intervalHours: 24,
    validityDays: 7,
    notes: 'ByteDance Seedance video model pricing docs; verify resolution, duration, and CNY currency terms.',
    notesZh: '字节 Seedance 视频模型官方计费文档；核对分辨率、时长倍率与人民币计价条款。',
  },
];

export function findVendorPreset(slug?: string | null): OfficialVendorPreset | undefined {
  if (!slug) return undefined;
  return OFFICIAL_VENDOR_PRESETS.find((v) => v.slug === slug);
}
