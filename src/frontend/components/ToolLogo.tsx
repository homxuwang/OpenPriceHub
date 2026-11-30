// OpenPriceHub · 品牌 Logo 与缩略图组件（内置主流官方 SVG 品牌标 + 站点 Favicon + 字母标兜底）

import { useState } from 'react';
import type { ToolCategory } from '../../shared/types';
import { SCENE_BG_SOFT, SCENE_TEXT } from '../lib/scene';

type BrandKey =
  | 'openai'
  | 'anthropic'
  | 'deepseek'
  | 'xai'
  | 'mistral'
  | 'qwen'
  | 'bfl'
  | 'ideogram'
  | 'minimax'
  | 'luma'
  | 'udio'
  | 'midjourney'
  | 'replicate'
  | 'runway'
  | 'kling'
  | 'seedance'
  | 'elevenlabs'
  | 'google'
  | 'cartesia'
  | 'suno'
  | 'stability';

function detectBrand(slug?: string, name?: string, url?: string): BrandKey | null {
  const hay = `${slug || ''} ${name || ''} ${url || ''}`.toLowerCase();
  if (hay.includes('openai') || hay.includes('chatgpt') || hay.includes('gpt-4') || hay.includes('gpt-5')) return 'openai';
  if (hay.includes('anthropic') || hay.includes('claude')) return 'anthropic';
  if (hay.includes('deepseek')) return 'deepseek';
  if (hay.includes('xai') || hay.includes('grok') || hay.includes('x.ai')) return 'xai';
  if (hay.includes('mistral')) return 'mistral';
  if (hay.includes('qwen') || hay.includes('aliyun') || hay.includes('alibabacloud') || hay.includes('dashscope')) return 'qwen';
  if (hay.includes('bfl') || hay.includes('black forest labs') && !hay.includes('replicate')) return 'bfl';
  if (hay.includes('ideogram')) return 'ideogram';
  if (hay.includes('minimax') || hay.includes('hailuo')) return 'minimax';
  if (hay.includes('luma')) return 'luma';
  if (hay.includes('udio')) return 'udio';
  if (hay.includes('midjourney')) return 'midjourney';
  if (hay.includes('replicate') || hay.includes('flux')) return 'replicate';
  if (hay.includes('runway')) return 'runway';
  if (hay.includes('kling')) return 'kling';
  if (hay.includes('seedance') || hay.includes('volcengine') || hay.includes('jimeng') || hay.includes('doubao')) return 'seedance';
  if (hay.includes('elevenlabs')) return 'elevenlabs';
  if (hay.includes('google') || hay.includes('gemini')) return 'google';
  if (hay.includes('cartesia')) return 'cartesia';
  if (hay.includes('suno')) return 'suno';
  if (hay.includes('stable') || hay.includes('stability')) return 'stability';
  return null;
}

