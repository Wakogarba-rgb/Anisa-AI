/* =====================================================
   ANISA AI 4.0 — MAIN APPLICATION
   Chat, Supabase History, Auth, Voice, Shorts,
   Profile Picture and Friends System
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

let friendSearchResults = [];
let incomingRequests = [];
let myFriends = [];

/* =====================================================
   GENERAL HELPERS
   ===================================================== */

function createElement(tag, className, text) {
  const element = document.createElement(tag);

  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;

  return element;
}

function showStatus(container, message, type = "info") {
  if (!container) return;

  container.textContent = message;
  container.className = `anisa-status ${type}`;
  container.hidden = false;
}

function hideStatus(container) {
  if (!container) return;

  container.textContent = "";
  container.hidden = true;
}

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

  if ($("page-name")) {
    $("page-name").textContent = names[name];
  }

  $("sidebar")?.classList.remove("open");

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });

  if (name === "social") {
    renderSocialPage();

    if (currentUser) {
      loadFriendsData();
    }
  }
}

navItems.forEach(item => {
  item.addEventListener("click", () => {
    showPage(item.dataset.page);
  });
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
    const wrapper = createElement(
      "div",
      item.role === "user"
        ? "message user-message"
        : "message assistant-message"
    );

    const label = createElement(
      "strong",
      "",
      item.role === "user" ? "You" : "ANISA AI"
    );

    const body = createElement(
      "div",
      "message-content",
      item.content || ""
    );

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

      return (
        char === "x"
          ? random
          : (random & 3 | 8)
      ).toString(16);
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
    console.error("History save error:", error);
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

  const items = currentUser ? conversations : [];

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
    const button = createElement(
      "button",
      "history-item",
      item.title || "New conversation"
    );

    button.type = "button";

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

  if (messageInput) {
    messageInput.value = "";
  }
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

  addMessage("user", prompt || "Suuraa ergame.");

  if (messageInput) {
    messageInput.value = "";
  }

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
   IMAGE UPLOAD FOR CHAT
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
  window.SpeechRecognition ||
  window.webkitSpeechRecognition;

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
      $("voice-status").textContent =
        "Microphone fayyadamuuf cuqaasi.";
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

  speech.lang =
    getLanguage() === "om"
      ? "en-US"
      : getLanguage();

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

  const title = createElement("p", "", file.name);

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

  if ($("auth-form")) {
    $("auth-form").hidden = false;
  }

  if ($("auth-switch")) {
    $("auth-switch").hidden = false;
  }

  setAuthMode(false);
}

function closeAuth() {
  if ($("auth-modal")) {
    $("auth-modal").hidden = true;
  }
}

function openProfile() {
  if (!currentUser) {
    openAuth();
    return;
  }

  const modal = $("auth-modal");

  if (!modal) return;

  modal.hidden = false;

  if ($("auth-form")) {
    $("auth-form").hidden = true;
  }

  if ($("auth-switch")) {
    $("auth-switch").hidden = true;
  }

  if ($("profile-details")) {
    $("profile-details").hidden = false;
  }

  updateAccountUI();
  createProfilePictureControls();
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
$("profile-open")?.addEventListener("click", openProfile);
$("profile-open-top")?.addEventListener("click", openProfile);

$("auth-close")?.addEventListener("click", closeAuth);
$("profile-close")?.addEventListener("click", closeAuth);
$("auth-backdrop")?.addEventListener("click", closeAuth);

$("auth-switch")?.addEventListener("click", () => {
  setAuthMode(!isRegistering);
});

/* =====================================================
   PROFILE DISPLAY
   ===================================================== */

function updateAccountUI() {
  const name =
    currentUser?.user_metadata?.full_name ||
    currentUser?.email?.split("@")[0] ||
    "Welcome";

  const email = currentUser?.email || "";
  const avatarUrl = currentUser?.user_metadata?.avatar_url || "";
  const avatarLetter = name.charAt(0).toUpperCase();

  if ($("account-name")) {
    $("account-name").textContent = name;
  }

  if ($("account-status")) {
    $("account-status").textContent = currentUser
      ? email
      : "Guest account · Sign in";
  }

  const accountAvatar = $("account-avatar");

  if (accountAvatar) {
    accountAvatar.innerHTML = "";

    if (avatarUrl) {
      const img = document.createElement("img");
      img.src = avatarUrl;
      img.alt = "Profile picture";
      img.style.cssText =
        "width:100%;height:100%;object-fit:cover;border-radius:50%;";
      accountAvatar.appendChild(img);
    } else {
      accountAvatar.textContent = avatarLetter;
    }
  }

  if ($("profile-name")) {
    $("profile-name").textContent = name;
  }

  if ($("profile-email")) {
    $("profile-email").textContent = email;
  }

  const profileAvatar = $("profile-avatar");

  if (profileAvatar) {
    if (avatarUrl) {
      profileAvatar.src = avatarUrl;
      profileAvatar.hidden = false;
    } else {
      profileAvatar.removeAttribute("src");
      profileAvatar.hidden = true;
    }
  }

  updateProfilePicturePreview();
}

/* =====================================================
   PROFILE PICTURE CONTROLS
   ===================================================== */

function createProfilePictureControls() {
  const container = $("profile-details");

  if (!container || $("anisa-profile-picture-controls")) {
    return;
  }

  const section = createElement(
    "div",
    "anisa-profile-picture-controls"
  );

  section.id = "anisa-profile-picture-controls";

  section.style.cssText = `
    margin-top:20px;
    padding:16px;
    border:1px solid #ddd;
    border-radius:14px;
    text-align:center;
  `;

  const heading = createElement(
    "h3",
    "",
    "Suuraa Profile"
  );

  const preview = document.createElement("img");

  preview.id = "anisa-avatar-preview";
  preview.alt = "Profile picture preview";

  preview.style.cssText = `
    width:110px;
    height:110px;
    border-radius:50%;
    object-fit:cover;
    display:block;
    margin:12px auto;
    background:#eee;
  `;

  const fileInput = document.createElement("input");

  fileInput.type = "file";
  fileInput.id = "anisa-avatar-file";
  fileInput.accept = "image/png,image/jpeg,image/webp";
  fileInput.style.cssText = "display:block;margin:12px auto;max-width:100%;";

  const saveButton = createElement(
    "button",
    "anisa-friends-btn",
    "Suuraa Olkaa'i"
  );

  saveButton.type = "button";

  const removeButton = createElement(
    "button",
    "anisa-friends-btn danger",
    "Suuraa Haqi"
  );

  removeButton.type = "button";
  removeButton.style.marginLeft = "8px";

  const status = createElement("p", "", "");

  status.id = "anisa-avatar-status";
  status.style.cssText = "font-size:14px;";

  fileInput.addEventListener("change", () => {
    const file = fileInput.files?.[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      showStatus(status, "Maaloo suuraa sirrii filadhu.", "error");
      fileInput.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      showStatus(status, "Suuraan 5MB ol ta'uu hin qabu.", "error");
      fileInput.value = "";
      return;
    }

    const oldUrl = preview.dataset.previewUrl;

    if (oldUrl) URL.revokeObjectURL(oldUrl);

    const previewUrl = URL.createObjectURL(file);

    preview.dataset.previewUrl = previewUrl;
    preview.src = previewUrl;

    hideStatus(status);
  });

  saveButton.addEventListener("click", async () => {
    await uploadProfilePicture();
  });

  removeButton.addEventListener("click", async () => {
    await removeProfilePicture();
  });

  section.append(
    heading,
    preview,
    fileInput,
    saveButton,
    removeButton,
    status
  );

  container.appendChild(section);

  updateProfilePicturePreview();
}

function updateProfilePicturePreview() {
  const preview = $("anisa-avatar-preview");

  if (!preview) return;

  const avatarUrl = currentUser?.user_metadata?.avatar_url || "";

  if (avatarUrl) {
    preview.src = avatarUrl;
  } else if (!preview.dataset.previewUrl) {
    preview.removeAttribute("src");
  }
}

async function uploadProfilePicture() {
  if (!supabaseClient || !currentUser) {
    alert("Dura account kee seeni.");
    return;
  }

  const fileInput = $("anisa-avatar-file");
  const file = fileInput?.files?.[0];
  const status = $("anisa-avatar-status");
  const saveButton = document.querySelector(
    "#anisa-profile-picture-controls button"
  );

  if (!file) {
    showStatus(status, "Dura suuraa filadhu.", "error");
    return;
  }

  if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) {
    showStatus(status, "Suuraa sirrii 5MB gadi ta'e filadhu.", "error");
    return;
  }

  if (saveButton) {
    saveButton.disabled = true;
    saveButton.textContent = "Olkaa'aa jira...";
  }

  try {
    const extension = file.name.split(".").pop().toLowerCase();
    const filePath =
      `${currentUser.id}/${Date.now()}.${extension}`;

    const { error: uploadError } = await supabaseClient.storage
      .from("avatars")
      .upload(filePath, file, {
        cacheControl: "3600",
        upsert: true,
        contentType: file.type
      });

    if (uploadError) throw uploadError;

    const { data } = supabaseClient.storage
      .from("avatars")
      .getPublicUrl(filePath);

    const avatarUrl = data.publicUrl;

    const { error: authError } = await supabaseClient.auth
      .updateUser({
        data: { avatar_url: avatarUrl }
      });

    if (authError) throw authError;

    const { error: profileError } = await supabaseClient
      .from("profiles")
      .upsert({
        id: currentUser.id,
        full_name:
          currentUser.user_metadata?.full_name ||
          currentUser.email?.split("@")[0] ||
          "ANISA User",
        email: currentUser.email || "",
        avatar_url: avatarUrl,
        updated_at: new Date().toISOString()
      }, {
        onConflict: "id"
      });

    if (profileError) throw profileError;

    const { data: userData } = await supabaseClient.auth.getUser();

    currentUser = userData.user || currentUser;

    updateAccountUI();
    await loadFriendsData();

    if (fileInput) fileInput.value = "";

    const preview = $("anisa-avatar-preview");

    if (preview?.dataset.previewUrl) {
      URL.revokeObjectURL(preview.dataset.previewUrl);
      delete preview.dataset.previewUrl;
    }

    showStatus(status, "Suuraan kee milkaa'inaan olkaa'ameera!", "success");

  } catch (error) {
    console.error("Profile picture upload error:", error);

    showStatus(
      status,
      error.message || "Suuraa olkaa'uun hin milkoofne.",
      "error"
    );

  } finally {
    if (saveButton) {
      saveButton.disabled = false;
      saveButton.textContent = "Suuraa Olkaa'i";
    }
  }
}

async function removeProfilePicture() {
  if (!supabaseClient || !currentUser) return;

  const confirmed = confirm("Suuraa Profile kee haquu barbaaddaa?");

  if (!confirmed) return;

  const status = $("anisa-avatar-status");

  try {
    const { error } = await supabaseClient.auth.updateUser({
      data: { avatar_url: null }
    });

    if (error) throw error;

    const { error: profileError } = await supabaseClient
      .from("profiles")
      .update({
        avatar_url: null,
        updated_at: new Date().toISOString()
      })
      .eq("id", currentUser.id);

    if (profileError) throw profileError;

    const { data } = await supabaseClient.auth.getUser();

    currentUser = data.user || currentUser;

    updateAccountUI();
    await loadFriendsData();

    if ($("anisa-avatar-file")) {
      $("anisa-avatar-file").value = "";
    }

    showStatus(status, "Suuraan Profile haqameera.", "success");

  } catch (error) {
    console.error("Remove avatar error:", error);

    showStatus(
      status,
      error.message || "Suuraa haquun hin milkoofne.",
      "error"
    );
  }
}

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
      await ensureMyProfile();
      await loadConversations();
    }

    supabaseClient.auth.onAuthStateChange(
      (_event, session) => {
        currentUser = session?.user || null;

        updateAccountUI();

        if (currentUser) {
          setTimeout(async () => {
            await ensureMyProfile();
            await loadConversations();

            if ($("page-social")?.classList.contains("active")) {
              await loadFriendsData();
            }
          }, 0);
        } else {
          conversations = [];
          incomingRequests = [];
          myFriends = [];

          renderHistory();
          renderSocialPage();
        }
      }
    );

    renderSocialPage();

  } catch (error) {
    console.error("Supabase initialization error:", error);
  }
}

