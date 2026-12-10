// Air Studio — Frontend application logic.
// Firebase Auth (Google) + chat UI wired to the Worker's /api/chat and
// /api/models endpoints. No build step: plain ES modules, loaded from CDN.

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getDatabase,
  ref,
  set,
  get,
  remove
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

// ---- Your Firebase project configuration ----
const firebaseConfig = {
  apiKey: "AIzaSyB4ZaVS_Jfz0u1XdpyonWId6_MLBPBfLjY",
  authDomain: "air-studio-website.firebaseapp.com",
  databaseURL: "https://air-studio-website-default-rtdb.firebaseio.com",
  projectId: "air-studio-website",
  storageBucket: "air-studio-website.firebasestorage.app",
  messagingSenderId: "734387767165",
  appId: "1:734387767165:web:4471f33a5d05c186d6ae14"
};

const firebaseApp = initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);
const googleProvider = new GoogleAuthProvider();
const db = getDatabase(firebaseApp);

// ---------------------------------------------------------------------
// State
// ---------------------------------------------------------------------
function loadSavedSettings() {
  try {
    return JSON.parse(localStorage.getItem("air_settings") || "{}");
  } catch (_) {
    return {};
  }
}
function saveSettings(partial) {
  const current = loadSavedSettings();
  localStorage.setItem("air_settings", JSON.stringify({ ...current, ...partial }));
}
const savedSettings = loadSavedSettings();

const state = {
  user: null,
  idToken: null,
  chatModels: [],
  allModels: [],
  activeModel: null,
  autoFallback: savedSettings.autoFallback !== undefined ? savedSettings.autoFallback : true,
  theme: localStorage.getItem("air_theme") || "light",
  messages: [], // {role, content}
  attachment: null, // {name, content}
  currentConversationId: null,
  isStreaming: false,
  currentAbortController: null,
  currentUtterance: null,
  historyCache: [],
  historySearchQuery: ""
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

// ---------------------------------------------------------------------
// Elements
// ---------------------------------------------------------------------
const el = {
  body: document.body,
  themeToggle: $("#themeToggle"),
  authBtn: $("#authBtn"),
  authBtnLabel: $("#authBtnLabel"),
  userAvatar: $("#userAvatar"),
  fallbackIndicator: $("#fallbackIndicator"),
  heroCard: $("#heroCard"),
  activeModelLabel: $("#activeModelLabel"),
  askForm: $("#askForm"),
  askInput: $("#askInput"),
  attachBtn: $("#attachBtn"),
  askSendBtn: $("#askSendBtn"),
  fileInput: $("#fileInput"),
  micBtn: $("#micBtn"),
  attachmentChip: $("#attachmentChip"),
  modelRow: $("#modelRow"),
  viewAllModelsBtn: $("#viewAllModelsBtn"),
  modelModal: $("#modelModal"),
  closeModelModal: $("#closeModelModal"),
  modelModalBody: $("#modelModalBody"),
  modelSearch: $("#modelSearch"),
  autoFallbackToggle: $("#autoFallbackToggle"),
  autoFallbackToggle2: $("#autoFallbackToggle2"),
  darkModeToggle: $("#darkModeToggle"),
  chatLog: $("#chatLog"),
  historyList: $("#historyList"),
  historySearchInput: $("#historySearchInput"),
  clearHistoryBtn: $("#clearHistoryBtn"),
  toolsGrid: $("#toolsGrid"),
  settingsEmail: $("#settingsEmail"),
  signOutBtn: $("#signOutBtn"),
  exportCurrentChatBtn: $("#exportCurrentChatBtn"),
  ttsToggle: $("#ttsToggle"),
  toast: $("#toast"),
  navBtns: $$(".nav-btn"),
  views: {
    home: $("#view-home"),
    chat: $("#view-chat"),
    history: $("#view-history"),
    tools: $("#view-tools"),
    settings: $("#view-settings")
  }
};

// ---------------------------------------------------------------------
// Toast helper
// ---------------------------------------------------------------------
let toastTimer = null;
function toast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove("show"), 2600);
}

// ---------------------------------------------------------------------
// Theme
// ---------------------------------------------------------------------
function applyTheme(theme) {
  state.theme = theme;
  el.body.setAttribute("data-theme", theme);
  el.themeToggle.textContent = theme === "dark" ? "☀️" : "🌙";
  el.darkModeToggle.checked = theme === "dark";
  localStorage.setItem("air_theme", theme);
}
applyTheme(state.theme);

el.themeToggle.addEventListener("click", () => applyTheme(state.theme === "dark" ? "light" : "dark"));
el.darkModeToggle.addEventListener("change", (e) => applyTheme(e.target.checked ? "dark" : "light"));

