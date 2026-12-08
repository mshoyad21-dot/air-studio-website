// Air Studio — OpenRouter chat completion with automatic fallback.
// Tries the requested model first, then walks the fallback chain whenever
// OpenRouter answers with a rate-limit or provider-side error code.

import { buildAttemptOrder } from "./models.js";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

// Status codes worth retrying with the next model in line.
const RETRYABLE_STATUS = new Set([402, 404, 408, 429, 500, 502, 503, 504]);

export async function generateWithFallback({
  apiKey,
  requestedModel,
  messages,
  autoFallback,
  siteUrl,
  systemPrompt
}) {
  const attemptOrder = autoFallback ? buildAttemptOrder(requestedModel) : [requestedModel];
  const errors = [];
  const started = Date.now();

  const finalMessages = systemPrompt
    ? [{ role: "system", content: systemPrompt }, ...messages]
    : messages;

  for (let i = 0; i < attemptOrder.length; i++) {
    const model = attemptOrder[i];
    try {
      const res = await fetch(OPENROUTER_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": siteUrl || "https://air-studio.app",
          "X-Title": "Air Studio"
        },
        body: JSON.stringify({
          model,
          messages: finalMessages,
          temperature: 0.7
        })
      });

      if (!res.ok) {
        const text = await res.text().catch(() => "");
        errors.push({ model, status: res.status, detail: text.slice(0, 300) });

        if (RETRYABLE_STATUS.has(res.status) && i < attemptOrder.length - 1) {
          continue; // try the next model in the chain
        }

        return {
          ok: false,
          status: res.status >= 400 && res.status < 600 ? res.status : 502,
          error: "সব AI মডেল এই মুহূর্তে ব্যস্ত বা অনুপলব্ধ। একটু পরে আবার চেষ্টা করুন।",
          errors
        };
      }

      const data = await res.json();
      const reply = data?.choices?.[0]?.message?.content ?? "";

      if (!reply) {
        errors.push({ model, status: 200, detail: "empty response" });
        if (i < attemptOrder.length - 1) continue;
        return {
          ok: false,
          status: 502,
          error: "AI থেকে কোনো উত্তর পাওয়া যায়নি।",
          errors
        };
      }

      return {
        ok: true,
        reply,
        usedModel: model,
        switchedFrom: model !== requestedModel ? requestedModel : null,
        attempts: errors.length + 1,
        latencyMs: Date.now() - started
      };
    } catch (networkErr) {
      errors.push({ model, status: 0, detail: networkErr.message });
      if (i === attemptOrder.length - 1) {
        return {
          ok: false,
          status: 502,
          error: "নেটওয়ার্ক সমস্যার কারণে AI-তে পৌঁছানো যায়নি।",
          errors
        };
      }
    }
  }

  return {
    ok: false,
    status: 502,
    error: "কোনো মডেল থেকেই উত্তর পাওয়া যায়নি।",
    errors
  };
}