/* =====================================================
   ENSURE USER PROFILE
   ===================================================== */

async function ensureMyProfile() {
  if (!supabaseClient || !currentUser) return;

  const fullName =
    currentUser.user_metadata?.full_name ||
    currentUser.email?.split("@")[0] ||
    "ANISA User";

  try {
    const { error } = await supabaseClient
      .from("profiles")
      .upsert({
        id: currentUser.id,
        full_name: fullName,
        email: currentUser.email || "",
        avatar_url: currentUser.user_metadata?.avatar_url || null,
        updated_at: new Date().toISOString()
      }, {
        onConflict: "id",
        ignoreDuplicates: false
      });

    if (error) {
      console.warn("Profile sync:", error.message);
    }

  } catch (error) {
    console.warn("Profile sync error:", error);
  }
}

/* =====================================================
   LOGIN AND REGISTER
   ===================================================== */

$("auth-form")?.addEventListener("submit", async event => {
  event.preventDefault();

  if (!supabaseClient) {
    if ($("auth-message")) {
      $("auth-message").textContent =
        "Supabase amma hin qophoofne. Booda yaali.";
    }

    return;
  }

  const email = $("auth-email")?.value.trim();
  const password = $("auth-password")?.value;
  const fullName = $("auth-name")?.value.trim() || "";

  const submit = $("auth-submit");
  const status = $("auth-message");

  if (submit) {
    submit.disabled = true;
    submit.textContent = "Please wait...";
  }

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
      if (status) {
        status.textContent =
          "Account uumameera. Email kee mirkaneessi.";
      }
    } else {
      currentUser = result.data.user;

      updateAccountUI();

      await ensureMyProfile();
      await loadConversations();

      if (status) {
        status.textContent = "Milkaa'eera!";
      }

      setTimeout(closeAuth, 800);
    }

  } catch (error) {
    if (status) {
      status.textContent =
        error.message || "Rakkoon uumameera.";
    }

  } finally {
    if (submit) {
      submit.disabled = false;
      submit.textContent = isRegistering
        ? "Account Uumi"
        : "Seeni";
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

  currentUser = null;
  conversations = [];
  incomingRequests = [];
  myFriends = [];
  currentConversationId = null;
  chatHistory = [];

  updateAccountUI();
  renderMessages();
  renderHistory();
  renderSocialPage();

  if ($("auth-form")) {
    $("auth-form").hidden = false;
  }

  if ($("auth-switch")) {
    $("auth-switch").hidden = false;
  }

  if ($("profile-details")) {
    $("profile-details").hidden = true;
  }

  closeAuth();
});