// ---------------------------------------------------------------------
// Navigation
// ---------------------------------------------------------------------
el.navBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    const view = btn.dataset.view;
    el.navBtns.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    if (view === "home") {
      el.views.home.style.display = "block";
      el.views.chat.style.display = state.messages.length ? "block" : "none";
    } else {
      el.views.home.style.display = "none";
      el.views.chat.style.display = "none";
    }
    el.views.history.style.display = view === "history" ? "block" : "none";
    el.views.tools.style.display = view === "tools" ? "block" : "none";
    el.views.settings.style.display = view === "settings" ? "block" : "none";
    if (view === "history") renderHistory();
  });
});

// ---------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------
el.authBtn.addEventListener("click", async () => {
  if (state.user) {
    showView_settingsShortcut();
    return;
  }
  try {
    await signInWithPopup(auth, googleProvider);
  } catch (err) {
    toast("গুগল সাইন-ইন ব্যর্থ হয়েছে: " + (err.message || ""));
  }
});

function showView_settingsShortcut() {
  el.navBtns.forEach((b) => b.classList.toggle("active", b.dataset.view === "settings"));
  el.views.home.style.display = "none";
  el.views.chat.style.display = "none";
  el.views.history.style.display = "none";
  el.views.tools.style.display = "none";
  el.views.settings.style.display = "block";
}

el.signOutBtn.addEventListener("click", async () => {
  await signOut(auth);
  toast("সাইন আউট হয়েছে।");
});

onAuthStateChanged(auth, async (user) => {
  state.user = user;
  if (user) {
    state.idToken = await user.getIdToken();
    el.authBtnLabel.textContent = user.displayName ? user.displayName.split(" ")[0] : "Account";
    if (user.photoURL) {
      el.userAvatar.src = user.photoURL;
      el.userAvatar.style.display = "inline-block";
    }
    el.settingsEmail.textContent = user.email || "—";
  } else {
    state.idToken = null;
    el.authBtnLabel.textContent = "Sign in";
    el.userAvatar.style.display = "none";
    el.settingsEmail.textContent = "—";
  }
});

// Keep the ID token fresh for long sessions.
setInterval(async () => {
  if (state.user) {
    try { state.idToken = await state.user.getIdToken(true); } catch (_) { /* ignore */ }
  }
}, 50 * 60 * 1000);

// ---------------------------------------------------------------------
// Models
// ---------------------------------------------------------------------
async function loadModels() {
  try {
    const res = await fetch("/api/models");
    const data = await res.json();
    state.chatModels = data.chatModels || [];
    state.allModels = data.allModels || [];
  } catch (err) {
    // Fallback minimal list if the worker API isn't reachable (e.g. static preview).
    state.chatModels = [{ id: "inclusionai/ling-3.2-flash:free", label: "Ling 3.2 Flash", category: "text", icon: "💬", desc: "" }];
    state.allModels = state.chatModels;
  }
  state.activeModel = state.chatModels[0] || null;
  if (savedSettings.modelId) {
    const saved = state.chatModels.find((m) => m.id === savedSettings.modelId);
    if (saved) state.activeModel = saved;
  }
  renderModelRow();
  renderModelModal();
  updateActiveModelLabel();
}

function updateActiveModelLabel() {
  el.activeModelLabel.textContent = state.activeModel ? state.activeModel.label : "Auto AI";
}

function renderModelRow() {
  el.modelRow.innerHTML = "";
  state.chatModels.forEach((m) => {
    const chip = document.createElement("button");
    chip.className = "model-chip" + (state.activeModel && m.id === state.activeModel.id ? " active" : "");
    chip.innerHTML = `<span>${m.icon || "🤖"}</span><span>${m.label}</span>`;
    chip.addEventListener("click", () => selectModel(m));
    el.modelRow.appendChild(chip);
  });
}

function selectModel(model) {
  state.activeModel = model;
  renderModelRow();
  updateActiveModelLabel();
  closeModal();
  saveSettings({ modelId: model.id });
  toast(`মডেল নির্বাচন করা হয়েছে: ${model.label}`);
}

const CATEGORY_LABELS = {
  text: "Text",
  reasoning: "Reasoning",
  decision: "Decision",
  voice: "Voice / Creative",
  embedding: "Embeddings (utility)",
  rerank: "Rerank (utility)"
};
const CHAT_CATEGORIES = new Set(["text", "reasoning", "decision"]);

function renderModelModal(filter = "") {
  const groups = {};
  state.allModels
    .filter((m) => !filter || m.label.toLowerCase().includes(filter.toLowerCase()) || m.id.toLowerCase().includes(filter.toLowerCase()))
    .forEach((m) => {
      groups[m.category] = groups[m.category] || [];
      groups[m.category].push(m);
    });

  el.modelModalBody.innerHTML = "";
  Object.keys(CATEGORY_LABELS).forEach((cat) => {
    if (!groups[cat] || !groups[cat].length) return;
    const label = document.createElement("div");
    label.className = "model-group-label";
    label.textContent = CATEGORY_LABELS[cat];
    el.modelModalBody.appendChild(label);

    groups[cat].forEach((m) => {
      const chattable = CHAT_CATEGORIES.has(m.category);
      const row = document.createElement("div");
      row.className = "model-option" + (!chattable ? " disabled" : "") + (state.activeModel && m.id === state.activeModel.id ? " selected" : "");
      row.innerHTML = `<span class="mo-icon">${m.icon || "🤖"}</span><span class="mo-text"><strong>${m.label}</strong><small>${m.desc || ""}</small></span>`;
      if (chattable) row.addEventListener("click", () => selectModel(m));
      el.modelModalBody.appendChild(row);
    });
  });
}

