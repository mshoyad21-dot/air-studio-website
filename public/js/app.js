import { loginWithGoogle, logoutUser, subscribeAuth, processRedirectResult } from "./firebase-auth.js";
import { renderMarkdown } from "./markdown.js";
import { startSpeechRecognition, speakText } from "./voice.js";

// App State
let currentUser = null;
let selectedModel = localStorage.getItem("airstudio_model") || "google/gemma-4-31b-it:free";
let autoFallback = localStorage.getItem("airstudio_autofallback") !== "false";
let voiceLang = localStorage.getItem("airstudio_voicelang") || "bn-BD";
let customSystemPrompt = localStorage.getItem("airstudio_sysprompt") || "";
let allModels = [];
let conversation = [];
let attachedText = "";
let attachedName = "";
let activeCategory = "All";

// DOM Elements
const heroSection = document.getElementById("heroSection");
const activeChatBar = document.getElementById("activeChatBar");
const activeModelLabel = document.getElementById("activeModelLabel");
const chatMessages = document.getElementById("chatMessages");
const chatForm = document.getElementById("chatForm");
const chatInput = document.getElementById("chatInput");
const sendBtn = document.getElementById("sendBtn");

const googleLoginBtn = document.getElementById("googleLoginBtn");
const modalGoogleLoginBtn = document.getElementById("modalGoogleLoginBtn");
const logoutBtn = document.getElementById("logoutBtn");
const userProfileChip = document.getElementById("userProfileChip");
const userAvatar = document.getElementById("userAvatar");
const userName = document.getElementById("userName");
const loginPromptModal = document.getElementById("loginPromptModal");

const quickModelPills = document.getElementById("quickModelPills");
const modelsModal = document.getElementById("modelsModal");
const allModelsList = document.getElementById("allModelsList");
const modelCategoryTabs = document.getElementById("modelCategoryTabs");
const modelSearchInput = document.getElementById("modelSearchInput");

const autoFallbackToggle = document.getElementById("autoFallbackToggle");
const darkModeToggle = document.getElementById("darkModeToggle");
const voiceLangSelect = document.getElementById("voiceLangSelect");
const systemPromptInput = document.getElementById("systemPromptInput");
const settingsCurrentModel = document.getElementById("settingsCurrentModel");

// Theme
function applyTheme(theme) {
  document.body.setAttribute("data-theme", theme);
  localStorage.setItem("airstudio_theme", theme);
  darkModeToggle.checked = theme === "dark";
  document.getElementById("moonIcon").classList.toggle("hidden", theme === "dark");
  document.getElementById("sunIcon").classList.toggle("hidden", theme !== "dark");
}
applyTheme(localStorage.getItem("airstudio_theme") || "light");

document.getElementById("themeToggleBtn").onclick = () => {
  applyTheme(document.body.getAttribute("data-theme") === "dark" ? "light" : "dark");
};
darkModeToggle.onchange = (e) => applyTheme(e.target.checked ? "dark" : "light");

// Settings Bindings
autoFallbackToggle.checked = autoFallback;
autoFallbackToggle.onchange = (e) => {
  autoFallback = e.target.checked;
  localStorage.setItem("airstudio_autofallback", String(autoFallback));
};
voiceLangSelect.value = voiceLang;
voiceLangSelect.onchange = (e) => {
  voiceLang = e.target.value;
  localStorage.setItem("airstudio_voicelang", voiceLang);
};
systemPromptInput.value = customSystemPrompt;
systemPromptInput.oninput = (e) => {
  customSystemPrompt = e.target.value;
  localStorage.setItem("airstudio_sysprompt", customSystemPrompt);
};

// Auth
const LOGIN_LABELS = ["লগইন", "Log in"];

function setLoginBusy(busy) {
  [googleLoginBtn, modalGoogleLoginBtn].forEach((btn) => {
    if (!btn) return;
    btn.disabled = busy;
    const span = btn.querySelector("span");
    if (span) {
      if (busy) {
        if (!span.dataset.original) span.dataset.original = span.textContent;
        span.textContent = "অপেক্ষা করুন…";
      } else if (span.dataset.original) {
        span.textContent = span.dataset.original;
      }
    }
  });
}