/* =====================================================
   FRIENDS SYSTEM — STYLES
   ===================================================== */

function addFriendsStyles() {
  if ($("anisa-friends-styles")) return;

  const style = document.createElement("style");

  style.id = "anisa-friends-styles";

  style.textContent = `
    .anisa-social {
      width: 100%;
      max-width: 1000px;
      margin: 0 auto;
      padding: 20px;
    }

    .anisa-social-header {
      margin-bottom: 24px;
    }

    .anisa-social-header h2 {
      margin: 0 0 8px;
      font-size: 26px;
    }

    .anisa-social-header p {
      color: #777;
      margin: 0;
    }

    .anisa-friends-card {
      background: var(--white, #fff);
      border: 1px solid var(--line, #eee);
      border-radius: 16px;
      padding: 20px;
      margin-bottom: 20px;
    }

    .anisa-friends-card h3 {
      margin-top: 0;
    }

    .anisa-friend-search {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
    }

    .anisa-friend-search input {
      flex: 1;
      min-width: 180px;
      padding: 13px;
      border: 1px solid #ddd;
      border-radius: 10px;
      font: inherit;
    }

    .anisa-friends-btn {
      border: 0;
      border-radius: 10px;
      padding: 11px 16px;
      cursor: pointer;
      background: #321078;
      color: white;
      font-weight: 600;
    }

    .anisa-friends-btn.secondary {
      background: #eeeaf5;
      color: #321078;
    }

    .anisa-friends-btn.danger {
      background: #b42318;
      color: white;
    }

    .anisa-friends-btn:disabled {
      opacity: .55;
      cursor: not-allowed;
    }

    .anisa-friend-list {
      display: grid;
      gap: 12px;
    }

    .anisa-friend-item {
      display: flex;
      align-items: center;
      gap: 12px;
      border: 1px solid #eee;
      border-radius: 12px;
      padding: 12px;
      flex-wrap: wrap;
    }

    .anisa-friend-avatar {
      width: 44px;
      height: 44px;
      flex: 0 0 44px;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      border-radius: 50%;
      background: #321078;
      color: white;
      font-weight: bold;
      font-size: 18px;
    }

    .anisa-friend-avatar img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      border-radius: 50%;
    }

    .anisa-friend-info {
      flex: 1;
      min-width: 120px;
    }

    .anisa-friend-info strong {
      display: block;
      overflow-wrap: anywhere;
    }

    .anisa-friend-info small {
      display: block;
      color: #777;
      margin-top: 4px;
      overflow-wrap: anywhere;
    }

    .anisa-friend-actions {
      display: flex;
      gap: 7px;
      flex-wrap: wrap;
    }

    .anisa-status {
      margin-top: 12px;
      padding: 10px;
      border-radius: 8px;
      font-size: 14px;
    }

    .anisa-status[hidden] {
      display: none;
    }

    .anisa-status.error {
      background: #fff0f0;
      color: #a21b1b;
    }

    .anisa-status.success {
      background: #eaf8ef;
      color: #176b35;
    }

    .anisa-status.info {
      background: #f1effa;
      color: #321078;
    }

    .anisa-empty {
      color: #888;
      padding: 12px 0;
    }

    @media(max-width: 600px) {
      .anisa-social {
        padding: 12px;
      }

      .anisa-friends-card {
        padding: 15px;
      }

      .anisa-friend-actions {
        width: 100%;
      }
    }
  `;

  document.head.appendChild(style);
}