el.viewAllModelsBtn.addEventListener("click", () => {
  el.modelModal.classList.add("open");
  el.modelSearch.value = "";
  renderModelModal();
});
el.closeModelModal.addEventListener("click", closeModal);
el.modelModal.addEventListener("click", (e) => { if (e.target === el.modelModal) closeModal(); });
function closeModal() { el.modelModal.classList.remove("open"); }
el.modelSearch.addEventListener("input", (e) => renderModelModal(e.target.value));

// Auto-fallback toggle (synced between home banner and settings)
function setAutoFallback(value, { save = true } = {}) {
  state.autoFallback = value;
  el.autoFallbackToggle.checked = value;
  el.autoFallbackToggle2.checked = value;
  el.fallbackIndicator.querySelector(".dot").className = "dot " + (value ? "dot-ok" : "dot-warn");
  if (save) saveSettings({ autoFallback: value });
}
el.autoFallbackToggle.addEventListener("change", (e) => setAutoFallback(e.target.checked));
el.autoFallbackToggle2.addEventListener("change", (e) => setAutoFallback(e.target.checked));
setAutoFallback(state.autoFallback, { save: false });

// TTS (text-to-speech) on/off toggle, persisted alongside other settings.
state.ttsEnabled = savedSettings.ttsEnabled !== undefined ? savedSettings.ttsEnabled : true;
if (el.ttsToggle) {
  el.ttsToggle.checked = state.ttsEnabled;
  el.ttsToggle.addEventListener("change", (e) => {
    state.ttsEnabled = e.target.checked;
    saveSettings({ ttsEnabled: state.ttsEnabled });
    if (!state.ttsEnabled && window.speechSynthesis) window.speechSynthesis.cancel();
  });
}

// ---------------------------------------------------------------------
// Attachment (text files, PDFs — text extracted client-side, and images —
// sent as multimodal content; works only if the chosen model supports vision)
// ---------------------------------------------------------------------
function fileToDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("ফাইল পড়া যায়নি।"));
    reader.readAsDataURL(file);
  });
}

async function extractPdfText(file) {
  if (!window.pdfjsLib) throw new Error("PDF রিডার লোড হয়নি।");
  const buf = await file.arrayBuffer();
  const pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;
  let text = "";
  const maxPages = Math.min(pdf.numPages, 15);
  for (let p = 1; p <= maxPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    text += content.items.map((it) => it.str).join(" ") + "\n\n";
    if (text.length > 20000) break;
  }
  return text.slice(0, 20000);
}

el.attachBtn.addEventListener("click", () => el.fileInput.click());
el.fileInput.addEventListener("change", async () => {
  const file = el.fileInput.files[0];
  if (!file) return;

  const isImage = file.type.startsWith("image/");
  const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");

  // Images are base64-encoded and saved into the Firebase history record, so
  // they're kept small; PDFs/text just get their extracted text capped later.
  const maxSize = isImage ? 2.5 * 1024 * 1024 : 8 * 1024 * 1024;
  if (file.size > maxSize) {
    toast(isImage ? "ছবি খুব বড়, ২.৫MB-এর কম ছবি দিন।" : "ফাইল খুব বড়, ৮MB-এর কম ফাইল দিন।");
    el.fileInput.value = "";
    return;
  }

  try {
    if (isImage) {
      const dataUrl = await fileToDataURL(file);
      state.attachment = { kind: "image", name: file.name, dataUrl };
    } else if (isPdf) {
      toast("PDF থেকে লেখা বের করা হচ্ছে...");
      const text = await extractPdfText(file);
      state.attachment = { kind: "text", name: file.name, content: text };
    } else {
      const text = await file.text();
      state.attachment = { kind: "text", name: file.name, content: text };
    }
  } catch (err) {
    toast("ফাইল প্রসেস করা যায়নি: " + err.message);
    el.fileInput.value = "";
    return;
  }

  el.attachmentChip.style.display = "inline-flex";
  el.attachmentChip.innerHTML = `${isImage ? "🖼️" : "📄"} ${state.attachment.name} <button type="button" id="removeAttachment">✕</button>`;
  $("#removeAttachment").addEventListener("click", () => {
    state.attachment = null;
    el.attachmentChip.style.display = "none";
    el.fileInput.value = "";
  });
});

// ---------------------------------------------------------------------
// Voice input (Web Speech API)
// ---------------------------------------------------------------------
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognizer = null;
let isRecording = false;

