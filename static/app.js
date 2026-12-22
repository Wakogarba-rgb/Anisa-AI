
/* =====================================================
   ANISA AI 2.2 — MAIN APPLICATION
   ===================================================== */

const $ = (id) => document.getElementById(id);

const pages = [...document.querySelectorAll(".page")];
const navItems = [...document.querySelectorAll("[data-page]")];

const pageName = $("page-name");
const sidebar = $("sidebar");

const names = {
  home: "Home",
  ai: "ANISA AI",
  shorts: "ANISA Shorts",
  tv: "ANISA TV",
  social: "ANISA Social",
  learn: "ANISA Learn",
  market: "ANISA Market",
  wallet: "ANISA Wallet",
  games: "ANISA Games"
};

let supabaseClient = null;
let currentUser = null;
let currentImage = null;
let chatHistory = [];
let isRegistering = false;

const STORAGE_KEY = "anisa_ai_chat_history";

/* =====================================================
   PAGE NAVIGATION
   ===================================================== */

function showPage(name) {
  if (!names[name]) return;

  pages.forEach(page => {
    page.classList.toggle("active", page.id === `page-${name}`);
  });

  navItems.forEach(item => {
    item.classList.toggle("active", item.dataset.page === name);
  });

  if (pageName) pageName.textContent = names[name];

  sidebar?.classList.remove("open");

  window.scrollTo({ top: 0, behavior: "smooth" });
}

navItems.forEach(item => {
  item.addEventListener("click", () => showPage(item.dataset.page));
});

$("mobile-menu")?.addEventListener("click", () => {
  sidebar?.classList.toggle("open");
});

/* =====================================================
   CHAT INTERFACE
   ===================================================== */

const chat = $("chat");
const messageInput = $("message");
const chatForm = $("chat-form");
const intro = $("intro");

function addMessage(role, content) {
  const wrapper = document.createElement("div");
  wrapper.className = `message ${role === "user" ? "user-message" : "assistant-message"}`;

  const label = document.createElement("strong");
  label.textContent = role === "user" ? "You" : "ANISA AI";

  const body = document.createElement("div");
  body.className = "message-content";
  body.textContent = content;

  wrapper.append(label, body);
  chat?.appendChild(wrapper);

  if (intro) intro.hidden = true;

  chat?.scrollTo({
    top: chat.scrollHeight,
    behavior: "smooth"
  });
}

function setLoading(loading) {
  const send = $("send");
  if (!send) return;

  send.disabled = loading;
  send.textContent = loading ? "..." : "Ergi ↑";
}

function getLanguage() {
  return $("language")?.value || "auto";
}

async function sendMessage(text) {
  const prompt = (text || "").trim();

  if (!prompt && !currentImage) {
    messageInput?.focus();
    return;
  }

  if (prompt.length > 5000) {
    alert("Ergaan kee dheerateera. Maaloo gabaabsi.");
    return;
  }

  const previousImage = currentImage;

  if (prompt) addMessage("user", prompt);
  else if (previousImage) addMessage("user", "Suuraa ergame.");

  const oldHistory = chatHistory.slice(-8);

  chatHistory.push({
    role: "user",
    content: prompt || "Suuraa xiinxali."
  });

  if (messageInput) messageInput.value = "";

  setLoading(true);

  try {
    let response;

    if (previousImage) {
      const formData = new FormData();
      formData.append("image", previousImage);
      formData.append("message", prompt);
      formData.append("language", getLanguage());

      response = await fetch("/api/analyze-image", {
        method: "POST",
        body: formData
      });

      clearSelectedImage();
    } else {
      response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          message: prompt,
          language: getLanguage(),
          history: oldHistory
        })
      });
    }

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Rakkoon uumameera.");
    }

    const answer = data.answer || "Deebiin hin argamne.";

    addMessage("assistant", answer);

    chatHistory.push({
      role: "assistant",
      content: answer
    });

    saveChatHistory();

  } catch (error) {
    addMessage(
      "assistant",
      error.message || "Dhiifama, irra deebi'ii yaali."
    );
  } finally {
    setLoading(false);
    messageInput?.focus();
  }
}

chatForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  await sendMessage(messageInput?.value || "");
});

messageInput?.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    chatForm?.requestSubmit();
  }
});

document.querySelectorAll(".suggestion").forEach(button => {
  button.addEventListener("click", () => {
    showPage("ai");
    sendMessage(button.textContent.trim());
  });
});

/* =====================================================
   NEW CHAT
   ===================================================== */

$("new-chat")?.addEventListener("click", () => {
  chatHistory = [];
  if (chat) chat.innerHTML = "";
  if (intro) intro.hidden = false;
  if (messageInput) messageInput.value = "";

  clearSelectedImage();
  saveChatHistory();
});

/* =====================================================
   CHAT HISTORY — LOCAL STORAGE
   ===================================================== */

function saveChatHistory() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(chatHistory));
  } catch (error) {
    console.warn("History could not be saved:", error);
  }

  renderHistory();
}