/* =====================================================
   FRIEND AVATAR HELPER
   ===================================================== */

function setFriendAvatar(element, user) {
  if (!element || !user) return;

  const avatarUrl = user.avatar_url;

  element.replaceChildren();

  if (avatarUrl) {
    const image = document.createElement("img");

    image.src = avatarUrl;
    image.alt = `${user.full_name || "ANISA User"} profile picture`;

    image.onerror = () => {
      image.remove();
      element.textContent =
        (user.full_name || user.email || "?").charAt(0).toUpperCase();
    };

    element.appendChild(image);
  } else {
    element.textContent =
      (user.full_name || user.email || "?").charAt(0).toUpperCase();
  }
}

/* =====================================================
   FRIENDS SYSTEM — SOCIAL PAGE UI
   ===================================================== */

function renderSocialPage() {
  const page = $("page-social");

  if (!page) return;

  addFriendsStyles();

  let root = $("anisa-social-root");

  if (!root) {
    root = createElement("div", "anisa-social");
    root.id = "anisa-social-root";
    page.replaceChildren(root);
  }

  root.replaceChildren();

  const header = createElement("div", "anisa-social-header");

  header.append(
    createElement("h2", "", "ANISA Friends"),
    createElement(
      "p",
      "",
      "Hiriyoota haaraa barbaadi, request ergi, hiriyoota kee waliin wal qunnami."
    )
  );

  root.appendChild(header);

  if (!currentUser) {
    const card = createElement("div", "anisa-friends-card");

    card.append(
      createElement("h3", "", "ANISA Social"),
      createElement(
        "p",
        "",
        "Friends System fayyadamuuf account kee seeni."
      )
    );

    const loginButton = createElement(
      "button",
      "anisa-friends-btn",
      "Seeni / Account Uumi"
    );

    loginButton.type = "button";
    loginButton.addEventListener("click", openAuth);

    card.appendChild(loginButton);
    root.appendChild(card);

    return;
  }

  const searchCard = createElement("section", "anisa-friends-card");

  searchCard.appendChild(
    createElement("h3", "", "🔎 Hiriyoota Barbaadi")
  );

  const searchRow = createElement("div", "anisa-friend-search");

  const searchInput = document.createElement("input");

  searchInput.type = "search";
  searchInput.id = "anisa-friend-search-input";
  searchInput.placeholder = "Maqaa ykn email galchi...";

  const searchButton = createElement(
    "button",
    "anisa-friends-btn",
    "Barbaadi"
  );

  searchButton.type = "button";

  searchRow.append(searchInput, searchButton);

  const searchStatus = createElement("div", "anisa-status info");

  searchStatus.hidden = true;

  const searchResults = createElement("div", "anisa-friend-list");

  searchResults.id = "anisa-friend-search-results";

  searchCard.append(searchRow, searchStatus, searchResults);
  root.appendChild(searchCard);

  searchButton.addEventListener("click", async () => {
    await searchFriends(searchInput.value);
  });

  searchInput.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      searchButton.click();
    }
  });

  const requestsCard = createElement("section", "anisa-friends-card");

  requestsCard.appendChild(
    createElement("h3", "", "📩 Friend Requests")
  );

  const requestsList = createElement("div", "anisa-friend-list");

  requestsList.id = "anisa-incoming-requests";

  requestsCard.appendChild(requestsList);
  root.appendChild(requestsCard);

  const friendsCard = createElement("section", "anisa-friends-card");

  friendsCard.appendChild(
    createElement("h3", "", "👥 Hiriyoota Koo")
  );

  const friendsList = createElement("div", "anisa-friend-list");

  friendsList.id = "anisa-my-friends";

  friendsCard.appendChild(friendsList);
  root.appendChild(friendsCard);

  renderIncomingRequests();
  renderMyFriends();
}

