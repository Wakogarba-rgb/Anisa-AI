
/* =====================================================
   ANISA AI 2.0 - MAIN APPLICATION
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

/* =====================================================
   APPLICATION STATE
   ===================================================== */

let supabaseClient = null;
let currentUser = null;
let currentSession = null;

let currentMessages = [];
let currentChatId = null;
let selectedImage = null;
let authMode = "login";

const STORAGE_KEY = "anisa_ai_history";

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
   ACCOUNT UI
   ===================================================== */

function updateAccountUI() {
  const name =
    currentUser?.user_metadata?.full_name ||
    currentUser?.email?.split("@")[0] ||
    "Welcome";

  const avatarLetter = name.charAt(0).toUpperCase();

  if ($("account-name")) {
    $("account-name").textContent = currentUser ? name : "Welcome";
  }

  if ($("account-status")) {
    $("account-status").textContent = currentUser
      ? "ANISA account"
      : "Guest account · Sign in";
  }

  if ($("account-avatar")) {
    $("account-avatar").textContent = avatarLetter;
  }

  if ($("profile-avatar")) {
    $("profile-avatar").textContent = avatarLetter;
  }

  if ($("profile-name")) {
    $("profile-name").textContent = name;
  }

  if ($("profile-email")) {
    $("profile-email").textContent = currentUser?.email || "";
  }
}

/* =====================================================
   LOGIN / REGISTER / PROFILE
   ===================================================== */

function openAuth(mode = "login") {
  authMode = mode;

  const modal = $("auth-modal");

  if (!modal) {
    console.error("ANISA AI: auth-modal hin argamne.");
    return;
  }

  modal.hidden = false;
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");

  const profileMode = mode === "profile" && !!currentUser;

  if ($("auth-title")) {
    $("auth-title").textContent = profileMode
      ? "ANISA Profile"
      : mode === "register"
        ? "Create your account"
        : "Welcome to ANISA AI";
  }

  if ($("auth-description")) {
    $("auth-description").textContent = profileMode
      ? "Account odeeffannoo kee."
      : mode === "register"
        ? "Account haaraa bani."
        : "Email fi password keetiin seeni.";
  }

  if ($("auth-name-wrap")) {
    $("auth-name-wrap").hidden = mode !== "register";
  }

  if ($("auth-form")) {
    $("auth-form").hidden = profileMode;
  }

  if ($("auth-switch")) {
    $("auth-switch").hidden = profileMode;
  }

  if ($("profile-details")) {
    $("profile-details").hidden = !profileMode;
  }

  if ($("auth-submit")) {
    $("auth-submit").textContent =
      mode === "register" ? "Account uumi" : "Seeni";
  }

  if ($("auth-message")) {
    $("auth-message").textContent = "";
  }

  if (profileMode) updateAccountUI();
}

function closeAuth() {
  const modal = $("auth-modal");
  if (!modal) return;

  modal.classList.remove("open");
  modal.hidden = true;
  modal.setAttribute("aria-hidden", "true");
}

$("auth-open")?.addEventListener("click", event => {
  event.preventDefault();
  openAuth(currentUser ? "profile" : "login");
});

$("profile-open")?.addEventListener("click", event => {
  event.preventDefault();
  openAuth(currentUser ? "profile" : "login");
});

$("auth-close")?.addEventListener("click", closeAuth);
$("auth-backdrop")?.addEventListener("click", closeAuth);

$("auth-switch")?.addEventListener("click", () => {
  openAuth(authMode === "register" ? "login" : "register");
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape") closeAuth();
});

/* =====================================================
   AUTH FORM SUBMISSION
   ===================================================== */

