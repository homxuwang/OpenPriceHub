#!/usr/bin/env node
/**
 * Daily official AI pricing sync & monitor runner.
 * 1. Triggers Cloudflare Workers official page-watch monitors (/api/operations/admin/check) and FX sync.
 * 2. Fetches structured public model pricing from OpenRouter (/api/v1/models), compares against live
 *    official LLM API listings, and submits review candidates via /api/operations/admin/candidate/submit.
 *
 * Never overwrites published prices directly; all detected changes go to the admin review queue.
 */
import { appendFileSync } from 'node:fs';

const SITE_URL = (process.env.SITE_URL || 'https://openpricehub.dogepowerful.workers.dev').replace(/\/$/, '');
const ADMIN_KEY = (process.env.ADMIN_KEY || '').trim();
const DRY_RUN = String(process.env.DRY_RUN || 'false').toLowerCase() === 'true';

/**
 * Maps live OpenPriceHub official listings to OpenRouter canonical model IDs for structured diffing.
 */
const VENDOR_MODEL_MAP = [
  {
    listingId: 'openai-api',
    sourceId: 'mon-official-openai',
    submissionId: 'sub-official-openai',
    models: [
      { planName: 'GPT-4o API', openRouterIds: ['openai/gpt-4o', 'openai/gpt-4o-2024-11-20'], inputName: 'GPT-4o (input)', outputName: 'GPT-4o (output)' },
      { planName: 'GPT-4o mini API', openRouterIds: ['openai/gpt-4o-mini'], inputName: 'GPT-4o mini (input)', outputName: 'GPT-4o mini (output)' },
    ],
  },
  {
    listingId: 'anthropic-claude',
    sourceId: 'mon-official-anthropic',
    submissionId: 'sub-official-anthropic',
    models: [
      { planName: 'Claude Sonnet 4.6 API', openRouterIds: ['anthropic/claude-sonnet-4.6', 'anthropic/claude-sonnet-4'], inputName: 'Claude Sonnet 4.6 (input)', outputName: 'Claude Sonnet 4.6 (output)' },
      { planName: 'Claude Haiku 4.5 API', openRouterIds: ['anthropic/claude-haiku-4.5', 'anthropic/claude-3.5-haiku'], inputName: 'Claude Haiku 4.5 (input)', outputName: 'Claude Haiku 4.5 (output)' },
    ],
  },
  {
    listingId: 'google-gemini-api',
    sourceId: 'mon-official-google-gemini',
    submissionId: 'sub-official-google-gemini',
    models: [
      { planName: 'Gemini 3.8 Flash API', openRouterIds: ['google/gemini-3.8-flash', 'google/gemini-2.5-flash'], inputName: 'Gemini 3.8 Flash (input)', outputName: 'Gemini 3.8 Flash (output)' },
    ],
  },
  {
    listingId: 'deepseek-api',
    sourceId: 'mon-official-deepseek',
    submissionId: 'sub-official-deepseek',
    models: [
      { planName: 'DeepSeek V4.1 Flash (Off-Peak)', openRouterIds: ['deepseek/deepseek-v4.1-flash', 'deepseek/deepseek-chat'], inputName: 'DeepSeek V4.1 Flash (cache-miss input, off-peak)', outputName: 'DeepSeek V4.1 Flash (output, off-peak)' },
    ],
  },
  {
    listingId: 'xai-grok-api',
    sourceId: 'mon-official-xai-grok',
    submissionId: 'sub-official-xai-grok',
    models: [
      { planName: 'Grok 4.7 API', openRouterIds: ['x-ai/grok-4.7', 'x-ai/grok-4', 'x-ai/grok-3'], inputName: 'Grok 4.7 (input)', outputName: 'Grok 4.7 (output)' },
    ],
  },
  {
    listingId: 'mistral-api',
    sourceId: 'mon-official-mistral',
    submissionId: 'sub-official-mistral',
    models: [
      { planName: 'Mistral Large 3 API', openRouterIds: ['mistralai/mistral-large-3', 'mistralai/mistral-large'], inputName: 'Mistral Large 3 (input)', outputName: 'Mistral Large 3 (output)' },
      { planName: 'Mistral Small 4 API', openRouterIds: ['mistralai/mistral-small-4', 'mistralai/mistral-small-3.2-24b-instruct'], inputName: 'Mistral Small 4 (input)', outputName: 'Mistral Small 4 (output)' },
    ],
  },
  {
    listingId: 'qwen-dashscope',
    sourceId: 'mon-official-qwen',
    submissionId: 'sub-official-qwen',
    models: [
      { planName: 'Qwen-Plus API', openRouterIds: ['qwen/qwen-plus'], inputName: 'Qwen-Plus (input, <=256K)', outputName: 'Qwen-Plus (output, <=256K)' },
    ],
  },
];

function perTokenToPerMillion(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return null;
  const perMillion = num * 1_000_000;
  // Format cleanly up to 6 decimal places without trailing zeros.
  return Number(perMillion.toFixed(6)).toString();
}