function renderHistory() {
  const list = $("history-list");
  const empty = $("history-empty");

  if (!list) return;

  list.innerHTML = "";

  if (!chatHistory.length) {
    if (empty) empty.hidden = false;
    return;
  }

  if (empty) empty.hidden = true;

  const conversations = [];

  for (let i = 0; i < chatHistory.length; i += 2) {
    const item = chatHistory[i];
    if (item?.role === "user") conversations.push(item);
  }

  conversations.slice().reverse().forEach(item => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "history-item";
    button.textContent = item.content.slice(0, 65);

    button.addEventListener("click", () => {
      if (messageInput) messageInput.value = item.content;
      showPage("ai");
      messageInput?.focus();
    });

    list.appendChild(button);
  });
}

try {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
  if (Array.isArray(saved)) chatHistory = saved;
} catch {
  chatHistory = [];
}

renderHistory();

$("toggle-history")?.addEventListener("click", () => {
  const panel = $("history-panel");
  if (!panel) return;

  panel.hidden = !panel.hidden;

  $("toggle-history").setAttribute(
    "aria-expanded",
    String(!panel.hidden)
  );
});

/* =====================================================
   IMAGE UPLOAD
   ===================================================== */

$("image-button")?.addEventListener("click", () => {
  $("image-input")?.click();
});

$("image-input")?.addEventListener("change", event => {
  const file = event.target.files?.[0];
  if (!file) return;

  if (!file.type.startsWith("image/")) {
    alert("Maaloo suuraa filadhu.");
    return;
  }

  if (file.size > 5 * 1024 * 1024) {
    alert("Suuraan 5MB ol ta'uu hin qabu.");
    event.target.value = "";
    return;
  }

  currentImage = file;

  const preview = $("image-preview");
  const image = $("selected-image");

  if (preview && image) {
    image.src = URL.createObjectURL(file);
    preview.hidden = false;
  }
});

function clearSelectedImage() {
  currentImage = null;

  const preview = $("image-preview");
  const image = $("selected-image");
  const input = $("image-input");

  if (image?.src.startsWith("blob:")) {
    URL.revokeObjectURL(image.src);
  }

  if (preview) preview.hidden = true;
  if (image) image.removeAttribute("src");
  if (input) input.value = "";
}

$("remove-image")?.addEventListener("click", clearSelectedImage);

/* =====================================================
   VOICE INPUT
   ===================================================== */

const SpeechRecognition =
  window.SpeechRecognition || window.webkitSpeechRecognition;

let recognition = null;

if (SpeechRecognition) {
  recognition = new SpeechRecognition();
  recognition.continuous = false;
  recognition.interimResults = false;

  recognition.onstart = () => {
    if ($("voice-status")) {
      $("voice-status").textContent = "🎙️ Amma dubbachaa jirta...";
    }
  };

  recognition.onresult = event => {
    const result = event.results[0][0].transcript;

    if (messageInput) {
      messageInput.value =
        `${messageInput.value} ${result}`.trim();
    }
  };

  recognition.onerror = () => {
    if ($("voice-status")) {
      $("voice-status").textContent = "Sagaleen hin hojjenne. Irra deebi'i.";
    }
  };

  recognition.onend = () => {
    if ($("voice-status")) {
      $("voice-status").textContent = "🎙️ Microphone fayyadamuuf cuqaasi.";
    }
  };
}

$("voice-input")?.addEventListener("click", () => {
  if (!recognition) {
    alert("Browser kee voice recognition hin deeggaru. Chrome fayyadami.");
    return;
  }

  recognition.lang =
    getLanguage() === "om" ? "en-US" :
    getLanguage() === "am" ? "am-ET" :
    getLanguage() === "fr" ? "fr-FR" :
    getLanguage() === "es" ? "es-ES" :
    getLanguage() === "sw" ? "sw-KE" :
    "en-US";

  try {
    recognition.start();
  } catch (error) {
    console.warn(error);
  }
});

/* =====================================================
   TEXT TO SPEECH
   ===================================================== */

function speakText(text) {
  if (!("speechSynthesis" in window)) return;

  window.speechSynthesis.cancel();

  const speech = new SpeechSynthesisUtterance(text);
  speech.lang = getLanguage() === "om" ? "en-US" : getLanguage();

  window.speechSynthesis.speak(speech);
}

/* =====================================================
   SHORTS — LOCAL VIDEO PREVIEW
   ===================================================== */

$("short-file")?.addEventListener("change", event => {
  const file = event.target.files?.[0];
  if (!file) return;

  if (!file.type.startsWith("video/")) {
    alert("Maaloo video filadhu.");
    return;
  }

  const preview = $("short-preview");
  if (!preview) return;

  preview.innerHTML = "";

  const video = document.createElement("video");
  video.src = URL.createObjectURL(file);
  video.controls = true;
  video.playsInline = true;
  video.className = "short-video";

  const title = document.createElement("p");
  title.textContent = file.name;

  preview.append(video, title);
});

/* =====================================================
   AUTH MODAL
   ===================================================== */

function openAuth() {
  const modal = $("auth-modal");
  if (!modal) return;

  modal.hidden = false;
  $("profile-details").hidden = true;
  $("auth-form").hidden = false;

  setAuthMode(false);
}