function startVoice() {
  if (!SpeechRecognition) {
    toast("এই ব্রাউজারে ভয়েস ইনপুট সমর্থিত নয়।");
    return;
  }
  recognizer = new SpeechRecognition();
  recognizer.lang = "bn-BD";
  recognizer.interimResults = false;
  recognizer.maxAlternatives = 1;

  recognizer.onstart = () => {
    isRecording = true;
    el.micBtn.classList.add("recording");
  };
  recognizer.onresult = (event) => {
    const transcript = event.results[0][0].transcript;
    el.askInput.value = transcript;
  };
  recognizer.onerror = () => toast("ভয়েস শনাক্ত করা যায়নি, আবার চেষ্টা করুন।");
  recognizer.onend = () => {
    isRecording = false;
    el.micBtn.classList.remove("recording");
    if (el.askInput.value.trim()) el.askForm.requestSubmit();
  };
  recognizer.start();
}

el.micBtn.addEventListener("click", () => {
  if (isRecording && recognizer) {
    recognizer.stop();
  } else {
    startVoice();
  }
});

// ---------------------------------------------------------------------
// Quick actions & tools
// ---------------------------------------------------------------------
$$(".quick-card").forEach((card) => {
  card.addEventListener("click", () => {
    const action = card.dataset.action;
    if (action === "new-chat") startNewChat();
    if (action === "deep-reasoning") {
      const reasoningModel = state.chatModels.find((m) => m.category === "reasoning");
      if (reasoningModel) selectModel(reasoningModel);
      el.askInput.placeholder = "ধাপে ধাপে চিন্তা করে একটি প্রশ্ন লিখুন...";
      el.askInput.focus();
    }
    if (action === "analyze-file") el.fileInput.click();
    if (action === "voice-chat") startVoice();
  });
});

const TOOL_PROMPTS = [
  { icon: "✍️", title: "লেখা ঠিক করুন", prompt: "নিচের লেখাটি ব্যাকরণ ও বানান ঠিক করে দাও:\n\n" },
  { icon: "📝", title: "সারমর্ম তৈরি করুন", prompt: "নিচের লেখার একটি সংক্ষিপ্ত সারমর্ম দাও:\n\n" },
  { icon: "💡", title: "আইডিয়া জেনারেট করুন", prompt: "আমাকে নতুন কিছু আইডিয়া দাও এই বিষয়ে: " },
  { icon: "🌐", title: "অনুবাদ করুন", prompt: "নিচের লেখাটি ইংরেজি থেকে বাংলায় অনুবাদ করো:\n\n" },
  { icon: "📧", title: "ইমেইল লিখুন", prompt: "একটি পেশাদার ইমেইল লিখে দাও এই বিষয়ে: " },
  { icon: "🐞", title: "কোড ডিবাগ করুন", prompt: "নিচের কোডে কী সমস্যা আছে দেখিয়ে ঠিক করে দাও:\n\n" }
];

function renderTools() {
  el.toolsGrid.innerHTML = "";
  TOOL_PROMPTS.forEach((t) => {
    const card = document.createElement("button");
    card.className = "tool-card";
    card.innerHTML = `<span class="t-icon">${t.icon}</span><h4>${t.title}</h4><p>ট্যাপ করে প্রম্পট বসান</p>`;
    card.addEventListener("click", () => {
      el.askInput.value = t.prompt;
      el.navBtns.forEach((b) => b.classList.toggle("active", b.dataset.view === "home"));
      el.views.home.style.display = "block";
      el.views.tools.style.display = "none";
      el.askInput.focus();
    });
    el.toolsGrid.appendChild(card);
  });
}
renderTools();

// ---------------------------------------------------------------------
// Chat
// ---------------------------------------------------------------------
function collapseHero() {
  el.heroCard.classList.add("collapsed");
}
function expandHero() {
  el.heroCard.classList.remove("collapsed");
}

function startNewChat() {
  state.messages = [];
  state.currentConversationId = null;
  el.chatLog.innerHTML = "";
  el.views.chat.style.display = "none";
  expandHero();
  el.askInput.focus();
}

function escapeHtml(text) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function renderUserBubble(bubble, content) {
  if (Array.isArray(content)) {
    const textPart = content.find((c) => c.type === "text");
    const imagePart = content.find((c) => c.type === "image_url");
    bubble.textContent = textPart ? textPart.text : "";
    if (imagePart) {
      const img = document.createElement("img");
      img.src = imagePart.image_url.url;
      img.className = "image-attachment-preview";
      img.alt = "attached image";
      bubble.appendChild(img);
    }
  } else {
    bubble.textContent = content;
  }
}