async function fetchJson(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    signal: AbortSignal.timeout(25000),
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`Non-JSON response from ${url} (HTTP ${res.status})`);
  }
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} from ${url}: ${data?.error || text.slice(0, 160)}`);
  }
  return data;
}

function writeSummary(lines) {
  const md = lines.join('\n') + '\n';
  console.log(md);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
  }
}

async function main() {
  const summary = [
    `## OpenPriceHub Daily Official Price Sync (${new Date().toISOString()})`,
    `- Target: \`${SITE_URL}\``,
    `- Mode: \`${DRY_RUN ? 'dry-run' : 'live-candidate-submit'}\``,
    '',
  ];

  // 1. Trigger page-watch monitors & FX sync on Cloudflare Worker when ADMIN_KEY is provided.
  if (ADMIN_KEY && !DRY_RUN) {
    try {
      const checkRes = await fetchJson(`${SITE_URL}/api/operations/admin/check`, {
        method: 'POST',
        headers: { 'X-Admin-Key': ADMIN_KEY, 'Content-Type': 'application/json' },
        body: '{}',
      });
      const checks = checkRes?.data?.checks || [];
      const counts = checks.reduce((acc, item) => {
        acc[item.status] = (acc[item.status] || 0) + 1;
        return acc;
      }, {});
      summary.push(`### 1. Official Page-Watch Monitors (${checks.length} checked)`);
      summary.push(`- Status breakdown: \`${JSON.stringify(counts)}\``);
    } catch (err) {
      summary.push(`### 1. Official Page-Watch Monitors`);
      summary.push(`- Warning: monitor check failed (${err instanceof Error ? err.message : 'unknown'})`);
    }

    try {
      await fetchJson(`${SITE_URL}/api/operations/admin/fx-sync`, {
        method: 'POST',
        headers: { 'X-Admin-Key': ADMIN_KEY, 'Content-Type': 'application/json' },
        body: '{}',
      });
      summary.push(`- FX sync: OK`);
    } catch (err) {
      summary.push(`- FX sync: skipped (${err instanceof Error ? err.message : 'unknown'})`);
    }
    summary.push('');
  } else {
    summary.push(`### 1. Official Page-Watch Monitors`);
    summary.push(`- Skipped (${DRY_RUN ? 'dry-run mode' : 'ADMIN_KEY not set'})`);
    summary.push('');
  }

  // 2. Fetch structured pricing from OpenRouter public catalog and compare against live /api/websites.
  summary.push(`### 2. Structured LLM API Pricing Diff (OpenRouter Public Registry)`);
  const [liveRes, orRes] = await Promise.all([
    fetchJson(`${SITE_URL}/api/websites`),
    fetchJson('https://openrouter.ai/api/v1/models'),
  ]);

  const liveListings = new Map((liveRes?.data?.listings || []).map((l) => [l.id, l]));
  const orModels = new Map((orRes?.data || []).map((m) => [m.id, m]));

  let changesDetected = 0;
  let candidatesSubmitted = 0;

  for (const mapping of VENDOR_MODEL_MAP) {
    const live = liveListings.get(mapping.listingId);
    if (!live) {
      summary.push(`- \`${mapping.listingId}\`: not found in live \`/api/websites\``);
      continue;
    }

    const updatedPlans = structuredClone(live.plans || []);
    const vendorDiffs = [];

    for (const target of mapping.models) {
      const orModel = target.openRouterIds.map((id) => orModels.get(id)).find(Boolean);
      if (!orModel?.pricing) continue;

      const inputRate = perTokenToPerMillion(orModel.pricing.prompt);
      const outputRate = perTokenToPerMillion(orModel.pricing.completion);
      if (!inputRate || !outputRate) continue;

      const plan = updatedPlans.find((p) => p.name === target.planName);
      if (!plan || !Array.isArray(plan.components)) continue;

      const inComp = plan.components.find((c) => c.modelName === target.inputName);
      const outComp = plan.components.find((c) => c.modelName === target.outputName);

      if (inComp && inComp.rate !== inputRate) {
        vendorDiffs.push(`${target.inputName}: ${inComp.rate} -> ${inputRate} USD/1M (${orModel.id})`);
        inComp.rate = inputRate;
      }
      if (outComp && outComp.rate !== outputRate) {
        vendorDiffs.push(`${target.outputName}: ${outComp.rate} -> ${outputRate} USD/1M (${orModel.id})`);
        outComp.rate = outputRate;
      }
    }

    if (vendorDiffs.length === 0) {
      summary.push(`- \`${mapping.listingId}\`: up to date (no diff)`);
      continue;
    }

    changesDetected += vendorDiffs.length;
    summary.push(`- \`${mapping.listingId}\`: detected ${vendorDiffs.length} change(s): ${vendorDiffs.join('; ')}`);

    if (ADMIN_KEY && !DRY_RUN) {
      try {
        const draft = {
          name: live.name,
          website: live.website,
          relationship: live.relationship,
          category: live.category,
          description: live.description,
          pricingUrl: live.pricingUrl || live.website,
          plans: updatedPlans,
        };
        const subRes = await fetchJson(`${SITE_URL}/api/operations/admin/candidate/submit`, {
          method: 'POST',
          headers: { 'X-Admin-Key': ADMIN_KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sourceId: mapping.sourceId,
            submissionId: mapping.submissionId,
            draft,
          }),
        });
        if (subRes?.data?.inserted) {
          candidatesSubmitted += 1;
          summary.push(`  - Candidate queued for admin review: \`${subRes.data.candidateId}\``);
        } else {
          summary.push(`  - Candidate already queued or unchanged (${subRes?.data?.reason || 'duplicate'})`);
        }
      } catch (err) {
        summary.push(`  - Failed to queue candidate: ${err instanceof Error ? err.message : 'unknown'}`);
      }
    }
  }

  summary.push('');
  summary.push(`**Summary:** ${changesDetected} price diff(s) detected, ${candidatesSubmitted} new review candidate(s) queued.`);
  writeSummary(summary);
}

main().catch((err) => {
  console.error('Daily official price sync failed:', err instanceof Error ? err.message : 'unknown');
  process.exitCode = 1;
});