$("auth-form")?.addEventListener("submit", async event => {
  event.preventDefault();

  const message = $("auth-message");
  const submit = $("auth-submit");

  if (!supabaseClient) {
    if (message) {
      message.textContent =
        "Supabase hin walqabanne. Maaloo booda irra deebi'i.";
    }
    return;
  }

  const email = $("auth-email")?.value.trim() || "";
  const password = $("auth-password")?.value || "";
  const fullName = $("auth-name")?.value.trim() || "";

  if (!email || !password) {
    if (message) message.textContent = "Email fi password galchi.";
    return;
  }

  if (authMode === "register" && !fullName) {
    if (message) message.textContent = "Maqaa kee galchi.";
    return;
  }

  if (submit) {
    submit.disabled = true;
    submit.textContent = "Mee eegi...";
  }

  if (message) message.textContent = "";

  try {
    if (authMode === "register") {
      const { data, error } = await supabaseClient.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: fullName }
        }
      });

      if (error) throw error;

      if (data.user && data.session) {
        const { error: profileError } = await supabaseClient
          .from("profiles")
          .upsert({
            id: data.user.id,
            full_name: fullName
          });

        if (profileError) {
          console.warn("Profile:", profileError.message);
        }

        if (message) {
          message.textContent =
            "Account kee uumameera. Baga gammaddan!";
        }
      } else {
        if (message) {
          message.textContent =
            "Account uumameera. Email kee ilaaliitii mirkaneessi.";
        }
      }
    } else {
      const { error } = await supabaseClient.auth.signInWithPassword({
        email,
        password
      });

      if (error) throw error;

      if (message) message.textContent = "Milkaa'eera!";
      setTimeout(closeAuth, 700);
    }
  } catch (error) {
    if (message) {
      message.textContent = error.message || "Dogoggorri uumame.";
    }
  } finally {
    if (submit) {
      submit.disabled = false;
      submit.textContent =
        authMode === "register" ? "Account uumi" : "Seeni";
    }
  }
});

/* =====================================================
   LOGOUT
   ===================================================== */

$("auth-logout")?.addEventListener("click", async () => {
  if (!supabaseClient) return;

  const { error } = await supabaseClient.auth.signOut();

  if (error) {
    alert(error.message);
    return;
  }

  closeAuth();
  newChat();
});

/* =====================================================
   SUPABASE INITIALIZATION
   ===================================================== */

async function initializeSupabase() {
  try {
    const response = await fetch("/api/config");

    if (!response.ok) {
      throw new Error("Configuration hin argamne.");
    }

    const config = await response.json();

    if (!config.supabase_url || !config.supabase_key) {
      throw new Error("Supabase configuration hin guutamne.");
    }

    if (!window.supabase?.createClient) {
      throw new Error("Supabase library hin fe'amne.");
    }

    supabaseClient = window.supabase.createClient(
      config.supabase_url,
      config.supabase_key
    );

    const { data, error } = await supabaseClient.auth.getSession();

    if (error) throw error;

    currentSession = data.session;
    currentUser = data.session?.user || null;

    updateAccountUI();

    if (currentUser) {
      await loadCloudHistory();
    }

    supabaseClient.auth.onAuthStateChange((event, session) => {
      currentSession = session;
      currentUser = session?.user || null;

      updateAccountUI();

      if (event === "SIGNED_IN") {
        setTimeout(() => loadCloudHistory(), 0);
      }

      if (event === "SIGNED_OUT") {
        currentMessages = [];
        currentChatId = null;
        renderChat();
        renderHistory();
      }
    });

    console.log("ANISA AI: Supabase connected.");

  } catch (error) {
    console.warn("Supabase:", error.message);
    updateAccountUI();
  }
}

/* =====================================================
   CHAT DISPLAY
   ===================================================== */

const chat = $("chat");
const intro = $("intro");
const messageInput = $("message");
const chatForm = $("chat-form");
const sendButton = $("send");

function renderChat() {
  if (!chat) return;

  chat.innerHTML = "";

  currentMessages.forEach(message => {
    const bubble = document.createElement("div");

    bubble.className =
      message.role === "user"
        ? "message user-message"
        : "message assistant-message";

    const content = document.createElement("div");
    content.textContent = message.content || "";

    bubble.appendChild(content);
    chat.appendChild(bubble);
  });

  if (intro) {
    intro.style.display =
      currentMessages.length === 0 ? "" : "none";
  }

  chat.scrollTop = chat.scrollHeight;
}

function addMessage(role, content) {
  currentMessages.push({ role, content });
  renderChat();
}