/* =====================================================
   FRIENDS SYSTEM — SEARCH USERS
   ===================================================== */

async function searchFriends(searchTerm) {
  if (!supabaseClient || !currentUser) {
    openAuth();
    return;
  }

  const term = searchTerm.trim();

  const results = $("anisa-friend-search-results");
  const status = document.querySelector(
    "#anisa-social-root .anisa-status"
  );

  if (!results) return;

  results.replaceChildren();

  if (term.length < 2) {
    showStatus(
      status,
      "Maaloo maqaa ykn email qubee lamaa ol galchi.",
      "info"
    );

    return;
  }

  showStatus(status, "Namoota barbaadaa jira...", "info");

  try {
    const safeTerm = term.replace(/[,%()]/g, "");

    const { data, error } = await supabaseClient
      .from("profiles")
      .select("id,full_name,email,avatar_url")
      .or(
        `full_name.ilike.%${safeTerm}%,email.ilike.%${safeTerm}%`
      )
      .neq("id", currentUser.id)
      .limit(20);

    if (error) throw error;

    friendSearchResults = data || [];

    if (!friendSearchResults.length) {
      showStatus(status, "Namni barbaadde hin argamne.", "info");
      return;
    }

    const ids = friendSearchResults.map(user => user.id);

    const { data: relations, error: relationError } =
      await supabaseClient
        .from("friend_requests")
        .select("id,sender_id,receiver_id,status")
        .or(
          `sender_id.eq.${currentUser.id},receiver_id.eq.${currentUser.id}`
        );

    if (relationError) throw relationError;

    const relationMap = new Map();

    (relations || []).forEach(relation => {
      const otherId =
        relation.sender_id === currentUser.id
          ? relation.receiver_id
          : relation.sender_id;

      if (ids.includes(otherId)) {
        relationMap.set(otherId, relation);
      }
    });

    friendSearchResults.forEach(user => {
      renderFriendSearchResult(
        user,
        relationMap.get(user.id),
        results
      );
    });

    showStatus(
      status,
      `${friendSearchResults.length} namni argame.`,
      "success"
    );

  } catch (error) {
    console.error("Friend search error:", error);

    showStatus(
      status,
      error.message || "Barbaaduun hin milkoofne.",
      "error"
    );
  }
}

