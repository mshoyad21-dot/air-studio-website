// Air Studio — Cloudflare Worker Entrypoint

import { verifyFirebaseIdToken } from "./auth.js";
import { MODEL_CATALOG } from "./models.js";
import { generateWithFallback } from "./openrouter.js";

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization"
    }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return jsonResponse({ ok: true }, 204);
    }

    if (url.pathname === "/api/health" && request.method === "GET") {
      return jsonResponse({
        status: "ok",
        hasOpenRouterKey: Boolean(env.OPENROUTER_API_KEY),
        modelCount: MODEL_CATALOG.length
      });
    }

    if (url.pathname === "/api/models" && request.method === "GET") {
      return jsonResponse({ models: MODEL_CATALOG });
    }

    if (url.pathname === "/api/chat" && request.method === "POST") {
      try {
        const authHeader = request.headers.get("Authorization") || "";
        const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

        if (!token) {
          return jsonResponse({ error: "দয়া করে প্রথমে Google দিয়ে লগইন করুন।" }, 401);
        }

        let user;
        try {
          user = await verifyFirebaseIdToken(token);
        } catch (authErr) {
          return jsonResponse({
            error: "লগইন সেশন সঠিক নয় বা মেয়াদ শেষ হয়েছে। আবার লগইন করুন।",
            detail: authErr.message
          }, 401);
        }

        if (!env.OPENROUTER_API_KEY) {
          return jsonResponse({ error: "Cloudflare Secret-এ OPENROUTER_API_KEY সেট করা নেই।" }, 500);
        }

        const body = await request.json();
        const requestedModel = body.model || MODEL_CATALOG[0].id;
        const autoFallback = body.autoFallback !== false;
        const systemPrompt = typeof body.systemPrompt === "string" ? body.systemPrompt.slice(0, 1000) : "";
        const messages = Array.isArray(body.messages) ? body.messages : [];

        if (messages.length === 0) {
          return jsonResponse({ error: "মেসেজ খালি হতে পারে না।" }, 400);
        }

        const result = await generateWithFallback({
          apiKey: env.OPENROUTER_API_KEY,
          requestedModel,
          messages,
          autoFallback,
          siteUrl: url.origin,
          systemPrompt
        });

        if (!result.ok) {
          return jsonResponse({ error: result.error, errors: result.errors }, result.status);
        }

        return jsonResponse({
          reply: result.reply,
          usedModel: result.usedModel,
          switchedFrom: result.switchedFrom,
          attempts: result.attempts,
          latencyMs: result.latencyMs,
          userEmail: user.email || null
        });
      } catch (err) {
        return jsonResponse({ error: "সার্ভার এরর ঘটেছে।", detail: err.message }, 500);
      }
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("Not Found", { status: 404 });
  }
};
