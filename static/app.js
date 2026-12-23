
/* =====================================================
   ANISA AI 3.0 — MAIN APPLICATION
   Chat, Supabase History, Auth, Voice and Shorts
   ===================================================== */

const $ = id => document.getElementById(id);

const pages = [...document.querySelectorAll(".page")];
const navItems = [...document.querySelectorAll("[data-page]")];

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

const STORAGE_KEY = "anisa_ai_chat_history";

let supabaseClient = null;
let currentUser = null;
let currentImage = null;
let chatHistory = [];
let currentConversationId = null;
let conversations = [];
let isRegistering = false;
let recognition = null;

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

  if ($("page-name")) $("page-name").textContent = names[name];

  $("sidebar")?.classList.remove("open");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

navItems.forEach(item => {
  item.addEventListener("click", () => showPage(item.dataset.page));
});

$("mobile-menu")?.addEventListener("click", () => {
  $("sidebar")?.classList.toggle("open");
});

/* =====================================================
   CHAT DISPLAY
   ===================================================== */

const chat = $("chat");
const messageInput = $("message");

function renderMessages() {
  if (!chat) return;

  chat.innerHTML = "";

  if ($("intro")) {
    $("intro").hidden = chatHistory.length > 0;
  }

  chatHistory.forEach(item => {
    const wrapper = document.createElement("div");

    wrapper.className = item.role === "user"
      ? "message user-message"
      : "message assistant-message";

    const label = document.createElement("strong");
    label.textContent = item.role === "user" ? "You" : "ANISA AI";

    const body = document.createElement("div");
    body.className = "message-content";
    body.textContent = item.content || "";

    wrapper.append(label, body);
    chat.appendChild(wrapper);
  });

  chat.scrollTop = chat.scrollHeight;
}

function addMessage(role, content) {
  chatHistory.push({ role, content });
  renderMessages();
  saveLocalHistory();
}

function setLoading(loading) {
  const button = $("send");
  if (!button) return;

  button.disabled = loading;
  button.textContent = loading ? "..." : "Ergi ↑";
}

/* =====================================================
   LOCAL STORAGE BACKUP
   ===================================================== */

function saveLocalHistory() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(chatHistory)
    );
  } catch (error) {
    console.warn("Local history error:", error);
  }
}

function loadLocalHistory() {
  try {
    const saved = JSON.parse(
      localStorage.getItem(STORAGE_KEY) || "[]"
    );

    chatHistory = Array.isArray(saved) ? saved : [];
  } catch {
    chatHistory = [];
  }

  renderMessages();
}

/* =====================================================
   SUPABASE CHAT HISTORY
   ===================================================== */

function createConversationId() {
  if (window.crypto?.randomUUID) {
    return window.crypto.randomUUID();
  }

  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(
    /[xy]/g,
    char => {
      const random = Math.random() * 16 | 0;
      return (char === "x" ? random : (random & 3 | 8))
        .toString(16);
    }
  );
}

function getConversationTitle(messages) {
  const first = messages.find(item => item.role === "user");
  return (first?.content || "New conversation").slice(0, 80);
}

async function saveChatHistory() {
  saveLocalHistory();

  if (!supabaseClient || !currentUser || !chatHistory.length) {
    return;
  }

  if (!currentConversationId) {
    currentConversationId = createConversationId();
  }

  const record = {
    id: currentConversationId,
    user_id: currentUser.id,
    title: getConversationTitle(chatHistory),
    messages: chatHistory,
    updated_at: new Date().toISOString()
  };

  try {
    const { error } = await supabaseClient
      .from("chat_history")
      .upsert(record, { onConflict: "id" });

    if (error) throw error;

    await loadConversations();

  } catch (error) {
    console.error("Supabase history save error:", error);
  }
}

