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
const state = {
  user: null,
  idToken: null,
  chatModels: [],
  allModels: [],
  activeModel: null,
  autoFallback: true,
  theme: localStorage.getItem("air_theme") || "light",
  messages: [], // {role, content}
  attachment: null, // {name, content}
  currentConversationId: null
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
  clearHistoryBtn: $("#clearHistoryBtn"),
  toolsGrid: $("#toolsGrid"),
  settingsEmail: $("#settingsEmail"),
  signOutBtn: $("#signOutBtn"),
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
function setAutoFallback(value) {
  state.autoFallback = value;
  el.autoFallbackToggle.checked = value;
  el.autoFallbackToggle2.checked = value;
  el.fallbackIndicator.querySelector(".dot").className = "dot " + (value ? "dot-ok" : "dot-warn");
}
el.autoFallbackToggle.addEventListener("change", (e) => setAutoFallback(e.target.checked));
el.autoFallbackToggle2.addEventListener("change", (e) => setAutoFallback(e.target.checked));
setAutoFallback(true);

// ---------------------------------------------------------------------
// Attachment
// ---------------------------------------------------------------------
el.attachBtn.addEventListener("click", () => el.fileInput.click());
el.fileInput.addEventListener("change", async () => {
  const file = el.fileInput.files[0];
  if (!file) return;
  if (file.size > 300 * 1024) {
    toast("ফাইল খুব বড়, ৩০০KB-এর কম ফাইল দিন।");
    el.fileInput.value = "";
    return;
  }
  const text = await file.text();
  state.attachment = { name: file.name, content: text };
  el.attachmentChip.style.display = "inline-flex";
  el.attachmentChip.innerHTML = `📄 ${file.name} <button type="button" id="removeAttachment">✕</button>`;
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

function renderMessage(role, content, meta = null) {
  const row = document.createElement("div");
  row.className = `bubble-row ${role}`;
  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.innerHTML = escapeAndFormat(content);
  row.appendChild(bubble);
  if (meta && meta.switchedFrom) {
    const badge = document.createElement("div");
    badge.className = "switched-badge";
    badge.textContent = `⚡ Auto-switched → ${meta.usedModelLabel}`;
    bubble.appendChild(document.createElement("br"));
    bubble.appendChild(badge);
  }
  el.chatLog.appendChild(row);
  el.chatLog.scrollTop = el.chatLog.scrollHeight;
  return row;
}

function escapeAndFormat(text) {
  const escaped = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  // minimal inline code / code block support
  return escaped
    .replace(/```([\s\S]*?)```/g, (_, code) => `<pre><code>${code}</code></pre>`)
    .replace(/`([^`]+)`/g, "<code>$1</code>");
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

el.askForm.addEventListener("submit", async (e) => {
  e.preventDefault();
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

  let fullText = userText;
  if (state.attachment) {
    fullText += `\n\n--- সংযুক্ত ফাইল: ${state.attachment.name} ---\n${state.attachment.content.slice(0, 6000)}`;
  }

  collapseHero();
  el.views.chat.style.display = "block";
  el.askInput.value = "";
  const attachmentName = state.attachment ? state.attachment.name : null;
  state.attachment = null;
  el.attachmentChip.style.display = "none";
  el.fileInput.value = "";

  renderMessage("user", userText + (attachmentName ? `\n📎 ${attachmentName}` : ""));
  state.messages.push({ role: "user", content: fullText });
  renderTyping();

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
      })
    });
    const data = await res.json();
    removeTyping();

    if (!res.ok) {
      renderMessage("ai", "⚠️ " + (data.error || "একটি এরর হয়েছে।"));
      return;
    }

    state.messages.push({ role: "assistant", content: data.reply });
    const usedModel = state.allModels.find((m) => m.id === data.usedModel);
    renderMessage("ai", data.reply, data.switchedFrom ? { switchedFrom: data.switchedFrom, usedModelLabel: usedModel ? usedModel.label : data.usedModel } : null);

    if (data.switchedFrom) toast(`⚡ রেট-লিমিট ছিল, তাই স্বয়ংক্রিয়ভাবে ${usedModel ? usedModel.label : data.usedModel}-এ পাঠানো হয়েছে।`);

    saveConversation();
  } catch (err) {
    removeTyping();
    renderMessage("ai", "⚠️ নেটওয়ার্ক সমস্যা হয়েছে। আবার চেষ্টা করুন।");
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

async function renderHistory() {
  if (!state.user) {
    el.historyList.innerHTML = `<p class="view-sub">ইতিহাস দেখতে প্রথমে Google দিয়ে সাইন-ইন করুন।</p>`;
    return;
  }

  el.historyList.innerHTML = `<p class="view-sub">লোড হচ্ছে...</p>`;

  let history = [];
  try {
    const snap = await get(historyRef());
    const val = snap.exists() ? snap.val() : {};
    history = Object.entries(val)
      .map(([id, data]) => ({ id, ...data }))
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  } catch (err) {
    el.historyList.innerHTML = `<p class="view-sub">হিস্ট্রি লোড করতে সমস্যা হয়েছে। (${err.message})</p>`;
    return;
  }

  el.historyList.innerHTML = "";
  if (!history.length) {
    el.historyList.innerHTML = `<p class="view-sub">এখনও কোনো ইতিহাস নেই।</p>`;
    return;
  }

  history.forEach((h) => {
    const item = document.createElement("div");
    item.className = "history-item";
    const date = new Date(h.updatedAt).toLocaleString("bn-BD", { dateStyle: "medium", timeStyle: "short" });
    item.innerHTML = `
      <div>
        <div class="h-title">${h.title}</div>
        <div class="h-meta">${date}</div>
      </div>
      <button title="মুছুন">🗑️</button>
    `;
    item.addEventListener("click", (e) => {
      if (e.target.tagName === "BUTTON") return;
      openConversation(h);
    });
    item.querySelector("button").addEventListener("click", async () => {
      try {
        await remove(historyRef(h.id));
        renderHistory();
      } catch (err) {
        toast("মুছতে সমস্যা হয়েছে।");
      }
    });
    el.historyList.appendChild(item);
  });
}

function openConversation(h) {
  state.messages = h.messages;
  state.currentConversationId = h.id;
  el.chatLog.innerHTML = "";
  state.messages.forEach((m) => renderMessage(m.role === "user" ? "user" : "ai", m.content));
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