// Renders Markdown (bold, lists, tables, headings, code blocks...) safely —
// parsed by marked.js, sanitized by DOMPurify, then syntax-highlighted and
// given a per-block "Copy" button. Falls back to plain escaped text if those
// CDN libraries didn't load for some reason.
function renderMarkdownInto(bubble, text) {
  let html;
  try {
    if (window.marked && window.DOMPurify) {
      html = window.DOMPurify.sanitize(window.marked.parse(text, { breaks: true }));
    } else {
      throw new Error("markdown libs unavailable");
    }
  } catch (_) {
    html = escapeHtml(text).replace(/\n/g, "<br>");
  }
  bubble.innerHTML = html;

  bubble.querySelectorAll("pre code").forEach((block) => {
    if (window.hljs) {
      try { window.hljs.highlightElement(block); } catch (_) { /* ignore */ }
    }
    const pre = block.parentElement;
    if (pre && !pre.querySelector(".copy-btn")) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "copy-btn";
      btn.textContent = "Copy";
      btn.addEventListener("click", () => {
        navigator.clipboard.writeText(block.textContent).then(() => {
          btn.textContent = "Copied!";
          setTimeout(() => (btn.textContent = "Copy"), 1500);
        }).catch(() => toast("কপি করা যায়নি।"));
      });
      pre.appendChild(btn);
    }
  });
}

// Strips common Markdown syntax so TTS doesn't read out "asterisk asterisk" etc.
function stripMarkdownForSpeech(text) {
  return text
    .replace(/```[\s\S]*?```/g, " কোড ব্লক ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_#>~-]/g, "")
    .trim();
}

function speakText(text, btn) {
  if (!window.speechSynthesis) {
    toast("এই ব্রাউজারে ভয়েস আউটপুট সমর্থিত নয়।");
    return;
  }
  if (window.speechSynthesis.speaking) {
    window.speechSynthesis.cancel();
    state.currentUtterance = null;
    if (btn) btn.textContent = "🔊 শুনুন";
    return;
  }
  const utter = new SpeechSynthesisUtterance(stripMarkdownForSpeech(text));
  utter.lang = /[ঀ-৿]/.test(text) ? "bn-BD" : "en-US";
  utter.onend = () => {
    state.currentUtterance = null;
    if (btn) btn.textContent = "🔊 শুনুন";
  };
  utter.onerror = () => {
    state.currentUtterance = null;
    if (btn) btn.textContent = "🔊 শুনুন";
  };
  state.currentUtterance = utter;
  if (btn) btn.textContent = "⏹ থামান";
  window.speechSynthesis.speak(utter);
}

function attachBubbleActions(row, role, index) {
  const actions = document.createElement("div");
  actions.className = "bubble-actions";
  if (role === "user") {
    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "bubble-action-btn";
    editBtn.textContent = "✏️ Edit";
    editBtn.addEventListener("click", () => startEditMessage(row, index));
    actions.appendChild(editBtn);
  } else {
    const regenBtn = document.createElement("button");
    regenBtn.type = "button";
    regenBtn.className = "bubble-action-btn";
    regenBtn.textContent = "🔄 Regenerate";
    regenBtn.addEventListener("click", () => regenerateFrom(index));
    actions.appendChild(regenBtn);

    const speakBtn = document.createElement("button");
    speakBtn.type = "button";
    speakBtn.className = "bubble-action-btn";
    speakBtn.textContent = "🔊 শুনুন";
    speakBtn.addEventListener("click", () => {
      const msg = state.messages[index];
      const text = msg && typeof msg.content === "string" ? msg.content : "";
      speakText(text, speakBtn);
    });
    actions.appendChild(speakBtn);
  }
  row.appendChild(actions);
}

function renderMessage(role, content, opts = {}) {
  const { index = null, streaming = false } = opts;
  const row = document.createElement("div");
  row.className = `bubble-row ${role}`;

  const bubble = document.createElement("div");
  bubble.className = "bubble";

  if (role === "user") {
    renderUserBubble(bubble, content);
  } else if (streaming) {
    const cursor = document.createElement("span");
    cursor.className = "stream-cursor";
    bubble.appendChild(cursor);
  } else {
    renderMarkdownInto(bubble, typeof content === "string" ? content : "");
  }

  row.appendChild(bubble);
  if (index !== null && !streaming) attachBubbleActions(row, role, index);

  el.chatLog.appendChild(row);
  el.chatLog.scrollTop = el.chatLog.scrollHeight;
  return { row, bubble };
}

// Redraws the whole chat log from state.messages (used after an edit,
// a regenerate, or when opening a saved conversation from History).
function rerenderChatFromState() {
  el.chatLog.innerHTML = "";
  state.messages.forEach((m, i) => {
    renderMessage(m.role === "user" ? "user" : "ai", m.content, { index: i });
  });
}

function startEditMessage(row, index) {
  const original = state.messages[index];
  if (!original) return;
  const originalText = Array.isArray(original.content)
    ? (original.content.find((c) => c.type === "text") || {}).text || ""
    : original.content;

  const bubble = row.querySelector(".bubble");
  const existingActions = row.querySelector(".bubble-actions");
  if (existingActions) existingActions.remove();

  const textarea = document.createElement("textarea");
  textarea.className = "edit-box";
  textarea.value = originalText;
  bubble.replaceWith(textarea);
  textarea.focus();

  const editActions = document.createElement("div");
  editActions.className = "bubble-actions";
  const saveBtn = document.createElement("button");
  saveBtn.type = "button";
  saveBtn.className = "bubble-action-btn";
  saveBtn.textContent = "✅ Save & Resend";
  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "bubble-action-btn";
  cancelBtn.textContent = "✕ Cancel";
  editActions.appendChild(saveBtn);
  editActions.appendChild(cancelBtn);
  row.appendChild(editActions);

  cancelBtn.addEventListener("click", () => rerenderChatFromState());
  saveBtn.addEventListener("click", async () => {
    const newText = textarea.value.trim();
    if (!newText) return;
    state.messages = state.messages.slice(0, index);
    state.messages.push({ role: "user", content: newText });
    rerenderChatFromState();
    await requestAiReply();
  });
}

async function regenerateFrom(aiIndex) {
  state.messages = state.messages.slice(0, aiIndex);
  rerenderChatFromState();
  await requestAiReply();
}

function renderTyping() {
  const row = document.createElement("div");
  row.className = "bubble-row ai";
  row.id = "typingRow";
  row.innerHTML = `<div class="bubble typing-dots"><span></span><span></span><span></span></div>`;
  el.chatLog.appendChild(row);
  el.chatLog.scrollTop = el.chatLog.scrollHeight;
}
function removeTyping() {
  const row = $("#typingRow");
  if (row) row.remove();
}

function setSendButtonMode(mode) {
  if (!el.askSendBtn) return;
  if (mode === "stop") {
    el.askSendBtn.textContent = "⏹";
    el.askSendBtn.classList.add("stop-mode");
    el.askSendBtn.title = "থামান";
  } else {
    el.askSendBtn.textContent = "➤";
    el.askSendBtn.classList.remove("stop-mode");
    el.askSendBtn.title = "পাঠান";
  }
}

el.askForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (state.isStreaming) {
    if (state.currentAbortController) state.currentAbortController.abort();
    return;
  }
  const text = el.askInput.value.trim();
  if (!text && !state.attachment) return;
  await sendMessage(text);
});

