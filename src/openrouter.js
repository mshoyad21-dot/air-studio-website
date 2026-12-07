// OpenRouter API Client with Automatic Rate-Limit & Error Fallback

import { buildFallbackList } from "./models.js";

async function callSingleModel(apiKey, model, messages, siteUrl, systemPrompt) {
  const fullMessages = systemPrompt
    ? [{ role: "system", content: systemPrompt }, ...messages]
    : messages;

  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": siteUrl || "https://airstudio.salmaakter979445.workers.dev",
      "X-Title": "Air Studio AI Assistant"
    },
    body: JSON.stringify({
      model,
      messages: fullMessages,
      temperature: 0.7,
      max_tokens: 2048
    })
  });

  const text = await res.text();
  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = { error: { message: text } };
  }

  return { ok: res.ok, status: res.status, data: parsed };
}

export async function generateWithFallback({
  apiKey,
  requestedModel,
  messages,
  autoFallback = true,
  siteUrl,
  systemPrompt
}) {
  const startedAt = Date.now();
  const candidates = autoFallback ? buildFallbackList(requestedModel) : [requestedModel];
  const errors = [];

  for (let i = 0; i < candidates.length; i++) {
    const currentModel = candidates[i];
    const result = await callSingleModel(apiKey, currentModel, messages, siteUrl, systemPrompt);

    const content = result.data?.choices?.[0]?.message?.content;
    if (result.ok && content) {
      return {
        ok: true,
        reply: content,
        usedModel: currentModel,
        switchedFrom: currentModel !== requestedModel ? requestedModel : null,
        attempts: i + 1,
        latencyMs: Date.now() - startedAt
      };
    }

    const errMsg = result.data?.error?.message || `HTTP ${result.status}`;
    errors.push({ model: currentModel, status: result.status, message: errMsg });

    if (!autoFallback) {
      return {
        ok: false,
        status: result.status || 502,
        error: `মডেলটি কাজ করছে না (${errMsg})।`,
        errors
      };
    }

    const retryable = [402, 404, 408, 429, 500, 502, 503, 504].includes(result.status);
    if (!retryable) {
      break;
    }
  }

  return {
    ok: false,
    status: 503,
    error: "সবগুলো ফ্রি মডেলেই এই মুহূর্তে লিমিট বা সমস্যা দেখা যাচ্ছে। কিছুক্ষণ পর আবার চেষ্টা করুন।",
    errors
  };
}
