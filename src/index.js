// Air Studio — Cloudflare Worker entrypoint.
// Serves the static frontend (public/) via the ASSETS binding and exposes
// two JSON APIs: GET /api/models and POST /api/chat (Firebase-auth gated).

import { verifyFirebaseIdToken } from "./auth.js";
import { CHAT_MODELS, MODEL_CATALOG } from "./models.js";
import { streamWithFallback } from "./openrouter.js";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...CORS_HEADERS }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    // --- Health check ---
    if (url.pathname === "/api/health" && request.method === "GET") {
      return json({
        status: "ok",
        hasOpenRouterKey: Boolean(env.OPENROUTER_API_KEY),
        chatModelCount: CHAT_MODELS.length,
        totalModelCount: MODEL_CATALOG.length
      });
    }

    // --- Model catalog ---
    if (url.pathname === "/api/models" && request.method === "GET") {
      return json({ chatModels: CHAT_MODELS, allModels: MODEL_CATALOG });
    }

    // --- Chat completion (requires a valid Firebase ID token) ---
    if (url.pathname === "/api/chat" && request.method === "POST") {
      try {
        const authHeader = request.headers.get("Authorization") || "";
        const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

        if (!token) {
          return json({ error: "দয়া করে প্রথমে Google দিয়ে সাইন-ইন করুন।" }, 401);
        }

        // Falls back to this project's id if the dashboard deploy didn't pick
        // up wrangler.jsonc's "vars" (e.g. when pasted via the web Quick Edit
        // editor instead of `wrangler deploy`).
        const projectId = env.FIREBASE_PROJECT_ID || "air-studio-website";

        let user;
        try {
          user = await verifyFirebaseIdToken(token, projectId);
        } catch (authErr) {
          return json(
            { error: "লগইন সেশন সঠিক নয় বা মেয়াদ শেষ হয়েছে। আবার সাইন-ইন করুন।", detail: authErr.message },
            401
          );
        }

        if (!env.OPENROUTER_API_KEY) {
          return json({ error: "সার্ভারে OPENROUTER_API_KEY সেট করা নেই (Cloudflare Secret)।" }, 500);
        }

        const body = await request.json().catch(() => null);
        if (!body) return json({ error: "অনুরোধের বডি সঠিক JSON নয়।" }, 400);

        const requestedModel =
          typeof body.model === "string" && body.model.trim() ? body.model.trim() : CHAT_MODELS[0].id;
        const autoFallback = body.autoFallback !== false;
        const systemPrompt = typeof body.systemPrompt === "string" ? body.systemPrompt.slice(0, 1000) : "";
        const messages = Array.isArray(body.messages) ? body.messages.slice(-40) : [];

        if (messages.length === 0) {
          return json({ error: "মেসেজ খালি হতে পারে না।" }, 400);
        }

        const result = await streamWithFallback({
          apiKey: env.OPENROUTER_API_KEY,
          requestedModel,
          messages,
          autoFallback,
          siteUrl: url.origin,
          systemPrompt
        });

        if (!result.ok) {
          return json({ error: result.error, errors: result.errors }, result.status);
        }

        // Stream OpenRouter's SSE body straight through. The winning model id
        // and whether a fallback switch happened ride along as headers, since
        // the body itself is a raw token stream, not JSON.
        return new Response(result.body, {
          status: 200,
          headers: {
            ...CORS_HEADERS,
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-cache",
            "X-Used-Model": result.usedModel,
            "X-Switched-From": result.switchedFrom || "",
            "Access-Control-Expose-Headers": "X-Used-Model, X-Switched-From"
          }
        });
      } catch (err) {
        return json({ error: "সার্ভারে একটি অপ্রত্যাশিত এরর ঘটেছে।", detail: err.message }, 500);
      }
    }

    // --- Static frontend (public/) ---
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("Not Found", { status: 404 });
  }
};
