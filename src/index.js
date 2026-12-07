// Air Studio — Cloudflare Worker Entrypoint

import { verifyFirebaseIdToken } from "./auth.js";
import { MODEL_CATALOG } from "./models.js";
import { generateWithFallback } from "./openrouter.js";

// Firebase Auth-এর সাইন-ইন helper পেজগুলো নিজের ডোমেইনে reverse-proxy করি।
// এতে authDomain == app origin হয়ে যায়, ফলে Chrome/Safari-এর third-party
// storage block আর লগইন ভাঙতে পারে না।
const FIREBASE_AUTH_HOST = "flutter-ai-playground-dd998.firebaseapp.com";
const PROXY_HEADER_ALLOWLIST = [
  "content-type",
  "accept",
  "accept-language",
  "user-agent",
  "cookie",
  "origin",
  "referer",
  "x-requested-with"
];

async function proxyFirebaseAuth(request, url) {
  const target = new URL(`https://${FIREBASE_AUTH_HOST}${url.pathname}${url.search}`);

  const headers = new Headers();
  for (const name of PROXY_HEADER_ALLOWLIST) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  // Origin/Referer এখন আমাদের ডোমেইনের — firebaseapp.com-এ পাঠানোর দরকার নেই
  headers.delete("origin");
  headers.delete("referer");

  const init = {
    method: request.method,
    headers,
    redirect: "manual"
  };

  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = request.body;
    init.duplex = "half";
  }

  const upstream = await fetch(target.toString(), init);

  const responseHeaders = new Headers(upstream.headers);
  // Set-Cookie-র Domain অ্যাট্রিবিউট আমাদের ডোমেইনে অচল — সরিয়ে দিই
  const setCookie = responseHeaders.get("set-cookie");
  if (setCookie) {
    // শুধু Domain অ্যাট্রিবিউট সরাই — আমাদের ডোমেইনে সেটা অচল
    responseHeaders.set("set-cookie", setCookie.replace(/;\s*domain=[^;]+/gi, ""));
  }
  // একদম Location থাকলে নিজের ডোমেইনে ফিরিয়ে আনি
  const location = responseHeaders.get("Location");
  if (location) {
    responseHeaders.set("Location", location.replace(`https://${FIREBASE_AUTH_HOST}`, url.origin));
  }
  // বাইরের ডোমেইনে যেন cache না হয়
  responseHeaders.delete("strict-transport-security");

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders
  });
}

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

    // Firebase Auth সাইন-ইন helper (/_/auth/handler, iframe, callback ...)
    if (url.pathname.startsWith("/__/auth/")) {
      try {
        return await proxyFirebaseAuth(request, url);
      } catch (err) {
        return new Response("Auth proxy error: " + err.message, { status: 502 });
      }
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