function BrandSvg({ brand }: { brand: BrandKey }) {
  switch (brand) {
    case 'openai':
      return (
        <span className="inline-flex h-full w-full items-center justify-center rounded-lg bg-[#10A37F] text-white">
          <svg viewBox="0 0 24 24" className="h-[62%] w-[62%]" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden>
            <circle cx="12" cy="12" r="3.2" />
            <path d="M12 3.5a4.5 4.5 0 0 1 4.4 3.5M19.4 7.8a4.5 4.5 0 0 1-.8 5.6M16.4 19.6a4.5 4.5 0 0 1-5.6.8M4.6 16.2a4.5 4.5 0 0 1 .8-5.6M7.6 4.4a4.5 4.5 0 0 1 5.6-.8M19.4 16.2a4.5 4.5 0 0 1-4.4 3.5" strokeLinecap="round" />
          </svg>
        </span>
      );
    case 'anthropic':
      return (
        <span className="inline-flex h-full w-full items-center justify-center rounded-lg bg-[#D97757] text-white">
          <svg viewBox="0 0 24 24" className="h-[60%] w-[60%]" fill="currentColor" aria-hidden>
            <path d="M14.6 5h2.7L22 19h-2.8l-1-3h-4.7l-1 3H9.7L14.6 5Zm1.3 3.7L14.3 13.6h3.2l-1.6-4.9ZM7.4 5h2.8L5.3 19H2.5L7.4 5Z" />
          </svg>
        </span>
      );
    case 'deepseek':
      return (
        <span className="inline-flex h-full w-full items-center justify-center rounded-lg bg-[#4D6BFE] text-white">
          <svg viewBox="0 0 24 24" className="h-[64%] w-[64%]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M4.5 14.5c2 3.5 7 4.5 11 2.2 2.4-1.4 3.8-4.2 3.8-6.7-2.2.8-4 .3-5.2-1.5-1.5 1.8-3.8 2.2-6 1.2-2.2 1-3.6 2.6-3.6 4.8Z" />
            <circle cx="14.5" cy="11.5" r="1" fill="currentColor" stroke="none" />
          </svg>
        </span>
      );
    case 'xai':
      return (
        <span className="inline-flex h-full w-full items-center justify-center rounded-lg bg-[#09090B] text-white">
          <svg viewBox="0 0 24 24" className="h-[58%] w-[58%]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
            <path d="M5 19L19 5" />
            <path d="M6 5l6 6.5M18 19l-5.5-6" />
          </svg>
        </span>
      );
    case 'mistral':
      return (
        <span className="inline-flex h-full w-full items-center justify-center rounded-lg bg-[#FF7000] text-white">
          <svg viewBox="0 0 24 24" className="h-[58%] w-[58%]" fill="currentColor" aria-hidden>
            <rect x="3.5" y="5" width="3.4" height="3.4" />
            <rect x="17.1" y="5" width="3.4" height="3.4" />
            <rect x="3.5" y="8.6" width="6.8" height="3.4" />
            <rect x="13.7" y="8.6" width="6.8" height="3.4" />
            <rect x="3.5" y="12.2" width="17" height="3.4" />
            <rect x="3.5" y="15.8" width="3.4" height="3.4" />
            <rect x="10.3" y="15.8" width="3.4" height="3.4" />
            <rect x="17.1" y="15.8" width="3.4" height="3.4" />
          </svg>
        </span>
      );
    case 'qwen':
      return (
        <span className="inline-flex h-full w-full items-center justify-center rounded-lg bg-gradient-to-br from-[#615CED] to-[#4F46E5] text-white">
          <svg viewBox="0 0 24 24" className="h-[62%] w-[62%]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <polygon points="12,3.5 19,7.5 19,15.5 12,19.5 5,15.5 5,7.5" />
            <path d="M12 12l5 5" />
          </svg>
        </span>
      );
    case 'bfl':
      return (
        <span className="inline-flex h-full w-full items-center justify-center rounded-lg bg-[#18181B] text-white">
          <svg viewBox="0 0 24 24" className="h-[60%] w-[60%]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M12 4L5 19h14L12 4Z" />
            <path d="M8.5 14h7" />
          </svg>
        </span>
      );
    case 'ideogram':
      return (
        <span className="inline-flex h-full w-full items-center justify-center rounded-lg bg-[#111827] text-white">
          <svg viewBox="0 0 24 24" className="h-[60%] w-[60%]" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" aria-hidden>
            <circle cx="8" cy="7" r="1.4" fill="currentColor" stroke="none" />
            <path d="M8 10.5V18" />
            <circle cx="15.5" cy="14" r="4" />
          </svg>
        </span>
      );
    case 'minimax':
      return (
        <span className="inline-flex h-full w-full items-center justify-center rounded-lg bg-gradient-to-br from-[#EC4899] to-[#F97316] text-white">
          <svg viewBox="0 0 24 24" className="h-[62%] w-[62%]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M4 17V7l4.5 5L12 8l3.5 4L20 7v10" />
          </svg>
        </span>
      );
    case 'luma':
      return (
        <span className="inline-flex h-full w-full items-center justify-center rounded-lg bg-gradient-to-br from-[#0EA5E9] to-[#6366F1] text-white">
          <svg viewBox="0 0 24 24" className="h-[62%] w-[62%]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" aria-hidden>
            <polygon points="12,3.5 19.5,12 12,20.5 4.5,12" />
            <polygon points="12,8 15.5,12 12,16 8.5,12" fill="currentColor" />
          </svg>
        </span>
      );
    case 'udio':
      return (
        <span className="inline-flex h-full w-full items-center justify-center rounded-lg bg-gradient-to-br from-[#E11D48] to-[#9333EA] text-white">
          <svg viewBox="0 0 24 24" className="h-[60%] w-[60%]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
            <path d="M7 6v7a5 5 0 0 0 10 0V6" />
          </svg>
        </span>
      );
    case 'midjourney':
      return (
        <span className="inline-flex h-full w-full items-center justify-center rounded-lg bg-[#0F172A] text-white">
          <svg viewBox="0 0 24 24" className="h-[62%] w-[62%]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M4 17c2.5-1 5.5-1 8 0s5.5 1 8 0" />
            <path d="M7 14.5C7 10 10 6.5 13 5c-.6 3.2-.2 6.5 1 9.5" />
            <path d="M13 5c2.8 2 4.5 5.2 4.5 9.5" />
          </svg>
        </span>
      );
    case 'replicate':
      return (
        <span className="inline-flex h-full w-full items-center justify-center rounded-lg bg-[#111827] text-white">
          <svg viewBox="0 0 24 24" className="h-[58%] w-[58%]" fill="currentColor" aria-hidden>
            <path d="M4 4h16v2.8H6.8V20H4V4Zm5.2 5.2H20V12h-8v8H9.2V9.2Zm5.2 5.2H20v2.8h-2.8V20h-2.8v-5.6Z" />
          </svg>
        </span>
      );
    case 'runway':
      return (
        <span className="inline-flex h-full w-full items-center justify-center rounded-lg bg-[#18181B] text-white">
          <svg viewBox="0 0 24 24" className="h-[60%] w-[60%]" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M6 19V5h7a4 4 0 0 1 0 8H6" />
            <path d="M13 13l5 6" />
          </svg>
        </span>
      );
    case 'kling':
      return (
        <span className="inline-flex h-full w-full items-center justify-center rounded-lg bg-gradient-to-br from-[#0284C7] to-[#06B6D4] text-white">
          <svg viewBox="0 0 24 24" className="h-[60%] w-[60%]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M7 5v14M17 5l-7 7 7 7" />
          </svg>
        </span>
      );
    case 'seedance':
      return (
        <span className="inline-flex h-full w-full items-center justify-center rounded-lg bg-gradient-to-br from-[#2563EB] to-[#4F46E5] text-white">
          <svg viewBox="0 0 24 24" className="h-[62%] w-[62%]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M4 15c2.2-5 4.8-5 7 0s4.8 5 7 0" />
            <path d="M6 9.5c2-4 4.2-4 6 0s4 4 6 0" opacity="0.7" />
          </svg>
        </span>
      );
    case 'elevenlabs':
      return (
        <span className="inline-flex h-full w-full items-center justify-center rounded-lg bg-[#111827] text-white">
          <svg viewBox="0 0 24 24" className="h-[58%] w-[58%]" fill="currentColor" aria-hidden>
            <rect x="7.5" y="4.5" width="3.2" height="15" rx="0.8" />
            <rect x="13.3" y="4.5" width="3.2" height="15" rx="0.8" />
          </svg>
        </span>
      );
    case 'google':
      return (
        <span className="inline-flex h-full w-full items-center justify-center rounded-lg border border-line bg-white">
          <svg viewBox="0 0 24 24" className="h-[64%] w-[64%]" aria-hidden>
            <path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.8 3-4.3 3-7.3Z" />
            <path fill="#34A853" d="M12 22c2.7 0 5-.9 6.6-2.5l-3.2-2.5c-.9.6-2 .9-3.4.9-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22Z" />
            <path fill="#FBBC05" d="M6.4 13.8a6 6 0 0 1 0-3.6V7.6H3.1a10 10 0 0 0 0 8.8l3.3-2.6Z" />
            <path fill="#EA4335" d="M12 6.1c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.6l3.3 2.6C7.2 7.9 9.4 6.1 12 6.1Z" />
          </svg>
        </span>
      );
    case 'cartesia':
      return (
        <span className="inline-flex h-full w-full items-center justify-center rounded-lg bg-[#7C3AED] text-white">
          <svg viewBox="0 0 24 24" className="h-[60%] w-[60%]" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" aria-hidden>
            <path d="M5 12v0M8.5 8.5v7M12 5.5v13M15.5 8.5v7M19 12v0" />
          </svg>
        </span>
      );
    case 'suno':
      return (
        <span className="inline-flex h-full w-full items-center justify-center rounded-lg bg-gradient-to-br from-[#F97316] to-[#EA580C] text-white">
          <svg viewBox="0 0 24 24" className="h-[62%] w-[62%]" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden>
            <circle cx="12" cy="12" r="7.5" />
            <circle cx="12" cy="12" r="2.2" fill="currentColor" />
            <path d="M12 7.5a4.5 4.5 0 0 1 4.5 4.5" strokeLinecap="round" />
          </svg>
        </span>
      );
    case 'stability':
      return (
        <span className="inline-flex h-full w-full items-center justify-center rounded-lg bg-[#6D28D9] text-white">
          <svg viewBox="0 0 24 24" className="h-[60%] w-[60%]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M4 12h3l2-5 3 10 3-8 2 3h3" />
          </svg>
        </span>
      );
  }
}