function closeAuth() {
  const modal = $("auth-modal");
  if (modal) modal.hidden = true;
}

function setAuthMode(register) {
  isRegistering = register;

  $("auth-title").textContent = register
    ? "Create your ANISA AI account"
    : "Welcome to ANISA AI";

  $("auth-description").textContent = register
    ? "Account haaraa bani."
    : "Email fi password keetiin seeni.";

  $("auth-name-wrap").hidden = !register;
  $("auth-name").required = register;

  $("auth-submit").textContent = register
    ? "Account Uumi"
    : "Seeni";

  $("auth-switch").textContent = register
    ? "Account qabdaa? Seeni"
    : "Account haaraa uumuu";

  $("auth-message").textContent = "";
}

$("auth-open")?.addEventListener("click", openAuth);
$("profile-open")?.addEventListener("click", openAuth);
$("auth-close")?.addEventListener("click", closeAuth);
$("auth-backdrop")?.addEventListener("click", closeAuth);

$("auth-switch")?.addEventListener("click", () => {
  setAuthMode(!isRegistering);
});

/* =====================================================
   SUPABASE INITIALIZATION
   ===================================================== */

async function initializeSupabase() {
  try {
    const response = await fetch("/api/config");
    const config = await response.json();

    if (
      !config.supabase_url ||
      !config.supabase_key ||
      !window.supabase
    ) {
      console.warn("Supabase configuration is unavailable.");
      return;
    }

    supabaseClient = window.supabase.createClient(
      config.supabase_url,
      config.supabase_key
    );

    const { data } = await supabaseClient.auth.getSession();

    currentUser = data.session?.user || null;
    updateAccountUI();

    supabaseClient.auth.onAuthStateChange((_event, session) => {
      currentUser = session?.user || null;
      updateAccountUI();
    });

  } catch (error) {
    console.error("Supabase initialization error:", error);
  }
}

/* =====================================================
   LOGIN AND REGISTRATION
   ===================================================== */

$("auth-form")?.addEventListener("submit", async event => {
  event.preventDefault();

  if (!supabaseClient) {
    $("auth-message").textContent =
      "Supabase amma hin qophoofne. Mee booda yaali.";
    return;
  }

  const email = $("auth-email").value.trim();
  const password = $("auth-password").value;
  const fullName = $("auth-name").value.trim();

  const submit = $("auth-submit");
  const status = $("auth-message");

  submit.disabled = true;
  submit.textContent = "Please wait...";

  try {
    let result;

    if (isRegistering) {
      result = await supabaseClient.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName
          }
        }
      });
    } else {
      result = await supabaseClient.auth.signInWithPassword({
        email,
        password
      });
    }

    if (result.error) throw result.error;

    if (isRegistering && !result.data.session) {
      status.textContent =
        "Account uumameera. Email kee keessatti mirkaneessi.";
    } else {
      status.textContent = "Milkaa'eera!";
      currentUser = result.data.user;
      updateAccountUI();

      setTimeout(closeAuth, 800);
    }

  } catch (error) {
    status.textContent = error.message || "Rakkoon uumameera.";
  } finally {
    submit.disabled = false;
    submit.textContent = isRegistering ? "Account Uumi" : "Seeni";
  }
});

/* =====================================================
   ACCOUNT UI AND PROFILE
   ===================================================== */

function updateAccountUI() {
  const name = currentUser?.user_metadata?.full_name ||
    currentUser?.email?.split("@")[0] ||
    "Welcome";

  $("account-name").textContent = currentUser ? name : "Welcome";
  $("account-status").textContent = currentUser
    ? currentUser.email
    : "Guest account · Sign in";

  $("account-avatar").textContent = name.charAt(0).toUpperCase();

  $("profile-name").textContent = name;
  $("profile-email").textContent = currentUser?.email || "";
  $("profile-avatar").textContent = name.charAt(0).toUpperCase();
}

$("profile-open")?.addEventListener("dblclick", () => {
  if (!currentUser) return;

  $("auth-form").hidden = true;
  $("auth-switch").hidden = true;
  $("profile-details").hidden = false;

  $("auth-title").textContent = "Your Profile";
  $("auth-description").textContent = "Account information";
  $("auth-modal").hidden = false;
});

$("auth-logout")?.addEventListener("click", async () => {
  if (!supabaseClient) return;

  const { error } = await supabaseClient.auth.signOut();

  if (error) {
    alert(error.message);
    return;
  }

  currentUser = null;
  updateAccountUI();

  $("auth-form").hidden = false;
  $("auth-switch").hidden = false;
  $("profile-details").hidden = true;

  closeAuth();
});

/* =====================================================
   LANGUAGE
   ===================================================== */

$("language")?.addEventListener("change", () => {
  console.log("ANISA AI language:", getLanguage());
});

/* =====================================================
   START APPLICATION
   ===================================================== */

document.addEventListener("DOMContentLoaded", () => {
  showPage("home");
  initializeSupabase();
});

console.log("ANISA AI 2.2 is ready.");