function renderFriendSearchResult(user, relation, container) {
  const item = createElement("div", "anisa-friend-item");

  const avatar = createElement("div", "anisa-friend-avatar");

  setFriendAvatar(avatar, user);

  const info = createElement("div", "anisa-friend-info");

  info.append(
    createElement("strong", "", user.full_name || "ANISA User"),
    createElement("small", "", user.email || "")
  );

  const actions = createElement("div", "anisa-friend-actions");

  const button = createElement("button", "anisa-friends-btn");

  button.type = "button";

  if (!relation || relation.status === "rejected") {
    button.textContent = "➕ Add Friend";

    button.addEventListener("click", async () => {
      button.disabled = true;

      await sendFriendRequest(user.id);

      button.disabled = false;

      await searchFriends(
        $("anisa-friend-search-input")?.value || ""
      );
    });

  } else if (relation.status === "accepted") {
    button.textContent = "✓ Friends";
    button.disabled = true;

  } else if (relation.status === "pending") {
    if (relation.sender_id === currentUser.id) {
      button.textContent = "Request Sent";
      button.disabled = true;
    } else {
      button.textContent = "Accept Request";

      button.addEventListener("click", async () => {
        await respondToFriendRequest(relation.id, "accepted");
        await searchFriends(
          $("anisa-friend-search-input")?.value || ""
        );
        await loadFriendsData();
      });
    }
  }

  actions.appendChild(button);
  item.append(avatar, info, actions);
  container.appendChild(item);
}