async function loadConversations() {
  if (!supabaseClient || !currentUser) return;

  try {
    const { data, error } = await supabaseClient
      .from("chat_history")
      .select("id,title,messages,updated_at")
      .eq("user_id", currentUser.id)
      .order("updated_at", { ascending: false })
      .limit(50);

    if (error) throw error;

    conversations = data || [];
    renderHistory();

  } catch (error) {
    console.error("History loading error:", error);
  }
}

function renderHistory() {
  const list = $("history-list");
  const empty = $("history-empty");

  if (!list) return;

  list.innerHTML = "";

  const items = currentUser
    ? conversations
    : [];

  if (!items.length) {
    if (empty) {
      empty.hidden = chatHistory.length > 0;
      empty.textContent = currentUser
        ? "Haasawaan kuufame hin jiru."
        : "Seenaa haasawaa argachuuf seeni.";
    }
  } else if (empty) {
    empty.hidden = true;
  }

  items.forEach(item => {
    const button = document.createElement("button");

    button.type = "button";
    button.className = "history-item";
    button.textContent = item.title || "New conversation";

    button.addEventListener("click", () => {
      openConversation(item);
    });

    list.appendChild(button);
  });
}

function openConversation(item) {
  currentConversationId = item.id;
  chatHistory = Array.isArray(item.messages)
    ? item.messages
    : [];

  renderMessages();
  saveLocalHistory();
  showPage("ai");
}

function startNewChat() {
  chatHistory = [];
  currentConversationId = null;

  renderMessages();
  clearSelectedImage();
  saveLocalHistory();

  if (messageInput) messageInput.value = "";
}

$("new-chat")?.addEventListener("click", startNewChat);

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
   SEND MESSAGE TO ANISA AI
   ===================================================== */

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
    alert("Ergaan kee dheerateera. Gabaabsi.");
    return;
  }

  const imageFile = currentImage;

  addMessage(
    "user",
    prompt || "Suuraa ergame."
  );

  if (messageInput) messageInput.value = "";

  setLoading(true);

  try {
    let response;

    if (imageFile) {
      const formData = new FormData();

      formData.append("image", imageFile);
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
          history: chatHistory.slice(0, -1).slice(-10)
        })
      });
    }

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Rakkoon uumameera.");
    }

    const answer = data.answer || "Deebiin hin argamne.";

    addMessage("assistant", answer);

    await saveChatHistory();

  } catch (error) {
    addMessage(
      "assistant",
      error.message || "Dhiifama. Irra deebi'ii yaali."
    );

    await saveChatHistory();

  } finally {
    setLoading(false);
    messageInput?.focus();
  }
}

$("chat-form")?.addEventListener("submit", event => {
  event.preventDefault();
  sendMessage(messageInput?.value || "");
});

messageInput?.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    $("chat-form")?.requestSubmit();
  }
});

document.querySelectorAll(".suggestion").forEach(button => {
  button.addEventListener("click", () => {
    showPage("ai");
    sendMessage(button.textContent.trim());
  });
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
      $("voice-status").textContent = "Sagaleen hin hojjenne.";
    }
  };

  recognition.onend = () => {
    if ($("voice-status")) {
      $("voice-status").textContent = "Microphone fayyadamuuf cuqaasi.";
    }
  };
}