async function sendMessage(userText) {
  if (!state.user) {
    toast("চালিয়ে যেতে প্রথমে Google দিয়ে সাইন-ইন করুন।");
    el.authBtn.click();
    return;
  }

  const attachment = state.attachment;
  let userContent;
  if (attachment && attachment.kind === "image") {
    userContent = [
      { type: "text", text: userText || "এই ছবিটা বিশ্লেষণ করো এবং কী দেখা যাচ্ছে তা বলো।" },
      { type: "image_url", image_url: { url: attachment.dataUrl } }
    ];
  } else {
    let fullText = userText;
    if (attachment && attachment.kind === "text") {
      fullText += `\n\n--- সংযুক্ত ফাইল: ${attachment.name} ---\n${attachment.content.slice(0, 12000)}`;
    }
    userContent = fullText;
  }

  collapseHero();
  el.views.chat.style.display = "block";
  el.askInput.value = "";
  state.attachment = null;
  el.attachmentChip.style.display = "none";
  el.fileInput.value = "";

  const userIndex = state.messages.length;
  state.messages.push({ role: "user", content: userContent });
  renderMessage("user", userContent, { index: userIndex });

  await requestAiReply();
}

// Sends the current state.messages to /api/chat and streams the reply,
// token by token, into a new AI bubble. Used for a fresh send, a
// regenerate, and after an edited message is resent.
async function requestAiReply() {
  renderTyping();

  const controller = new AbortController();
  state.currentAbortController = controller;
  state.isStreaming = true;
  setSendButtonMode("stop");

  let full = "";
  let row = null;
  let bubble = null;
  let aborted = false;

  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${state.idToken}`
      },
      body: JSON.stringify({
        model: state.activeModel ? state.activeModel.id : undefined,
        autoFallback: state.autoFallback,
        messages: state.messages,
        systemPrompt: "তুমি Air Studio-এর একজন সহায়ক AI অ্যাসিস্ট্যান্ট। সংক্ষিপ্ত, স্পষ্ট ও বন্ধুত্বপূর্ণভাবে উত্তর দাও।"
      }),
      signal: controller.signal
    });

    const contentType = res.headers.get("content-type") || "";

    if (!res.ok || contentType.includes("application/json")) {
      removeTyping();
      const data = await res.json().catch(() => ({}));
      renderMessage("ai", "⚠️ " + (data.error || "একটি এরর হয়েছে।"));
      return;
    }

    removeTyping();
    const usedModelId = res.headers.get("X-Used-Model") || "";
    const switchedFrom = res.headers.get("X-Switched-From") || "";
    const usedModel = state.allModels.find((m) => m.id === usedModelId);

    const aiIndex = state.messages.length;
    const rendered = renderMessage("ai", "", { index: aiIndex, streaming: true });
    row = rendered.row;
    bubble = rendered.bubble;

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const parts = buf.split("\n\n");
      buf = parts.pop();
      for (const part of parts) {
        const line = part.trim();
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        try {
          const chunk = JSON.parse(payload);
          const delta = chunk?.choices?.[0]?.delta?.content || "";
          if (delta) {
            full += delta;
            bubble.textContent = full;
            const cursor = document.createElement("span");
            cursor.className = "stream-cursor";
            bubble.appendChild(cursor);
            el.chatLog.scrollTop = el.chatLog.scrollHeight;
          }
        } catch (_) { /* partial chunk straddling a read boundary — ignore */ }
      }
    }

    if (!full) full = "(AI থেকে কোনো উত্তর পাওয়া যায়নি।)";
    renderMarkdownInto(bubble, full);

    if (switchedFrom && usedModel) {
      const badge = document.createElement("div");
      badge.className = "switched-badge";
      badge.textContent = `⚡ Auto-switched → ${usedModel.label}`;
      bubble.appendChild(badge);
      toast(`⚡ রেট-লিমিট ছিল, তাই স্বয়ংক্রিয়ভাবে ${usedModel.label}-এ পাঠানো হয়েছে।`);
    }

    attachBubbleActions(row, "ai", aiIndex);
    state.messages.push({ role: "assistant", content: full });
    saveConversation();
    if (state.ttsEnabled) {
      const speakBtn = row.querySelector(".bubble-actions .bubble-action-btn:nth-child(2)");
      speakText(full, speakBtn);
    }
  } catch (err) {
    if (err.name === "AbortError") {
      aborted = true;
      removeTyping();
      if (bubble) {
        const stoppedText = (full || "") + "\n\n*(⏹ ব্যবহারকারী দ্বারা থামানো হয়েছে)*";
        renderMarkdownInto(bubble, stoppedText);
        if (row) attachBubbleActions(row, "ai", state.messages.length);
        state.messages.push({ role: "assistant", content: full || "(থামানো হয়েছে)" });
        saveConversation();
      }
    } else {
      removeTyping();
      renderMessage("ai", "⚠️ নেটওয়ার্ক সমস্যা হয়েছে। আবার চেষ্টা করুন।");
    }
  } finally {
    state.isStreaming = false;
    state.currentAbortController = null;
    setSendButtonMode("send");
  }
}

// ---------------------------------------------------------------------
// History — stored in Firebase Realtime Database under /users/{uid}/conversations
// ---------------------------------------------------------------------
function historyRef(conversationId) {
  const path = conversationId
    ? `users/${state.user.uid}/conversations/${conversationId}`
    : `users/${state.user.uid}/conversations`;
  return ref(db, path);
}

async function saveConversation() {
  if (state.messages.length < 2 || !state.user) return;

  const firstUserMsg = state.messages.find((m) => m.role === "user");
  const title = firstUserMsg ? firstUserMsg.content.slice(0, 60) : "কথোপকথন";
  const id = state.currentConversationId || "c_" + Date.now();
  state.currentConversationId = id;

  try {
    await set(historyRef(id), {
      title,
      messages: state.messages,
      updatedAt: Date.now()
    });
  } catch (err) {
    toast("হিস্ট্রি Firebase-এ সেভ করা যায়নি।");
  }
}

function downloadConversationAsText(title, messages) {
  const safeTitle = (title || "chat").toString();
  const lines = (messages || []).map((m) => {
    const role = m.role === "user" ? "আপনি" : "AI";
    const text = Array.isArray(m.content)
      ? ((m.content.find((c) => c.type === "text") || {}).text || "")
      : (m.content || "");
    return `**${role}:**\n${text}\n`;
  });
  const blob = new Blob([`# ${safeTitle}\n\n` + lines.join("\n---\n\n")], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  const fileName = safeTitle.replace(/[^\wঀ-৿\- ]/g, "").trim().slice(0, 50) || "chat";
  a.download = `${fileName}.md`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

if (el.exportCurrentChatBtn) {
  el.exportCurrentChatBtn.addEventListener("click", () => {
    if (!state.messages.length) {
      toast("এক্সপোর্ট করার মতো কোনো চ্যাট খোলা নেই।");
      return;
    }
    const firstUserMsg = state.messages.find((m) => m.role === "user");
    const title = firstUserMsg
      ? (typeof firstUserMsg.content === "string" ? firstUserMsg.content : "কথোপকথন").slice(0, 60)
      : "কথোপকথন";
    downloadConversationAsText(title, state.messages);
  });
}

function sortHistory(list) {
  return [...list].sort((a, b) => {
    const pinnedDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
    if (pinnedDiff !== 0) return pinnedDiff;
    return (b.updatedAt || 0) - (a.updatedAt || 0);
  });
}

function renderHistoryList() {
  const q = state.historySearchQuery.trim().toLowerCase();
  const filtered = q
    ? state.historyCache.filter((h) => (h.title || "").toLowerCase().includes(q))
    : state.historyCache;
  const history = sortHistory(filtered);

  el.historyList.innerHTML = "";
  if (!history.length) {
    el.historyList.innerHTML = `<p class="view-sub">${q ? "কোনো মিল পাওয়া যায়নি।" : "এখনও কোনো ইতিহাস নেই।"}</p>`;
    return;
  }

  history.forEach((h) => {
    const item = document.createElement("div");
    item.className = "history-item" + (h.pinned ? " pinned" : "");
    const date = new Date(h.updatedAt).toLocaleString("bn-BD", { dateStyle: "medium", timeStyle: "short" });
    const titleEl = document.createElement("div");
    titleEl.className = "h-title";
    titleEl.textContent = (h.pinned ? "📌 " : "") + h.title;
    const metaEl = document.createElement("div");
    metaEl.className = "h-meta";
    metaEl.textContent = date;
    const textWrap = document.createElement("div");
    textWrap.appendChild(titleEl);
    textWrap.appendChild(metaEl);

    const actionsWrap = document.createElement("div");
    actionsWrap.className = "h-actions";
    const pinBtn = document.createElement("button");
    pinBtn.className = "rename-btn";
    pinBtn.title = h.pinned ? "আনপিন করুন" : "পিন করুন";
    pinBtn.textContent = h.pinned ? "📌" : "📍";
    const exportBtn = document.createElement("button");
    exportBtn.className = "rename-btn";
    exportBtn.title = "এক্সপোর্ট করুন";
    exportBtn.textContent = "⬇️";
    const renameBtn = document.createElement("button");
    renameBtn.className = "rename-btn";
    renameBtn.title = "নাম পরিবর্তন";
    renameBtn.textContent = "✏️";
    const deleteBtn = document.createElement("button");
    deleteBtn.title = "মুছুন";
    deleteBtn.textContent = "🗑️";
    actionsWrap.appendChild(pinBtn);
    actionsWrap.appendChild(exportBtn);
    actionsWrap.appendChild(renameBtn);
    actionsWrap.appendChild(deleteBtn);

    item.appendChild(textWrap);
    item.appendChild(actionsWrap);

    item.addEventListener("click", (e) => {
      if (e.target.tagName === "BUTTON") return;
      openConversation(h);
    });

    pinBtn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const newPinned = !h.pinned;
      try {
        await set(historyRef(h.id + "/pinned"), newPinned);
        h.pinned = newPinned;
        renderHistoryList();
      } catch (err) {
        toast("পিন করা যায়নি।");
      }
    });

    exportBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      downloadConversationAsText(h.title, h.messages);
    });

    renameBtn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const input = document.createElement("input");
      input.className = "rename-input";
      input.value = h.title;
      titleEl.replaceWith(input);
      input.focus();
      input.select();

      const commit = async () => {
        const newTitle = input.value.trim();
        if (newTitle && newTitle !== h.title) {
          try {
            await set(historyRef(h.id + "/title"), newTitle);
            h.title = newTitle;
          } catch (err) {
            toast("নাম বদলানো যায়নি।");
          }
        }
        renderHistoryList();
      };
      input.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") commit();
        if (ev.key === "Escape") renderHistoryList();
      });
      input.addEventListener("blur", commit);
    });

    deleteBtn.addEventListener("click", async (e) => {
      e.stopPropagation();
      try {
        await remove(historyRef(h.id));
        state.historyCache = state.historyCache.filter((x) => x.id !== h.id);
        renderHistoryList();
      } catch (err) {
        toast("মুছতে সমস্যা হয়েছে।");
      }
    });

    el.historyList.appendChild(item);
  });
}