/* =====================================================
   LOCAL CHAT HISTORY
   ===================================================== */

function getLocalHistory() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveLocalHistory() {
  const history = getLocalHistory();

  const title =
    currentMessages.find(item => item.role === "user")
      ?.content?.slice(0, 45) || "Marii haaraa";

  const existing = history.findIndex(
    item => item.id === currentChatId
  );

  const entry = {
    id: currentChatId,
    title,
    messages: currentMessages,
    updated_at: new Date().toISOString()
  };

  if (existing >= 0) {
    history[existing] = entry;
  } else {
    history.unshift(entry);
  }

  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(history.slice(0, 50))
  );

  renderHistory();
}

async function saveCloudHistory() {
  if (!supabaseClient || !currentUser || !currentChatId) return;

  try {
    const title =
      currentMessages.find(item => item.role === "user")
        ?.content?.slice(0, 45) || "Marii haaraa";

    const { error } = await supabaseClient
      .from("chat_history")
      .upsert({
        id: currentChatId,
        user_id: currentUser.id,
        title,
        messages: currentMessages,
        updated_at: new Date().toISOString()
      });

    if (error) throw error;

  } catch (error) {
    console.warn("Cloud history:", error.message);
  }
}

async function saveHistory() {
  saveLocalHistory();
  await saveCloudHistory();
}

async function loadCloudHistory() {
  if (!supabaseClient || !currentUser) return;

  try {
    const { data, error } = await supabaseClient
      .from("chat_history")
      .select("*")
      .eq("user_id", currentUser.id)
      .order("updated_at", { ascending: false })
      .limit(50);

    if (error) throw error;

    if (data) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      renderHistory();
    }

  } catch (error) {
    console.warn("History load:", error.message);
  }
}

function renderHistory() {
  const list = $("history-list");
  const empty = $("history-empty");

  if (!list) return;

  list.innerHTML = "";

  const history = getLocalHistory();

  if (empty) {
    empty.style.display = history.length ? "none" : "";
  }

  history.forEach(item => {
    const button = document.createElement("button");

    button.type = "button";
    button.className = "history-item";
    button.textContent = item.title || "Marii haaraa";

    button.addEventListener("click", () => {
      currentChatId = item.id;
      currentMessages = item.messages || [];
      renderChat();
    });

    list.appendChild(button);
  });
}

function newChat() {
  currentChatId = null;
  currentMessages = [];
  renderChat();

  if (messageInput) messageInput.value = "";

  removeSelectedImage();
}

$("new-chat")?.addEventListener("click", newChat);

$("toggle-history")?.addEventListener("click", () => {
  const panel = $("history-panel");
  if (!panel) return;

  panel.hidden = !panel.hidden;

  $("toggle-history").setAttribute(
    "aria-expanded",
    String(!panel.hidden)
  );

  renderHistory();
});

/* =====================================================
   AI CHAT
   ===================================================== */

async function sendChat(event) {
  event.preventDefault();

  const message = messageInput?.value.trim() || "";

  if (!message && !selectedImage) return;

  if (!currentChatId) {
    currentChatId = crypto.randomUUID();
  }

  const imageToSend = selectedImage;

  const displayMessage = imageToSend
    ? message || "Suuraa kana ilaali."
    : message;

  addMessage("user", displayMessage);

  if (messageInput) messageInput.value = "";

  if (sendButton) {
    sendButton.disabled = true;
    sendButton.textContent = "Eegaa...";
  }

  const language = $("language")?.value || "auto";

  try {
    let response;

    if (imageToSend) {
      const formData = new FormData();

      formData.append("image", imageToSend);
      formData.append("message", message || "Suuraa kana ibsi.");
      formData.append("language", language);

      response = await fetch("/api/analyze-image", {
        method: "POST",
        headers: currentSession?.access_token
          ? { Authorization: `Bearer ${currentSession.access_token}` }
          : {},
        body: formData
      });

    } else {
      response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(currentSession?.access_token
            ? { Authorization: `Bearer ${currentSession.access_token}` }
            : {})
        },
        body: JSON.stringify({
          message,
          language,
          history: currentMessages.slice(-9, -1)
        })
      });
    }

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "AI deebii kennuu hin dandeenye.");
    }

    const answer =
      data.answer || data.response || "Deebiin hin argamne.";

    addMessage("assistant", answer);

    await saveHistory();

  } catch (error) {
    addMessage(
      "assistant",
      "Dhiifama, rakkoon uumame: " + error.message
    );
  } finally {
    if (sendButton) {
      sendButton.disabled = false;
      sendButton.textContent = "Ergi ↑";
    }

    removeSelectedImage();
    messageInput?.focus();
  }
}

