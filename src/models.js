// Curated OpenRouter Free Model Catalog & Smart Auto-Fallback Chains

export const MODEL_CATALOG = [
  // Text & General Chat Models
  { id: "google/gemma-4-31b-it:free", name: "Gemma 4 31B IT", category: "Text", badge: "Smart", desc: "শক্তিশালী সাধারণ চ্যাট ও বাংলা-ইংরেজি লেখালেখি" },
  { id: "google/gemma-4-26b-a4b-it:free", name: "Gemma 4 26B A4B", category: "Text", badge: "Fast", desc: "দ্রুত ও ব্যালেন্সড উত্তর" },
  { id: "baidu/ernie-5.5-flash-preview:free", name: "ERNIE 5.5 Flash", category: "Text", badge: "Flash", desc: "দ্রুতগতির চ্যাট ও সারসংক্ষেপ" },
  { id: "inclusionai/ling-3.2-flash:free", name: "Ling 3.2 Flash", category: "Text", badge: "Speed", desc: "হালকা ও দ্রুত রেসপন্স" },
  { id: "nvidia/nemotron-3-ultra-550b-a55b:free", name: "Nemotron 3 Ultra 550B", category: "Text", badge: "550B", desc: "বৃহৎ প্যারামিটারের গভীর বিশ্লেষণ" },
  { id: "nvidia/nemotron-3.5-lightning:free", name: "Nemotron 3.5 Lightning", category: "Text", badge: "Lite", desc: "তাৎক্ষণিক প্রশ্নোত্তর" },
  { id: "recursive/flint-v1.0:free", name: "Flint v1.0", category: "Text", badge: "Chat", desc: "দৈনন্দিন কথোপকথন ও ড্রাফটিং" },
  { id: "particle-ai/particle-1:free", name: "Particle 1", category: "Text", badge: "Chat", desc: "সাধারণ এআই অ্যাসিস্ট্যান্ট" },

  // Reasoning & Decision Models
  { id: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free", name: "Nemotron 3 Nano Reasoning", category: "Reasoning", badge: "Think", desc: "ধাপে ধাপে লজিক ও কোডিং বিশ্লেষণ" },
  { id: "perplexity/pplx-decider-v1.3:free", name: "Perplexity Decider v1.3", category: "Decision", badge: "Logic", desc: "সিদ্ধান্ত গ্রহণ ও তুলনামূলক বিশ্লেষণ" },
  { id: "perplexity/pplx-decider-flash-v1.3:free", name: "Perplexity Decider Flash", category: "Decision", badge: "Fast", desc: "দ্রুত ডিসিশন ও ফিল্টারিং" },
  { id: "antdigital/lingdt-decision-fast-1.0:free", name: "LingDT Decision Fast", category: "Decision", badge: "Fast", desc: "তাৎক্ষণিক সিদ্ধান্ত ও শ্রেণিবিন্যাস" },
  { id: "respan/span-01-lite:free", name: "Span 01 Lite", category: "Decision", badge: "Lite", desc: "হালকা ডিসিশন মডেল" },

  // Creative & Specialized Models
  { id: "recraft/recraft-v4.1-flash-v2:free", name: "Recraft v4.1 Flash", category: "Creative", badge: "Design", desc: "ডিজাইন ও ক্রিয়েটিভ আইডিয়া" },
  { id: "heygen/heygen-voice-1-turbo:free", name: "HeyGen Voice 1 Turbo", category: "Voice", badge: "Audio", desc: "ভয়েস ও স্ক্রিপ্ট জেনারেশন" },
  { id: "fish-audio/s2.1-pro-free:free", name: "Fish Audio S2.1 Pro", category: "Voice", badge: "Audio", desc: "অডিও ও স্পিচ অ্যাসিস্ট্যান্ট" }
];

export const FALLBACK_CHAINS = {
  Text: [
    "google/gemma-4-31b-it:free",
    "google/gemma-4-26b-a4b-it:free",
    "baidu/ernie-5.5-flash-preview:free",
    "inclusionai/ling-3.2-flash:free",
    "nvidia/nemotron-3-ultra-550b-a55b:free",
    "nvidia/nemotron-3.5-lightning:free",
    "recursive/flint-v1.0:free",
    "particle-ai/particle-1:free",
    "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free"
  ],
  Reasoning: [
    "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
    "nvidia/nemotron-3-ultra-550b-a55b:free",
    "google/gemma-4-31b-it:free",
    "perplexity/pplx-decider-v1.3:free",
    "google/gemma-4-26b-a4b-it:free"
  ],
  Decision: [
    "perplexity/pplx-decider-v1.3:free",
    "perplexity/pplx-decider-flash-v1.3:free",
    "antdigital/lingdt-decision-fast-1.0:free",
    "respan/span-01-lite:free",
    "google/gemma-4-31b-it:free"
  ]
};

export function buildFallbackList(requestedModel) {
  const meta = MODEL_CATALOG.find((m) => m.id === requestedModel);
  const category = meta?.category;
  const preferredChain = FALLBACK_CHAINS[category] || FALLBACK_CHAINS.Text;
  const allChatIds = MODEL_CATALOG
    .filter((m) => ["Text", "Reasoning", "Decision"].includes(m.category))
    .map((m) => m.id);

  const merged = [requestedModel, ...preferredChain, ...allChatIds];
  return [...new Set(merged)];
}