$("voice-input")?.addEventListener("click", () => {
  if (!recognition) {
    alert("Browser kee voice recognition hin deeggaru.");
    return;
  }

  const language = getLanguage();

  recognition.lang =
    language === "om" ? "en-US" :
    language === "am" ? "am-ET" :
    language === "fr" ? "fr-FR" :
    language === "es" ? "es-ES" :
    language === "sw" ? "sw-KE" :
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
   SHORTS VIDEO PREVIEW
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

  if ($("profile-details")) {
    $("profile-details").hidden = true;
  }

  if ($("auth-form")) $("auth-form").hidden = false;

  setAuthMode(false);
}

function closeAuth() {
  if ($("auth-modal")) $("auth-modal").hidden = true;
}

function setAuthMode(register) {
  isRegistering = register;

  if ($("auth-title")) {
    $("auth-title").textContent = register
      ? "Create your ANISA AI account"
      : "Welcome to ANISA AI";
  }

  if ($("auth-description")) {
    $("auth-description").textContent = register
      ? "Account haaraa bani."
      : "Email fi password keetiin seeni.";
  }

  if ($("auth-name-wrap")) {
    $("auth-name-wrap").hidden = !register;
  }

  if ($("auth-name")) {
    $("auth-name").required = register;
  }

  if ($("auth-submit")) {
    $("auth-submit").textContent = register
      ? "Account Uumi"
      : "Seeni";
  }

  if ($("auth-switch")) {
    $("auth-switch").textContent = register
      ? "Account qabdaa? Seeni"
      : "Account haaraa uumuu";
  }

  if ($("auth-message")) {
    $("auth-message").textContent = "";
  }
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
      console.warn("Supabase config unavailable.");
      return;
    }

    supabaseClient = window.supabase.createClient(
      config.supabase_url,
      config.supabase_key
    );

    const { data, error } =
      await supabaseClient.auth.getSession();

    if (error) throw error;

    currentUser = data.session?.user || null;

    updateAccountUI();

    if (currentUser) {
      await loadConversations();
    }

    supabaseClient.auth.onAuthStateChange(
      async (_event, session) => {
        currentUser = session?.user || null;
        updateAccountUI();

        if (currentUser) {
          await loadConversations();
        } else {
          conversations = [];
          renderHistory();
        }
      }
    );

  } catch (error) {
    console.error("Supabase initialization error:", error);
  }
}

/* =====================================================
   LOGIN AND REGISTER
   ===================================================== */

$("auth-form")?.addEventListener("submit", async event => {
  event.preventDefault();

  if (!supabaseClient) {
    $("auth-message").textContent =
      "Supabase amma hin qophoofne. Booda yaali.";
    return;
  }

  const email = $("auth-email").value.trim();
  const password = $("auth-password").value;
  const fullName = $("auth-name")?.value.trim() || "";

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
          data: { full_name: fullName }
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
        "Account uumameera. Email kee mirkaneessi.";
    } else {
      status.textContent = "Milkaa'eera!";
      currentUser = result.data.user;

      updateAccountUI();
      await loadConversations();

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
   PROFILE
   ===================================================== */

function updateAccountUI() {
  const name =
    currentUser?.user_metadata?.full_name ||
    currentUser?.email?.split("@")[0] ||
    "Welcome";

  if ($("account-name")) $("account-name").textContent = name;

  if ($("account-status")) {
    $("account-status").textContent = currentUser
      ? currentUser.email
      : "Guest account · Sign in";
  }

  if ($("account-avatar")) {
    $("account-avatar").textContent = name.charAt(0).toUpperCase();
  }

  if ($("profile-name")) $("profile-name").textContent = name;
  if ($("profile-email")) {
    $("profile-email").textContent = currentUser?.email || "";
  }
  if ($("profile-avatar")) {
    $("profile-avatar").textContent = name.charAt(0).toUpperCase();
  }
}

$("auth-logout")?.addEventListener("click", async () => {
  if (!supabaseClient) return;

  const { error } = await supabaseClient.auth.signOut();

  if (error) {
    alert(error.message);
    return;
  }

  currentUser = null;
  conversations = [];
  currentConversationId = null;
  chatHistory = [];

  updateAccountUI();
  renderMessages();
  renderHistory();

  if ($("auth-form")) $("auth-form").hidden = false;
  if ($("auth-switch")) $("auth-switch").hidden = false;
  if ($("profile-details")) $("profile-details").hidden = true;

  closeAuth();
});

/* =====================================================
   LANGUAGE
   ===================================================== */

$("language")?.addEventListener("change", () => {
  console.log("ANISA AI language:", getLanguage());
});

/* =====================================================
   START APP
   ===================================================== */

loadLocalHistory();
showPage("home");
initializeSupabase();

console.log("ANISA AI 3.0 ready.");