/* =====================================================
   FRIENDS SYSTEM — SEND REQUEST
   ===================================================== */

async function sendFriendRequest(receiverId) {
  if (!supabaseClient || !currentUser) {
    openAuth();
    return;
  }

  if (receiverId === currentUser.id) return;

  try {
    const { data: existing, error: existingError } =
      await supabaseClient
        .from("friend_requests")
        .select("id,sender_id,receiver_id,status")
        .or(
          `and(sender_id.eq.${currentUser.id},receiver_id.eq.${receiverId}),and(sender_id.eq.${receiverId},receiver_id.eq.${currentUser.id})`
        )
        .maybeSingle();

    if (existingError) throw existingError;

    if (existing?.status === "accepted") {
      alert("Isin hiriyoota dha.");
      return;
    }

    if (existing?.status === "pending") {
      alert(
        existing.sender_id === currentUser.id
          ? "Request duraan ergameera."
          : "Namni kun request siif ergeera. Request isaa fudhadhu."
      );

      return;
    }

    if (existing?.status === "rejected") {
      const { error: deleteError } = await supabaseClient
        .from("friend_requests")
        .delete()
        .eq("id", existing.id);

      if (deleteError) throw deleteError;
    }

    const { error } = await supabaseClient
      .from("friend_requests")
      .insert({
        sender_id: currentUser.id,
        receiver_id: receiverId,
        status: "pending"
      });

    if (error) throw error;

    alert("Friend Request milkaa'inaan ergameera!");

    await loadFriendsData();

  } catch (error) {
    console.error("Send request error:", error);

    alert(
      error.message ||
      "Friend Request erguun hin milkoofne."
    );
  }
}

/* =====================================================
   FRIENDS SYSTEM — LOAD REQUESTS AND FRIENDS
   ===================================================== */

async function loadFriendsData() {
  if (!supabaseClient || !currentUser) return;

  try {
    const { data, error } = await supabaseClient
      .from("friend_requests")
      .select("id,sender_id,receiver_id,status,created_at")
      .or(
        `sender_id.eq.${currentUser.id},receiver_id.eq.${currentUser.id}`
      )
      .order("created_at", { ascending: false });

    if (error) throw error;

    const relations = data || [];

    const senderIds = [
      ...new Set(
        relations
          .filter(item =>
            item.status === "pending" &&
            item.receiver_id === currentUser.id
          )
          .map(item => item.sender_id)
      )
    ];

    const friendIds = [
      ...new Set(
        relations
          .filter(item => item.status === "accepted")
          .map(item =>
            item.sender_id === currentUser.id
              ? item.receiver_id
              : item.sender_id
          )
      )
    ];

    const allIds = [...new Set([...senderIds, ...friendIds])];

    let profiles = [];

    if (allIds.length) {
      const { data: profileData, error: profileError } =
        await supabaseClient
          .from("profiles")
          .select("id,full_name,email,avatar_url")
          .in("id", allIds);

      if (profileError) throw profileError;

      profiles = profileData || [];
    }

    const profileMap = new Map(
      profiles.map(profile => [profile.id, profile])
    );

    incomingRequests = relations
      .filter(item =>
        item.status === "pending" &&
        item.receiver_id === currentUser.id
      )
      .map(item => ({
        ...item,
        profile: profileMap.get(item.sender_id)
      }));

    myFriends = relations
      .filter(item => item.status === "accepted")
      .map(item => {
        const otherId =
          item.sender_id === currentUser.id
            ? item.receiver_id
            : item.sender_id;

        return {
          ...item,
          profile: profileMap.get(otherId)
        };
      })
      .filter(item => item.profile);

    renderIncomingRequests();
    renderMyFriends();

  } catch (error) {
    console.error("Friends loading error:", error);

    const requestList = $("anisa-incoming-requests");

    if (requestList) {
      requestList.textContent =
        "Friends data fe'uun hin danda'amne: " + error.message;
    }
  }
}

/* =====================================================
   FRIENDS SYSTEM — RENDER REQUESTS
   ===================================================== */