chatForm?.addEventListener("submit", sendChat);

/* =====================================================
   SUGGESTIONS
   ===================================================== */

document.querySelectorAll(".suggestion").forEach(button => {
  button.addEventListener("click", () => {
    if (messageInput) {
      messageInput.value = button.textContent.trim();
    }

    showPage("ai");
    messageInput?.focus();
  });
});

/* =====================================================
   IMAGE SELECTION AND PREVIEW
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
    alert("Suuraan 5MB gadi ta'uu qaba.");
    event.target.value = "";
    return;
  }

  selectedImage = file;

  $("selected-image").src = URL.createObjectURL(file);
  $("image-preview").hidden = false;
});

function removeSelectedImage() {
  selectedImage = null;

  if ($("selected-image")?.src.startsWith("blob:")) {
    URL.revokeObjectURL($("selected-image").src);
  }

  if ($("selected-image")) {
    $("selected-image").removeAttribute("src");
  }

  if ($("image-preview")) {
    $("image-preview").hidden = true;
  }

  if ($("image-input")) {
    $("image-input").value = "";
  }
}

$("remove-image")?.addEventListener("click", removeSelectedImage);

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
      $("voice-status").textContent =
        "🎙️ Si dhaggeeffachaa jira...";
    }
  };

  recognition.onresult = event => {
    const transcript = event.results[0][0].transcript;

    if (messageInput) {
      messageInput.value =
        (messageInput.value + " " + transcript).trim();
    }

    if ($("voice-status")) {
      $("voice-status").textContent =
        "Sagaleen kee fudhatameera.";
    }
  };

  recognition.onerror = () => {
    if ($("voice-status")) {
      $("voice-status").textContent =
        "Sagalee dhaggeeffachuu keessatti rakkoon uumame.";
    }
  };

  recognition.onend = () => {
    if (
      $("voice-status")?.textContent.includes("dhaggeeffachaa")
    ) {
      $("voice-status").textContent =
        "🎙️ Microphone fayyadamuuf cuqaasi.";
    }
  };
}

$("voice-input")?.addEventListener("click", () => {
  if (!recognition) {
    if ($("voice-status")) {
      $("voice-status").textContent =
        "Browser kee voice recognition hin deeggaru.";
    }
    return;
  }

  try {
    recognition.lang =
      $("language")?.value === "om"
        ? "om-ET"
        : $("language")?.value === "am"
          ? "am-ET"
          : "en-US";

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

  speech.lang = "en-US";
  speech.rate = 0.95;

  window.speechSynthesis.speak(speech);
}

/* =====================================================
   SHORT VIDEO PREVIEW
   ===================================================== */

let currentVideoUrl = null;

$("short-file")?.addEventListener("change", event => {
  const file = event.target.files?.[0];

  if (!file) return;

  if (currentVideoUrl) {
    URL.revokeObjectURL(currentVideoUrl);
  }

  currentVideoUrl = URL.createObjectURL(file);

  const preview = $("short-preview");
  if (!preview) return;

  preview.innerHTML = "";

  const video = document.createElement("video");

  video.src = currentVideoUrl;
  video.controls = true;
  video.playsInline = true;
  video.style.width = "100%";

  const title = document.createElement("p");
  title.textContent = file.name;

  preview.append(video, title);
});

/* =====================================================
   START APPLICATION
   ===================================================== */

renderChat();
renderHistory();
updateAccountUI();
initializeSupabase();

console.log("ANISA AI 2.0 is ready.");