function loginErrorMessage(err) {
  const code = (err && err.code) || "";
  if (code === "auth/unauthorized-domain")
    return "এই ডোমেইনটি Firebase-এ অনুমোদিত নয়। Firebase Console → Authentication → Settings → Authorized domains-এ " + location.hostname + " যোগ করুন।";
  if (code === "auth/operation-not-allowed")
    return "Google সাইন-ইন চালু নেই। Firebase Console → Authentication → Sign-in method → Google → Enable করুন।";
  if (code === "auth/popup-blocked")
    return "ব্রাউজার পপআপ আটকে দিয়েছে। পপআপ allow করে আবার চেষ্টা করুন।";
  if (code === "auth/popup-closed-by-user")
    return "লগইন উইন্ডো বন্ধ হয়ে গেছে। আবার চেষ্টা করুন।";
  if (code === "auth/network-request-failed")
    return "নেটওয়ার্ক সমস্যা। ইন্টারনেট চেক করে আবার চেষ্টা করুন।";
  if (code === "auth/too-many-requests")
    return "অনেকবার চেষ্টা হয়েছে, কিছুক্ষণ পরে আবার চেষ্টা করুন।";
  return (err && err.message) || "অজানা সমস্যা";
}

async function handleLogin() {
  setLoginBusy(true);
  try {
    await loginWithGoogle();
    // redirect হলে পেজ রিলোড হবে — নিচের কোড চললেও ক্ষতি নেই
    loginPromptModal.classList.add("hidden");
  } catch (err) {
    console.error("Login error:", err);
    alert("লগইন করতে সমস্যা হয়েছে: " + loginErrorMessage(err));
  } finally {
    setLoginBusy(false);
  }
}
googleLoginBtn.onclick = handleLogin;
modalGoogleLoginBtn.onclick = handleLogin;
logoutBtn.onclick = () => logoutUser();
document.getElementById("closeLoginModal").onclick = () => loginPromptModal.classList.add("hidden");

// Redirect থেকে ফিরে আসার ফলাফল (মোবাইলে মূল লগইন পথ)
processRedirectResult()
  .then((user) => {
    if (user) {
      loginPromptModal.classList.add("hidden");
    }
  })
  .catch((err) => {
    // getRedirectResult-এ এরর হলেই আগের মতোই normal state-এ থাকি
    console.warn("Redirect processing failed:", err);
    if (err && err.code === "auth/unauthorized-domain") {
      alert(loginErrorMessage(err));
    }
  });

let authResolvedOnce = false;
const authArea = document.getElementById("authArea");
subscribeAuth((user) => {
  currentUser = user;
  authArea.classList.add("auth-ready");
  if (user) {
    googleLoginBtn.classList.add("hidden");
    userProfileChip.classList.remove("hidden");
    userAvatar.src = user.photoURL || "";
    userName.textContent = user.displayName || user.email;
    loginPromptModal.classList.add("hidden");
  } else {
    googleLoginBtn.classList.remove("hidden");
    userProfileChip.classList.add("hidden");
  }
  authResolvedOnce = true;
});

// Models
async function loadModels() {
  try {
    const res = await fetch("/api/models");
    const data = await res.json();
    allModels = data.models || [];
  } catch {
    allModels = [
      { id: "google/gemma-4-31b-it:free", name: "Gemma 4 31B IT", category: "Text", badge: "Smart", desc: "General Chat" }
    ];
  }
  renderQuickModels();
  renderAllModelsModal();
}

function selectModel(id) {
  selectedModel = id;
  localStorage.setItem("airstudio_model", id);
  const found = allModels.find((m) => m.id === id);
  activeModelLabel.textContent = found ? found.name : id;
  settingsCurrentModel.textContent = id;
  renderQuickModels();
  renderAllModelsModal();
}

function renderQuickModels() {
  const found = allModels.find((m) => m.id === selectedModel);
  activeModelLabel.textContent = found ? found.name : selectedModel;
  settingsCurrentModel.textContent = selectedModel;

  const topFive = allModels.slice(0, 5);
  if (found && !topFive.some((m) => m.id === selectedModel)) {
    topFive.unshift(found);
  }
  quickModelPills.innerHTML = "";
  topFive.forEach((m) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `model-pill ${m.id === selectedModel ? "active" : ""}`;
    btn.textContent = m.name;
    btn.onclick = () => selectModel(m.id);
    quickModelPills.appendChild(btn);
  });
}

