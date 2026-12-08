// Air Studio — Model catalog
// Every id is an OpenRouter free-tier model slug. Grouped by category for the
// frontend "Choose AI Model" selector, and flattened into an ordered
// fallback chain the backend walks through on rate-limit / provider errors.

export const MODEL_CATALOG = [
  // ---- Text ----
  { id: "inclusionai/ling-3.2-flash:free", label: "Ling 3.2 Flash", category: "text", icon: "💬", desc: "দ্রুত সাধারণ কথোপকথন" },
  { id: "baidu/ernie-5.5-flash-preview:free", label: "ERNIE 5.5 Flash", category: "text", icon: "💬", desc: "Baidu-র সাধারণ উদ্দেশ্যের মডেল" },
  { id: "recursive/flint-v1.0:free", label: "Flint v1.0", category: "text", icon: "💬", desc: "হালকা, দ্রুত টেক্সট মডেল" },
  { id: "particle-ai/particle-1:free", label: "Particle-1", category: "text", icon: "💬", desc: "সংক্ষিপ্ত, সঠিক উত্তর" },
  { id: "nvidia/nemotron-3.5-lightning:free", label: "Nemotron 3.5 Lightning", category: "text", icon: "💬", desc: "খুব দ্রুত রেসপন্স" },
  { id: "google/gemma-4-26b-a4b-it:free", label: "Gemma 4 26B", category: "text", icon: "💬", desc: "Google-এর ভারসাম্যপূর্ণ মডেল" },
  { id: "google/gemma-4-31b-it:free", label: "Gemma 4 31B", category: "text", icon: "💬", desc: "Google-এর বড় সংস্করণ" },

  // ---- Reasoning ----
  { id: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free", label: "Nemotron Nano Omni Reasoning", category: "reasoning", icon: "🧠", desc: "ধাপে ধাপে চিন্তা করে উত্তর দেয়" },
  { id: "nvidia/nemotron-3-ultra-550b-a55b:free", label: "Nemotron 3 Ultra 550B", category: "reasoning", icon: "🧠", desc: "গভীর বিশ্লেষণের জন্য ভারী মডেল" },

  // ---- Decision ----
  { id: "respan/span-01-lite:free", label: "Span-01 Lite", category: "decision", icon: "⚖️", desc: "দ্রুত সিদ্ধান্ত গ্রহণ" },
  { id: "perplexity/pplx-decider-v1.3:free", label: "PPLX Decider v1.3", category: "decision", icon: "⚖️", desc: "Perplexity-র সিদ্ধান্তদাতা মডেল" },
  { id: "perplexity/pplx-decider-flash-v1.3:free", label: "PPLX Decider Flash", category: "decision", icon: "⚖️", desc: "দ্রুত সংস্করণ" },
  { id: "antdigital/lingdt-decision-fast-1.0:free", label: "LingDT Decision Fast", category: "decision", icon: "⚖️", desc: "অতি দ্রুত সিদ্ধান্ত" },

  // ---- Voice / Creative ----
  { id: "heygen/heygen-voice-1-turbo:free", label: "HeyGen Voice-1 Turbo", category: "voice", icon: "🎙️", desc: "ভয়েস জেনারেশন (শীঘ্রই আসছে)" },
  { id: "fish-audio/s2.1-pro-free:free", label: "Fish Audio S2.1 Pro", category: "voice", icon: "🎙️", desc: "ভয়েস জেনারেশন (শীঘ্রই আসছে)" },
  { id: "recraft/recraft-v4.1-flash-v2:free", label: "Recraft v4.1 Flash", category: "voice", icon: "🎨", desc: "ইমেজ জেনারেশন (শীঘ্রই আসছে)" },

  // ---- Embeddings / Rerank (utility, not shown in chat selector) ----
  { id: "nvidia/nemotron-3-embed-1b:free", label: "Nemotron Embed 1B", category: "embedding", icon: "🧩", desc: "এমবেডিং মডেল" },
  { id: "nvidia/nemotron-3.5-embed-8b:free", label: "Nemotron 3.5 Embed 8B", category: "embedding", icon: "🧩", desc: "এমবেডিং মডেল" },
  { id: "nvidia/nemotron-3.5-embed-1b:free", label: "Nemotron 3.5 Embed 1B", category: "embedding", icon: "🧩", desc: "এমবেডিং মডেল" },
  { id: "nvidia/nemotron-3.5-rerank-8b:free", label: "Nemotron 3.5 Rerank 8B", category: "rerank", icon: "📊", desc: "রিরank মডেল" }
];

// Categories that are valid chat/completion models. Embeddings and rerank
// models don't answer chat completions, so they're excluded from the
// selector and the fallback chain, but kept in the catalog for the
// "View All" modal's info panel.
const CHAT_CATEGORIES = new Set(["text", "reasoning", "decision"]);

export const CHAT_MODELS = MODEL_CATALOG.filter((m) => CHAT_CATEGORIES.has(m.category));

// Ordered fallback chain used by the backend. The user's requested model is
// always tried first (moved to the front), then the rest of this chain in
// order, skipping duplicates.
export const FALLBACK_CHAIN = CHAT_MODELS.map((m) => m.id);

export function buildAttemptOrder(requestedModel) {
  const known = FALLBACK_CHAIN.includes(requestedModel);
  const base = known ? FALLBACK_CHAIN : [requestedModel, ...FALLBACK_CHAIN];
  const ordered = [requestedModel, ...base.filter((id) => id !== requestedModel)];
  // de-dupe while preserving order
  return [...new Set(ordered)];
}