if (el.historySearchInput) {
  el.historySearchInput.addEventListener("input", (e) => {
    state.historySearchQuery = e.target.value;
    renderHistoryList();
  });
}

async function renderHistory() {
  if (!state.user) {
    el.historyList.innerHTML = `<p class="view-sub">ইতিহাস দেখতে প্রথমে Google দিয়ে সাইন-ইন করুন।</p>`;
    return;
  }

  el.historyList.innerHTML = `<p class="view-sub">লোড হচ্ছে...</p>`;

  try {
    const snap = await get(historyRef());
    const val = snap.exists() ? snap.val() : {};
    state.historyCache = Object.entries(val).map(([id, data]) => ({ id, ...data }));
  } catch (err) {
    el.historyList.innerHTML = `<p class="view-sub">হিস্ট্রি লোড করতে সমস্যা হয়েছে। (${err.message})</p>`;
    return;
  }

  renderHistoryList();
}

function openConversation(h) {
  state.messages = h.messages;
  state.currentConversationId = h.id;
  rerenderChatFromState();
  collapseHero();
  el.navBtns.forEach((b) => b.classList.toggle("active", b.dataset.view === "home"));
  el.views.home.style.display = "block";
  el.views.history.style.display = "none";
  el.views.chat.style.display = "block";
}

el.clearHistoryBtn.addEventListener("click", async () => {
  if (!state.user) {
    toast("প্রথমে সাইন-ইন করুন।");
    return;
  }
  try {
    await remove(historyRef());
    renderHistory();
    toast("সব ইতিহাস Firebase থেকে মুছে ফেলা হয়েছে।");
  } catch (err) {
    toast("মুছতে সমস্যা হয়েছে।");
  }
});

// ---------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------
loadModels();