function renderIncomingRequests() {
  const container = $("anisa-incoming-requests");

  if (!container) return;

  container.replaceChildren();

  if (!incomingRequests.length) {
    container.appendChild(
      createElement(
        "p",
        "anisa-empty",
        "Friend Request haaraan hin jiru."
      )
    );

    return;
  }

  incomingRequests.forEach(request => {
    const user = request.profile;

    if (!user) return;

    const item = createElement("div", "anisa-friend-item");

    const avatar = createElement("div", "anisa-friend-avatar");

    setFriendAvatar(avatar, user);

    const info = createElement("div", "anisa-friend-info");

    info.append(
      createElement("strong", "", user.full_name || "ANISA User"),
      createElement("small", "", user.email || "")
    );

    const actions = createElement("div", "anisa-friend-actions");

    const accept = createElement(
      "button",
      "anisa-friends-btn",
      "Accept"
    );

    accept.type = "button";

    accept.addEventListener("click", async () => {
      accept.disabled = true;

      await respondToFriendRequest(request.id, "accepted");
      await loadFriendsData();
    });

    const reject = createElement(
      "button",
      "anisa-friends-btn danger",
      "Reject"
    );

    reject.type = "button";

    reject.addEventListener("click", async () => {
      reject.disabled = true;

      await respondToFriendRequest(request.id, "rejected");
      await loadFriendsData();
    });

    actions.append(accept, reject);
    item.append(avatar, info, actions);

    container.appendChild(item);
  });
}

/* =====================================================
   FRIENDS SYSTEM — ACCEPT OR REJECT
   ===================================================== */

async function respondToFriendRequest(requestId, status) {
  if (!["accepted", "rejected"].includes(status)) {
    return;
  }

  if (!supabaseClient || !currentUser) return;

  try {
    const { error } = await supabaseClient
      .from("friend_requests")
      .update({
        status,
        updated_at: new Date().toISOString()
      })
      .eq("id", requestId)
      .eq("receiver_id", currentUser.id)
      .eq("status", "pending");

    if (error) throw error;

    if (status === "accepted") {
      alert("Friend Request fudhatameera!");
    }

  } catch (error) {
    console.error("Request response error:", error);

    alert(
      error.message ||
      "Request deebisuun hin milkoofne."
    );
  }
}

/* =====================================================
   FRIENDS SYSTEM — RENDER MY FRIENDS
   ===================================================== */

function renderMyFriends() {
  const container = $("anisa-my-friends");

  if (!container) return;

  container.replaceChildren();

  if (!myFriends.length) {
    container.appendChild(
      createElement(
        "p",
        "anisa-empty",
        "Ammaaf hiriyyaa hin qabdu. Namoota barbaadi!"
      )
    );

    return;
  }

  myFriends.forEach(friend => {
    const user = friend.profile;

    if (!user) return;

    const item = createElement("div", "anisa-friend-item");

    const avatar = createElement("div", "anisa-friend-avatar");

    setFriendAvatar(avatar, user);

    const info = createElement("div", "anisa-friend-info");

    info.append(
      createElement("strong", "", user.full_name || "ANISA User"),
      createElement("small", "", user.email || "")
    );

    const actions = createElement("div", "anisa-friend-actions");

    const remove = createElement(
      "button",
      "anisa-friends-btn danger",
      "Remove Friend"
    );

    remove.type = "button";

    remove.addEventListener("click", async () => {
      const confirmed = confirm(
        `${user.full_name || user.email} hiriyoota kee keessaa haquu barbaaddaa?`
      );

      if (!confirmed) return;

      remove.disabled = true;

      await removeFriend(friend.id);
      await loadFriendsData();
    });

    actions.appendChild(remove);

    item.append(avatar, info, actions);
    container.appendChild(item);
  });
}

/* =====================================================
   FRIENDS SYSTEM — REMOVE FRIEND
   ===================================================== */

async function removeFriend(requestId) {
  if (!supabaseClient || !currentUser) return;

  try {
    const { error } = await supabaseClient
      .from("friend_requests")
      .delete()
      .eq("id", requestId);

    if (error) throw error;

    alert("Hiriyummaan addaan citeera.");

  } catch (error) {
    console.error("Remove friend error:", error);

    alert(
      error.message ||
      "Hiriyyaa haquun hin milkoofne."
    );
  }
}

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

console.log("ANISA AI 4.0 ready.");