function renderAllModelsModal() {
  const cats = ["All", ...new Set(allModels.map((m) => m.category))];
  modelCategoryTabs.innerHTML = "";
  cats.forEach((c) => {
    const b = document.createElement("button");
    b.className = `cat-tab ${activeCategory === c ? "active" : ""}`;
    b.textContent = c;
    b.onclick = () => {
      activeCategory = c;
      renderAllModelsModal();
    };
    modelCategoryTabs.appendChild(b);
  });

  const q = modelSearchInput.value.toLowerCase().trim();
  const filtered = allModels.filter((m) => {
    const matchCat = activeCategory === "All" || m.category === activeCategory;
    const matchQ = !q || m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  allModelsList.innerHTML = "";
  filtered.forEach((m) => {
    const row = document.createElement("button");
    row.className = `model-row ${m.id === selectedModel ? "active" : ""}`;
    row.innerHTML = `
      <div>
        <strong>${m.name}</strong>
        <small>${m.id} ${m.desc ? "• " + m.desc : ""}</small>
      </div>
      <span class="badge-tag">${m.badge}</span>
    `;
    row.onclick = () => {
      selectModel(m.id);
      modelsModal.classList.add("hidden");
    };
    allModelsList.appendChild(row);
  });
}

document.getElementById("viewAllModelsBtn").onclick = () => modelsModal.classList.remove("hidden");
document.getElementById("heroModelBadge").onclick = () => modelsModal.classList.remove("hidden");
document.getElementById("openModelsFromBanner").onclick = () => modelsModal.classList.remove("hidden");
document.getElementById("settingsChangeModelBtn").onclick = () => modelsModal.classList.remove("hidden");
document.getElementById("statusBellBtn").onclick = () => modelsModal.classList.remove("hidden");
document.getElementById("closeModelsModal").onclick = () => modelsModal.classList.add("hidden");
modelSearchInput.oninput = renderAllModelsModal;

// Chat Rendering
function appendMessage(role, text, meta = {}) {
  heroSection.classList.add("hidden");
  activeChatBar.classList.remove("hidden");
  chatMessages.classList.remove("hidden");

  const row = document.createElement("div");
  row.className = `msg-row ${role}`;

  const bubble = document.createElement("div");
  bubble.className = "msg-bubble";
  if (role === "ai") {
    bubble.innerHTML = renderMarkdown(text);
    bubble.querySelectorAll(".copy-code-btn").forEach((btn) => {
      btn.onclick = () => {
        const code = btn.closest(".code-block-wrap").querySelector("code").innerText;
        navigator.clipboard.writeText(code);
        btn.textContent = "Copied!";
        setTimeout(() => (btn.textContent = "Copy"), 1500);
      };
    });
  } else {
    bubble.textContent = text;
  }
  row.appendChild(bubble);

  if (role === "ai" && !meta.isTyping) {
    const info = document.createElement("div");
    info.className = "msg-meta";

    if (meta.usedModel) {
      const mSpan = document.createElement("span");
      mSpan.textContent = meta.usedModel;
      info.appendChild(mSpan);
    }
    if (meta.switchedFrom) {
      const badge = document.createElement("span");
      badge.className = "switch-badge";
      badge.textContent = `⚡ অটো-সুইচ (${meta.switchedFrom} থেকে)`;
      info.appendChild(badge);
    }

    const speakBtn = document.createElement("button");
    speakBtn.className = "msg-tool-btn";
    speakBtn.textContent = "🔊 শুনুন";
    speakBtn.onclick = () => speakText(text, voiceLang);
    info.appendChild(speakBtn);

    const copyBtn = document.createElement("button");
    copyBtn.className = "msg-tool-btn";
    copyBtn.textContent = "📋 কপি";
    copyBtn.onclick = () => {
      navigator.clipboard.writeText(text);
      copyBtn.textContent = "✓ কপিড";
      setTimeout(() => (copyBtn.textContent = "📋 কপি"), 1500);
    };
    info.appendChild(copyBtn);

    row.appendChild(info);
  }

  chatMessages.appendChild(row);
  chatMessages.scrollTop = chatMessages.scrollHeight;
  return row;
}

function resetChat() {
  conversation = [];
  chatMessages.innerHTML = "";
  chatMessages.classList.add("hidden");
  activeChatBar.classList.add("hidden");
  heroSection.classList.remove("hidden");
}

document.getElementById("resetChatBtn").onclick = resetChat;
document.getElementById("qaNewChat").onclick = () => {
  resetChat();
  chatInput.focus();
};

document.getElementById("exportChatBtn").onclick = () => {
  if (conversation.length === 0) return;
  const content = conversation.map((m) => `### ${m.role.toUpperCase()}\n${m.content}\n`).join("\n");
  const blob = new Blob([content], { type: "text/markdown" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `air-studio-chat-${Date.now()}.md`;
  a.click();
};

// History
function saveHistorySession(title, messages) {
  const items = JSON.parse(localStorage.getItem("airstudio_history") || "[]");
  items.unshift({
    title: title.slice(0, 60),
    time: new Date().toLocaleString("bn-BD"),
    messages: messages.slice(-20)
  });
  localStorage.setItem("airstudio_history", JSON.stringify(items.slice(0, 25)));
  renderHistory();
}

function renderHistory() {
  const list = document.getElementById("historyList");
  const items = JSON.parse(localStorage.getItem("airstudio_history") || "[]");
  if (items.length === 0) {
    list.innerHTML = `<p class="muted">এখনো কোনো চ্যাট হিস্ট্রি নেই।</p>`;
    return;
  }
  list.innerHTML = "";
  items.forEach((it) => {
    const div = document.createElement("div");
    div.className = "history-item";
    div.innerHTML = `<strong>${it.title}</strong><span>${it.time} • ${it.messages?.length || 0} মেসেজ</span>`;
    div.onclick = () => {
      switchTab("home");
      resetChat();
      conversation = it.messages || [];
      conversation.forEach((m) => appendMessage(m.role === "assistant" ? "ai" : "user", m.content));
    };
    list.appendChild(div);
  });
}

document.getElementById("clearHistoryBtn").onclick = () => {
  localStorage.removeItem("airstudio_history");
  renderHistory();
};

// Submit Chat
chatForm.onsubmit = async (e) => {
  e.preventDefault();
  const rawText = chatInput.value.trim();
  if (!rawText && !attachedText) return;

  if (!currentUser) {
    loginPromptModal.classList.remove("hidden");
    return;
  }

  const fullPrompt = attachedText
    ? `${rawText || "এই ফাইলটি বিশ্লেষণ করো:"}\n\n[ফাইল: ${attachedName}]\n${attachedText.slice(0, 14000)}`
    : rawText;

  chatInput.value = "";
  attachedText = "";
  attachedName = "";
  document.getElementById("attachedFilePill").classList.add("hidden");

  appendMessage("user", rawText || `📄 ${attachedName}`);
  conversation.push({ role: "user", content: fullPrompt });

  const typingRow = appendMessage("ai", "চিন্তা করছি...", { isTyping: true });
  sendBtn.disabled = true;

  try {
    const idToken = await currentUser.getIdToken();
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${idToken}`
      },
      body: JSON.stringify({
        model: selectedModel,
        autoFallback,
        systemPrompt: customSystemPrompt,
        messages: conversation.slice(-12)
      })
    });

    const data = await res.json();
    typingRow.remove();

    if (!res.ok) {
      appendMessage("ai", `দুঃখিত: ${data.error || "রিকোয়েস্ট ব্যর্থ হয়েছে।"}`);
    } else {
      conversation.push({ role: "assistant", content: data.reply });
      appendMessage("ai", data.reply, {
        usedModel: data.usedModel,
        switchedFrom: data.switchedFrom
      });
      saveHistorySession(rawText || attachedName, conversation);
    }
  } catch {
    typingRow.remove();
    appendMessage("ai", "নেটওয়ার্ক সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।");
  } finally {
    sendBtn.disabled = false;
  }
};

// File Attachment
document.getElementById("fileAttachInput").onchange = async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  attachedText = await file.text();
  attachedName = file.name;
  document.getElementById("attachedFileName").textContent = `📄 ${file.name}`;
  document.getElementById("attachedFilePill").classList.remove("hidden");
};
document.getElementById("removeAttachedBtn").onclick = () => {
  attachedText = "";
  attachedName = "";
  document.getElementById("attachedFilePill").classList.add("hidden");
};

// Voice
const voiceBtn = document.getElementById("voiceInputBtn");
function triggerVoice() {
  startSpeechRecognition({
    lang: voiceLang,
    onStart: () => voiceBtn.classList.add("recording"),
    onResult: (t) => {
      chatInput.value = t;
      chatInput.focus();
    },
    onEnd: () => voiceBtn.classList.remove("recording"),
    onError: (msg) => {
      voiceBtn.classList.remove("recording");
      alert(msg);
    }
  });
}
voiceBtn.onclick = triggerVoice;
document.getElementById("qaVoice").onclick = triggerVoice;

document.getElementById("qaReasoning").onclick = () => {
  selectModel("nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free");
  chatInput.placeholder = "লজিক বা রিজনিং প্রশ্ন লিখুন...";
  chatInput.focus();
};
document.getElementById("qaAnalyzeFile").onclick = () => {
  document.getElementById("fileAttachInput").click();
};

document.querySelectorAll(".tool-item").forEach((btn) => {
  btn.onclick = () => {
    switchTab("home");
    chatInput.value = btn.getAttribute("data-prompt");
    chatInput.focus();
  };
});

function switchTab(name) {
  document.querySelectorAll(".tab-view").forEach((v) => v.classList.remove("active"));
  document.querySelectorAll(".nav-item").forEach((n) => n.classList.remove("active"));
  document.getElementById(`tab-${name}`).classList.add("active");
  document.querySelector(`.nav-item[data-tab="${name}"]`).classList.add("active");
}
document.querySelectorAll(".nav-item").forEach((btn) => {
  btn.onclick = () => switchTab(btn.getAttribute("data-tab"));
});

loadModels();
renderHistory();