function monogram(text?: string, name?: string): string {
  const source = (text || name || '').trim();
  if (!source) return 'AI';
  const words = source.split(/[\s\-_/]+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

function faviconUrl(url?: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return null;
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(parsed.hostname)}&sz=64`;
  } catch {
    return null;
  }
}

export function ToolLogo({
  text,
  slug,
  name,
  url,
  category,
  size = 'md',
}: {
  text?: string;
  slug?: string;
  name?: string;
  url?: string;
  category: ToolCategory;
  size?: 'sm' | 'md' | 'lg';
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const dim = size === 'lg' ? 'h-12 w-12 text-base' : size === 'sm' ? 'h-8 w-8 text-xs' : 'h-10 w-10 text-sm';
  const brand = detectBrand(slug, name, url);

  if (brand) {
    return (
      <span className={`inline-flex flex-none overflow-hidden rounded-lg shadow-xs ${dim}`} aria-hidden>
        <BrandSvg brand={brand} />
      </span>
    );
  }

  const icon = !imgFailed ? faviconUrl(url) : null;
  if (icon) {
    return (
      <span
        className={`inline-flex flex-none items-center justify-center overflow-hidden rounded-lg border border-line bg-white p-1.5 ${dim}`}
        aria-hidden
      >
        <img
          src={icon}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          className="h-full w-full object-contain"
          onError={() => setImgFailed(true)}
        />
      </span>
    );
  }

  return (
    <span
      className={`inline-flex flex-none items-center justify-center rounded-lg font-display font-bold ${dim} ${SCENE_BG_SOFT[category]} ${SCENE_TEXT[category]}`}
      aria-hidden
    >
      {monogram(text, name)}
    </span>
  );
}
