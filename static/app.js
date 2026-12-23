
/* =========================================================
   ANISA AI 4.0 — COMPLETE APP.JS
   English Default + Afaan Oromoo Option
   Chat, Supabase Auth, Profile, Avatar, Friends,
   Chat History, Voice, Image Upload and Shorts
   ========================================================= */

/* =========================
   1. GLOBAL VARIABLES
========================= */

const $ = (id) => document.getElementById(id);

let supabaseClient = null;
let currentUser = null;
let chatHistory = [];
let currentConversationId = null;
let selectedImageFile = null;
let authMode = "login";
let isSending = false;
let recognition = null;

const STORAGE_KEY = "anisa_ai_chat_history";
const LANGUAGE_KEY = "anisa_language";

const SUPPORTED_LANGUAGES = {
  en: {
    name: "English",
    voice: "en-US"
  },
  om: {
    name: "Afaan Oromoo",
    voice: "om-ET"
  },
  am: {
    name: "Amharic",
    voice: "am-ET"
  },
  sw: {
    name: "Swahili",
    voice: "sw-KE"
  },
  ti: {
    name: "Tigrinya",
    voice: "ti-ET"
  },
  ar: {
    name: "Arabic",
    voice: "ar-SA"
  },
  fr: {
    name: "French",
    voice: "fr-FR"
  },
  es: {
    name: "Spanish",
    voice: "es-ES"
  }
};

function getLanguage() {
  const selected = $("language")?.value;
  const saved = localStorage.getItem(LANGUAGE_KEY);

  const language = selected || saved || "en";

  return SUPPORTED_LANGUAGES[language]
    ? language
    : "en";
}

function getLanguageInstruction() {
  const language = getLanguage();
  const name = SUPPORTED_LANGUAGES[language].name;

  return `Respond in ${name}. Use ${name} as the primary response language unless the user explicitly requests another language.`;
}

/* =========================
   2. HELPERS
========================= */

function showStatus(message, type = "info") {
  let status = $("app-status");

  if (!status) {
    status = document.createElement("div");
    status.id = "app-status";

    Object.assign(status.style, {
      position: "fixed",
      right: "20px",
      bottom: "20px",
      zIndex: "999999",
      padding: "12px 18px",
      borderRadius: "10px",
      color: "#fff",
      background: "#321078",
      maxWidth: "320px",
      boxShadow: "0 4px 15px rgba(0,0,0,.2)"
    });

    document.body.appendChild(status);
  }

  status.textContent = message;

  status.style.background =
    type === "error" ? "#b42318" :
    type === "success" ? "#16803c" :
    "#321078";

  status.hidden = false;

  clearTimeout(status.hideTimer);

  status.hideTimer = setTimeout(() => {
    status.hidden = true;
  }, 4000);
}

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    };

    return entities[character];
  });
}

function makeId() {
  if (window.crypto?.randomUUID) {
    return window.crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function saveLocalHistory() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(chatHistory)
    );
  } catch (error) {
    console.error("History save error:", error);
  }
}

function loadLocalHistory() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    chatHistory = saved ? JSON.parse(saved) : [];

    if (!Array.isArray(chatHistory)) {
      chatHistory = [];
    }
  } catch (error) {
    console.error("History load error:", error);
    chatHistory = [];
  }

  renderMessages();
  renderChatHistory();
}

/* =========================
   3. PAGE NAVIGATION
========================= */

function openPage(pageName) {
  document.querySelectorAll(".page").forEach((page) => {
    page.classList.remove("active");
    page.hidden = true;
  });

  const selectedPage = $(`page-${pageName}`);

  if (selectedPage) {
    selectedPage.hidden = false;
    selectedPage.classList.add("active");
  }

  document.querySelectorAll("[data-page]").forEach((item) => {
    item.classList.toggle(
      "active",
      item.dataset.page === pageName
    );
  });

  const pageTitles = {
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

  const title = $("page-name") || $("page-title");

  if (title) {
    title.textContent = pageTitles[pageName] || "ANISA AI";
  }

  if (pageName === "social") {
    renderSocialPage();
  }

  $("sidebar")?.classList.remove("open");
}

document.querySelectorAll("[data-page]").forEach((item) => {
  item.addEventListener("click", () => {
    openPage(item.dataset.page);
  });
});

$("mobile-menu")?.addEventListener("click", () => {
  $("sidebar")?.classList.toggle("open");
});

/* =========================
   4. CHAT DISPLAY
========================= */

function renderMessages() {
  const chat = $("chat");

  if (!chat) return;

  chat.innerHTML = "";

  const intro = $("intro");

  if (intro) {
    intro.hidden = chatHistory.length > 0;
  }

  chatHistory.forEach((message) => {
    const messageElement = document.createElement("div");

    messageElement.className =
      `message ${message.role === "user"
        ? "user-message"
        : "assistant-message"}`;

    const content = document.createElement("div");
    content.className = "message-content";

    if (message.image) {
      const image = document.createElement("img");

      image.src = message.image;
      image.alt = "Uploaded image";

      Object.assign(image.style, {
        maxWidth: "220px",
        maxHeight: "220px",
        display: "block",
        borderRadius: "12px",
        marginBottom: "8px"
      });

      content.appendChild(image);
    }

    const text = document.createElement("div");
    text.textContent = message.content || "";

    content.appendChild(text);
    messageElement.appendChild(content);
    chat.appendChild(messageElement);
  });

  chat.scrollTop = chat.scrollHeight;
}

/* =========================
   5. CHAT HISTORY
========================= */

function renderChatHistory() {
  const list = $("history-list");
  const empty = $("history-empty");

  if (!list) return;

  list.innerHTML = "";

  if (empty) {
    empty.hidden = chatHistory.length > 0;
  }

  if (!chatHistory.length) return;

  const firstMessage = chatHistory.find(
    (message) => message.role === "user"
  );

  const button = document.createElement("button");

  button.type = "button";
  button.className = "history-item";
  button.textContent =
    firstMessage?.content?.slice(0, 35) ||
    "New conversation";

  button.addEventListener("click", () => {
    renderMessages();
    $("history-panel")?.classList.remove("open");
  });

  list.appendChild(button);
}

function newChat() {
  chatHistory = [];
  currentConversationId = makeId();

  saveLocalHistory();
  renderMessages();
  renderChatHistory();

  if ($("message")) {
    $("message").value = "";
    $("message").focus();
  }

  clearSelectedImage();
}

$("new-chat")?.addEventListener("click", newChat);

$("toggle-history")?.addEventListener("click", () => {
  $("history-panel")?.classList.toggle("open");
});

/* =========================
   6. SEND CHAT MESSAGE
========================= */

async function sendMessage(event) {
  event?.preventDefault();

  if (isSending) return;

  const input = $("message");
  const text = input?.value.trim() || "";

  if (!text && !selectedImageFile) {
    showStatus("Please enter a message or select an image.", "error");
    return;
  }

  if (!currentConversationId) {
    currentConversationId = makeId();
  }

  isSending = true;

  if ($("send")) {
    $("send").disabled = true;
  }

  try {
    const imageFile = selectedImageFile;
    const previousHistory = [...chatHistory];

    let imageData = null;

    if (imageFile) {
      imageData = await readImageAsDataURL(imageFile);
    }

    chatHistory.push({
      id: makeId(),
      role: "user",
      content: text,
      image: imageData,
      created_at: new Date().toISOString()
    });

    saveLocalHistory();
    renderMessages();

    if (input) input.value = "";

    clearSelectedImage();

    const language = getLanguage();

    let response;

    if (imageFile) {
      const formData = new FormData();

      formData.append("image", imageFile);
      formData.append("message", text);
      formData.append("language", language);
      formData.append(
        "language_instruction",
        getLanguageInstruction()
      );

      response = await fetch("/api/analyze-image", {
        method: "POST",
        body: formData
      });

    } else {
      response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          message: text,
          language,
          language_instruction: getLanguageInstruction(),
          history: previousHistory
            .slice(-10)
            .map(({ role, content }) => ({
              role,
              content
            })),
          conversation_id: currentConversationId,
          user_id: currentUser?.id || null
        })
      });
    }

    const rawResponse = await response.text();

    let data;

    try {
      data = JSON.parse(rawResponse);
    } catch {
      throw new Error(
        "Invalid server response. Please check the backend."
      );
    }

    if (!response.ok) {
      throw new Error(
        data.error ||
        data.message ||
        "Server error"
      );
    }

    const answer =
      data.reply ||
      data.response ||
      data.message ||
      data.answer ||
      "I could not generate a response.";

    chatHistory.push({
      id: makeId(),
      role: "assistant",
      content: answer,
      created_at: new Date().toISOString()
    });

    saveLocalHistory();
    renderMessages();
    renderChatHistory();

    await saveConversationToSupabase();

  } catch (error) {
    console.error("Chat error:", error);

    chatHistory.push({
      id: makeId(),
      role: "assistant",
      content: `Error: ${error.message}`
    });

    saveLocalHistory();
    renderMessages();
    renderChatHistory();

    showStatus(error.message, "error");

  } finally {
    isSending = false;

    if ($("send")) {
      $("send").disabled = false;
    }
  }
}

$("chat-form")?.addEventListener("submit", sendMessage);

/* =========================
   7. SAVE CHAT TO SUPABASE
========================= */

async function saveConversationToSupabase() {
  if (!supabaseClient || !currentUser || !chatHistory.length) {
    return;
  }

  try {
    const firstMessage = chatHistory.find(
      (message) => message.role === "user"
    );

    const record = {
      id: currentConversationId,
      user_id: currentUser.id,
      title: firstMessage?.content?.slice(0, 80) || "ANISA AI Chat",
      messages: chatHistory,
      updated_at: new Date().toISOString()
    };

    const { error } = await supabaseClient
      .from("chat_history")
      .upsert(record);

    if (error) {
      console.warn("Chat history save:", error.message);
    }

  } catch (error) {
    console.error("Save conversation error:", error);
  }
}

/* =========================
   8. IMAGE UPLOAD
========================= */

function readImageAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(
      new Error("Could not read the selected image.")
    );

    reader.readAsDataURL(file);
  });
}

function clearSelectedImage() {
  selectedImageFile = null;

  const preview = $("image-preview");
  const input = $("image-input");
  const image = $("selected-image");

  if (preview) {
    preview.hidden = true;
  }

  if (image) {
    image.removeAttribute("src");
  }

  if (input) {
    input.value = "";
  }
}

$("image-button")?.addEventListener("click", () => {
  $("image-input")?.click();
});

$("image-input")?.addEventListener("change", (event) => {
  const file = event.target.files?.[0];

  if (!file) return;

  if (!file.type.startsWith("image/")) {
    showStatus("Please select an image file.", "error");
    event.target.value = "";
    return;
  }

  if (file.size > 10 * 1024 * 1024) {
    showStatus("Image must be smaller than 10MB.", "error");
    event.target.value = "";
    return;
  }

  selectedImageFile = file;

  const preview = $("image-preview");
  const image = $("selected-image");

  if (preview && image) {
    if (image.dataset.objectUrl) {
      URL.revokeObjectURL(image.dataset.objectUrl);
    }

    const objectUrl = URL.createObjectURL(file);

    image.src = objectUrl;
    image.dataset.objectUrl = objectUrl;

    preview.hidden = false;
  }
});

$("remove-image")?.addEventListener("click", clearSelectedImage);

/* =========================
   9. VOICE INPUT
========================= */

function setupVoiceInput() {
  const SpeechRecognition =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

  if (!SpeechRecognition) return;

  recognition = new SpeechRecognition();

  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.lang =
    SUPPORTED_LANGUAGES[getLanguage()]?.voice || "en-US";

  recognition.onstart = () => {
    if ($("voice-status")) {
      $("voice-status").textContent = "Listening...";
    }
  };

  recognition.onresult = (event) => {
    const transcript = event.results[0][0].transcript;

    if ($("message")) {
      $("message").value +=
        ($("message").value ? " " : "") + transcript;
    }
  };

  recognition.onerror = (event) => {
    console.error("Voice recognition error:", event.error);
    showStatus("Voice recognition failed.", "error");
  };

  recognition.onend = () => {
    if ($("voice-status")) {
      $("voice-status").textContent = "";
    }
  };
}

setupVoiceInput();

$("voice-input")?.addEventListener("click", () => {
  if (!recognition) {
    showStatus(
      "Your browser does not support voice recognition.",
      "error"
    );
    return;
  }

  recognition.lang =
    SUPPORTED_LANGUAGES[getLanguage()]?.voice || "en-US";

  try {
    recognition.start();
  } catch (error) {
    console.warn("Voice recognition:", error);
  }
});

/* =========================
   10. TEXT TO SPEECH
========================= */

function speakText(text) {
  if (!("speechSynthesis" in window)) return;

  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text);

  utterance.lang =
    SUPPORTED_LANGUAGES[getLanguage()]?.voice || "en-US";

  utterance.rate = 1;

  window.speechSynthesis.speak(utterance);
}

/* =========================
   11. SHORTS VIDEO
========================= */

$("short-file")?.addEventListener("change", (event) => {
  const file = event.target.files?.[0];

  if (!file) return;

  if (!file.type.startsWith("video/")) {
    showStatus("Please select a video file.", "error");
    event.target.value = "";
    return;
  }

  const preview = $("short-preview");

  if (!preview) return;

  preview.innerHTML = "";

  const video = document.createElement("video");

  video.src = URL.createObjectURL(file);
  video.controls = true;
  video.playsInline = true;

  Object.assign(video.style, {
    width: "100%",
    maxWidth: "500px",
    borderRadius: "12px"
  });

  preview.appendChild(video);
});

/* =========================
   12. AUTH MODAL
========================= */

function openAuth(mode = "login") {
  closeProfile();

  authMode = mode;

  const modal = $("auth-modal");

  if (!modal) return;

  modal.hidden = false;

  if ($("auth-title")) {
    $("auth-title").textContent =
      mode === "register" ? "Create Account" : "Welcome Back";
  }

  if ($("auth-description")) {
    $("auth-description").textContent =
      mode === "register"
        ? "Create your ANISA AI account."
        : "Sign in to ANISA AI.";
  }

  if ($("auth-submit")) {
    $("auth-submit").textContent =
      mode === "register" ? "Register" : "Login";
  }

  if ($("auth-name-wrap")) {
    $("auth-name-wrap").hidden = mode !== "register";
  }

  if ($("auth-switch")) {
    $("auth-switch").textContent =
      mode === "register"
        ? "Already have an account? Login"
        : "Create an account";
  }

  if ($("auth-message")) {
    $("auth-message").textContent = "";
  }

  modal.setAttribute("aria-hidden", "false");
}

function closeAuth() {
  const modal = $("auth-modal");

  if (modal) {
    modal.hidden = true;
    modal.setAttribute("aria-hidden", "true");
  }
}

$("auth-open")?.addEventListener("click", () => {
  openAuth("login");
});

$("auth-close")?.addEventListener("click", closeAuth);

$("auth-backdrop")?.addEventListener("click", closeAuth);

$("auth-switch")?.addEventListener("click", () => {
  openAuth(authMode === "login" ? "register" : "login");
});

/* =========================
   13. PROFILE MODAL
========================= */

function openProfile() {
  closeAuth();

  if (!currentUser) {
    openAuth("login");
    return;
  }

  const modal = $("profile-details");

  if (!modal) return;

  modal.hidden = false;
  modal.setAttribute("aria-hidden", "false");

  updateAccountUI();
  createProfilePictureControls();
}

function closeProfile() {
  const modal = $("profile-details");

  if (modal) {
    modal.hidden = true;
    modal.setAttribute("aria-hidden", "true");
  }
}

$("profile-open")?.addEventListener("click", openProfile);
$("profile-open-top")?.addEventListener("click", openProfile);
$("profile-close")?.addEventListener("click", closeProfile);

$("profile-details")?.addEventListener("click", (event) => {
  if (event.target === $("profile-details")) {
    closeProfile();
  }
});

/* =========================
   14. ACCOUNT UI
========================= */

function getDefaultAvatar() {
  return "data:image/svg+xml," + encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" width="100" height="100">
      <rect width="100" height="100" rx="50" fill="#321078"/>
      <text x="50" y="63" font-size="45" text-anchor="middle" fill="#fff">👤</text>
    </svg>
  `);
}

function updateAccountUI() {
  const name =
    currentUser?.user_metadata?.full_name ||
    currentUser?.email?.split("@")[0] ||
    "Welcome";

  const email = currentUser?.email || "";

  const avatarUrl =
    currentUser?.user_metadata?.avatar_url ||
    getDefaultAvatar();

  if ($("account-name")) {
    $("account-name").textContent = name;
  }

  if ($("account-status")) {
    $("account-status").textContent = currentUser
      ? email
      : "Guest account · Sign in";
  }

  if ($("profile-name")) {
    $("profile-name").textContent =
      currentUser ? name : "My Profile";
  }

  if ($("profile-email")) {
    $("profile-email").textContent = email;
  }

  if ($("profile-avatar")) {
    $("profile-avatar").src = avatarUrl;
    $("profile-avatar").alt = `${name} profile picture`;
  }

  if ($("account-avatar")) {
    $("account-avatar").src = avatarUrl;
  }

  if ($("auth-open")) {
    $("auth-open").hidden = !!currentUser;
  }

  if ($("profile-open")) {
    $("profile-open").hidden = !currentUser;
  }

  if ($("profile-open-top")) {
    $("profile-open-top").title =
      currentUser ? "My Profile" : "Login / Register";
  }
}

/* =========================
   15. PROFILE PICTURE CONTROLS
========================= */

function createProfilePictureControls() {
  const modal = $("profile-details");

  if (!modal) return;

  const container =
    modal.querySelector(".profile-card") || modal;

  if ($("anisa-profile-picture-controls")) {
    return;
  }

  const section = document.createElement("div");

  section.id = "anisa-profile-picture-controls";

  Object.assign(section.style, {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    marginTop: "15px",
    width: "100%"
  });

  const uploadButton = document.createElement("button");

  uploadButton.type = "button";
  uploadButton.textContent = "Change Profile Picture";

  const fileInput = document.createElement("input");

  fileInput.type = "file";
  fileInput.accept = "image/*";
  fileInput.hidden = true;

  const removeButton = document.createElement("button");

  removeButton.type = "button";
  removeButton.textContent = "Remove Profile Picture";

  function styleButton(button, background = "#321078") {
    Object.assign(button.style, {
      padding: "11px",
      border: "none",
      borderRadius: "9px",
      cursor: "pointer",
      background,
      color: "#fff",
      fontWeight: "600"
    });
  }

  styleButton(uploadButton);
  styleButton(removeButton, "#b42318");

  uploadButton.addEventListener("click", () => {
    fileInput.click();
  });

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];

    if (file) {
      await uploadProfilePicture(file);
      fileInput.value = "";
    }
  });

  removeButton.addEventListener("click", removeProfilePicture);

  section.append(uploadButton, fileInput, removeButton);
  container.appendChild(section);
}

/* =========================
   16. UPLOAD PROFILE PICTURE
========================= */

async function uploadProfilePicture(file) {
  if (!supabaseClient || !currentUser) {
    showStatus("Please sign in first.", "error");
    return;
  }

  if (!file.type.startsWith("image/")) {
    showStatus("Please select an image file.", "error");
    return;
  }

  if (file.size > 5 * 1024 * 1024) {
    showStatus("Image must be smaller than 5MB.", "error");
    return;
  }

  try {
    showStatus("Uploading profile picture...");

    const extension =
      file.name.split(".").pop()?.toLowerCase() || "jpg";

    const filePath =
      `${currentUser.id}/${Date.now()}.${extension}`;

    const { error: uploadError } =
      await supabaseClient.storage
        .from("avatars")
        .upload(filePath, file, {
          cacheControl: "3600",
          upsert: true,
          contentType: file.type
        });

    if (uploadError) throw uploadError;

    const { data: publicData } =
      supabaseClient.storage
        .from("avatars")
        .getPublicUrl(filePath);

    const avatarUrl = publicData.publicUrl;

    const { data: updatedUser, error: updateError } =
      await supabaseClient.auth.updateUser({
        data: {
          avatar_url: avatarUrl
        }
      });

    if (updateError) throw updateError;

    currentUser = updatedUser.user || currentUser;

    const { error: profileError } =
      await supabaseClient
        .from("profiles")
        .upsert({
          id: currentUser.id,
          full_name:
            currentUser.user_metadata?.full_name || "",
          email: currentUser.email,
          avatar_url: avatarUrl,
          updated_at: new Date().toISOString()
        });

    if (profileError) {
      console.warn("Profile table update:", profileError.message);
    }

    updateAccountUI();

    showStatus(
      "Profile picture updated successfully.",
      "success"
    );

  } catch (error) {
    console.error("Avatar upload error:", error);

    showStatus(
      `Profile picture upload failed: ${error.message}`,
      "error"
    );
  }
}

/* =========================
   17. REMOVE PROFILE PICTURE
========================= */

async function removeProfilePicture() {
  if (!supabaseClient || !currentUser) return;

  try {
    const { data, error } =
      await supabaseClient.auth.updateUser({
        data: {
          avatar_url: null
        }
      });

    if (error) throw error;

    currentUser = data.user || currentUser;

    const { error: profileError } =
      await supabaseClient
        .from("profiles")
        .upsert({
          id: currentUser.id,
          full_name:
            currentUser.user_metadata?.full_name || "",
          email: currentUser.email,
          avatar_url: null,
          updated_at: new Date().toISOString()
        });

    if (profileError) {
      console.warn(profileError.message);
    }

    updateAccountUI();

    showStatus("Profile picture removed.", "success");

  } catch (error) {
    console.error("Remove avatar error:", error);
    showStatus(error.message, "error");
  }
}

/* =========================
   18. LOGIN / REGISTER
========================= */

$("auth-form")?.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!supabaseClient) {
    showStatus("Supabase is not initialized.", "error");
    return;
  }

  const email = $("auth-email")?.value.trim();
  const password = $("auth-password")?.value;
  const fullName = $("auth-name")?.value.trim();

  const message = $("auth-message");
  const submitButton = $("auth-submit");

  if (!email || !password) {
    showStatus("Please enter email and password.", "error");
    return;
  }

  if (authMode === "register" && password.length < 6) {
    showStatus("Password must contain at least 6 characters.", "error");
    return;
  }

  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = "Please wait...";
  }

  if (message) message.textContent = "";

  try {
    if (authMode === "register") {
      const { data, error } =
        await supabaseClient.auth.signUp({
          email,
          password,
          options: {
            data: {
              full_name: fullName || email.split("@")[0]
            }
          }
        });

      if (error) throw error;

      if (data.session && data.user) {
        currentUser = data.user;

        await ensureMyProfile();

        closeAuth();
        closeProfile();
        updateAccountUI();

        showStatus("Account created successfully!", "success");

      } else {
        if (message) {
          message.textContent =
            "Account created. Please verify your email.";
        }

        showStatus(
          "Please verify your email before signing in.",
          "success"
        );
      }

    } else {
      const { data, error } =
        await supabaseClient.auth.signInWithPassword({
          email,
          password
        });

      if (error) throw error;

      currentUser = data.user;

      await ensureMyProfile();

      closeAuth();
      closeProfile();
      updateAccountUI();

      await loadConversations();
      renderSocialPage();

      showStatus("Login successful!", "success");
    }

  } catch (error) {
    console.error("Authentication error:", error);

    if (message) {
      message.textContent = error.message;
    }

    showStatus(error.message, "error");

  } finally {
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.textContent =
        authMode === "register" ? "Register" : "Login";
    }
  }
});

/* =========================
   19. CREATE / UPDATE PROFILE
========================= */

async function ensureMyProfile() {
  if (!supabaseClient || !currentUser) return;

  const profile = {
    id: currentUser.id,
    full_name:
      currentUser.user_metadata?.full_name ||
      currentUser.email?.split("@")[0] ||
      "ANISA User",
    email: currentUser.email,
    avatar_url:
      currentUser.user_metadata?.avatar_url || null,
    updated_at: new Date().toISOString()
  };

  const { error } = await supabaseClient
    .from("profiles")
    .upsert(profile);

  if (error) {
    console.warn("Profile creation:", error.message);
  }
}

/* =========================
   20. LOGOUT
========================= */

async function logoutUser() {
  if (!supabaseClient) {
    showStatus("Supabase is not connected.", "error");
    return;
  }

  const button = $("auth-logout");

  if (button) {
    button.disabled = true;
    button.textContent = "Logging out...";
  }

  try {
    const { error } = await supabaseClient.auth.signOut();

    if (error) throw error;

    currentUser = null;

    closeProfile();
    closeAuth();

    updateAccountUI();
    renderSocialPage();

    showStatus("Logout successful.", "success");

  } catch (error) {
    console.error("Logout error:", error);
    showStatus(error.message, "error");

  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = "Logout";
    }
  }
}

$("auth-logout")?.addEventListener("click", logoutUser);

/* =========================
   21. LOAD CHAT HISTORY
========================= */

async function loadConversations() {
  if (!supabaseClient || !currentUser) return;

  try {
    const { data, error } = await supabaseClient
      .from("chat_history")
      .select("*")
      .eq("user_id", currentUser.id)
      .order("updated_at", { ascending: false })
      .limit(30);

    if (error) throw error;

    const list = $("history-list");

    if (!list) return;

    list.innerHTML = "";

    if (!data || data.length === 0) {
      if ($("history-empty")) {
        $("history-empty").hidden = false;
      }

      return;
    }

    if ($("history-empty")) {
      $("history-empty").hidden = true;
    }

    data.forEach((conversation) => {
      const button = document.createElement("button");

      button.type = "button";
      button.className = "history-item";
      button.textContent =
        conversation.title || "ANISA Chat";

      button.addEventListener("click", () => {
        chatHistory = Array.isArray(conversation.messages)
          ? conversation.messages
          : [];

        currentConversationId = conversation.id;

        saveLocalHistory();
        renderMessages();
        renderChatHistory();

        $("history-panel")?.classList.remove("open");

        openPage("ai");
      });

      list.appendChild(button);
    });

  } catch (error) {
    console.error("Load conversations error:", error);
  }
}

/* =========================
   22. FRIENDS PAGE
========================= */

function renderSocialPage() {
  const page = $("page-social");

  if (!page) return;

  // Keep the existing HTML. Do not replace the social page.

  const searchInput = $("friend-search");
  const results = $("friend-search-results");

  if (!searchInput || !results) return;

  let searchButton = $("friend-search-button");

  if (!searchButton) {
    searchButton = document.createElement("button");

    searchButton.id = "friend-search-button";
    searchButton.type = "button";
    searchButton.textContent = "Search";

    searchInput.insertAdjacentElement(
      "afterend",
      searchButton
    );

    searchButton.addEventListener("click", searchFriends);
  }

  if (!searchInput.dataset.listenerAdded) {
    searchInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        searchFriends();
      }
    });

    searchInput.dataset.listenerAdded = "true";
  }

  if (currentUser) {
    loadFriendRequests();
    loadFriends();

  } else {
    if ($("friend-requests")) {
      $("friend-requests").textContent =
        "Please sign in to view friend requests.";
    }

    if ($("friends-list")) {
      $("friends-list").textContent =
        "Please sign in to view your friends.";
    }
  }
}

/* =========================
   23. SEARCH FRIENDS
========================= */

async function searchFriends() {
  if (!supabaseClient || !currentUser) {
    showStatus("Please sign in first.", "error");
    return;
  }

  const search = $("friend-search")?.value.trim();

  if (!search) {
    showStatus("Enter a name or email.", "error");
    return;
  }

  const results = $("friend-search-results");

  if (!results) return;

  results.textContent = "Searching...";

  try {
    const safeSearch = search.replace(/[,%()]/g, "");

    const { data, error } = await supabaseClient
      .from("profiles")
      .select("id, full_name, email, avatar_url")
      .or(
        `full_name.ilike.%${safeSearch}%,email.ilike.%${safeSearch}%`
      )
      .neq("id", currentUser.id)
      .limit(20);

    if (error) throw error;

    results.innerHTML = "";

    if (!data || data.length === 0) {
      results.textContent = "No users found.";
      return;
    }

    data.forEach((user) => {
      const row = document.createElement("div");

      Object.assign(row.style, {
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "10px",
        padding: "12px",
        marginBottom: "8px",
        border: "1px solid #ddd",
        borderRadius: "10px"
      });

      const name = document.createElement("span");

      name.textContent =
        `${user.full_name || "ANISA User"} (${user.email || ""})`;

      const button = document.createElement("button");

      button.type = "button";
      button.textContent = "Add Friend";

      button.addEventListener("click", () => {
        sendFriendRequest(user.id);
      });

      row.append(name, button);
      results.appendChild(row);
    });

  } catch (error) {
    console.error("Friend search error:", error);

    results.textContent = error.message;
    showStatus(error.message, "error");
  }
}

/* =========================
   24. SEND FRIEND REQUEST
========================= */

async function sendFriendRequest(receiverId) {
  if (!supabaseClient || !currentUser) return;

  try {
    const { data: existing, error: checkError } =
      await supabaseClient
        .from("friend_requests")
        .select("id,status")
        .or(
          `and(sender_id.eq.${currentUser.id},receiver_id.eq.${receiverId}),and(sender_id.eq.${receiverId},receiver_id.eq.${currentUser.id})`
        )
        .limit(1);

    if (checkError) throw checkError;

    if (existing?.length) {
      showStatus("A friend request already exists.", "info");
      return;
    }

    const { error } = await supabaseClient
      .from("friend_requests")
      .insert({
        sender_id: currentUser.id,
        receiver_id: receiverId,
        status: "pending"
      });

    if (error) throw error;

    showStatus("Friend request sent.", "success");

  } catch (error) {
    console.error("Send friend request error:", error);
    showStatus(error.message, "error");
  }
}

/* =========================
   25. LOAD FRIEND REQUESTS
========================= */

async function loadFriendRequests() {
  if (!supabaseClient || !currentUser) return;

  const container = $("friend-requests");

  if (!container) return;

  container.textContent = "Loading...";

  try {
    const { data, error } = await supabaseClient
      .from("friend_requests")
      .select("*")
      .eq("receiver_id", currentUser.id)
      .eq("status", "pending");

    if (error) throw error;

    container.innerHTML = "";

    if (!data || data.length === 0) {
      container.textContent = "No friend requests.";
      return;
    }

    for (const request of data) {
      const { data: profile, error: profileError } =
        await supabaseClient
          .from("profiles")
          .select("full_name,email")
          .eq("id", request.sender_id)
          .maybeSingle();

      if (profileError) {
        console.warn(profileError.message);
      }

      const row = document.createElement("div");

      row.style.marginBottom = "10px";

      const name = document.createElement("span");

      name.textContent =
        profile?.full_name || profile?.email || "ANISA User";

      const accept = document.createElement("button");

      accept.type = "button";
      accept.textContent = "Accept";

      accept.addEventListener("click", () => {
        respondFriendRequest(request.id, "accepted");
      });

      const reject = document.createElement("button");

      reject.type = "button";
      reject.textContent = "Reject";

      reject.addEventListener("click", () => {
        respondFriendRequest(request.id, "rejected");
      });

      row.append(name, " ", accept, " ", reject);
      container.appendChild(row);
    }

  } catch (error) {
    console.error("Friend requests error:", error);
    container.textContent = error.message;
  }
}

/* =========================
   26. ACCEPT / REJECT REQUEST
========================= */

async function respondFriendRequest(requestId, status) {
  if (!supabaseClient || !currentUser) return;

  try {
    const { error } = await supabaseClient
      .from("friend_requests")
      .update({
        status,
        updated_at: new Date().toISOString()
      })
      .eq("id", requestId)
      .eq("receiver_id", currentUser.id);

    if (error) throw error;

    showStatus(
      status === "accepted"
        ? "Friend request accepted."
        : "Friend request rejected.",
      "success"
    );

    await loadFriendRequests();
    await loadFriends();

  } catch (error) {
    console.error("Friend response error:", error);
    showStatus(error.message, "error");
  }
}

/* =========================
   27. LOAD FRIENDS
========================= */

async function loadFriends() {
  if (!supabaseClient || !currentUser) return;

  const container = $("friends-list");

  if (!container) return;

  container.textContent = "Loading...";

  try {
    const { data, error } = await supabaseClient
      .from("friend_requests")
      .select("*")
      .eq("status", "accepted")
      .or(
        `sender_id.eq.${currentUser.id},receiver_id.eq.${currentUser.id}`
      );

    if (error) throw error;

    container.innerHTML = "";

    if (!data || data.length === 0) {
      container.textContent = "You have no friends yet.";
      return;
    }

    for (const friendship of data) {
      const friendId =
        friendship.sender_id === currentUser.id
          ? friendship.receiver_id
          : friendship.sender_id;

      const { data: profile, error: profileError } =
        await supabaseClient
          .from("profiles")
          .select("full_name,email")
          .eq("id", friendId)
          .maybeSingle();

      if (profileError) {
        console.warn(profileError.message);
      }

      const row = document.createElement("div");

      Object.assign(row.style, {
        padding: "12px",
        marginBottom: "8px",
        border: "1px solid #ddd",
        borderRadius: "10px",
        display: "flex",
        justifyContent: "space-between",
        gap: "10px"
      });

      const name = document.createElement("span");

      name.textContent =
        profile?.full_name || profile?.email || "ANISA User";

      const remove = document.createElement("button");

      remove.type = "button";
      remove.textContent = "Remove";

      remove.addEventListener("click", () => {
        removeFriend(friendship.id);
      });

      row.append(name, remove);
      container.appendChild(row);
    }

  } catch (error) {
    console.error("Load friends error:", error);
    container.textContent = error.message;
  }
}

/* =========================
   28. REMOVE FRIEND
========================= */

async function removeFriend(friendshipId) {
  if (!supabaseClient || !currentUser) return;

  const confirmed = window.confirm(
    "Are you sure you want to remove this friend?"
  );

  if (!confirmed) return;

  try {
    const { error } = await supabaseClient
      .from("friend_requests")
      .delete()
      .eq("id", friendshipId);

    if (error) throw error;

    showStatus("Friend removed.", "success");

    await loadFriends();

  } catch (error) {
    console.error("Remove friend error:", error);
    showStatus(error.message, "error");
  }
}

/* =========================
   29. LANGUAGE SELECTOR
========================= */

function initializeLanguage() {
  const selector = $("language");

  if (!selector) return;

  const savedLanguage =
    localStorage.getItem(LANGUAGE_KEY) || "en";

  selector.value = SUPPORTED_LANGUAGES[savedLanguage]
    ? savedLanguage
    : "en";

  if (!SUPPORTED_LANGUAGES[selector.value]) {
    selector.value = "en";
  }

  selector.addEventListener("change", (event) => {
    const language = event.target.value;

    if (!SUPPORTED_LANGUAGES[language]) {
      selector.value = "en";
      return;
    }

    localStorage.setItem(LANGUAGE_KEY, language);

    if (recognition) {
      recognition.lang =
        SUPPORTED_LANGUAGES[language].voice;
    }

    showStatus(
      `Language changed to ${SUPPORTED_LANGUAGES[language].name}`,
      "success"
    );
  });
}

/* =========================
   30. INITIALIZE SUPABASE
========================= */

async function initializeSupabase() {
  try {
    const response = await fetch("/api/config");

    if (!response.ok) {
      throw new Error("Supabase configuration not found.");
    }

    const config = await response.json();

    const supabaseUrl =
      config.supabase_url || config.supabaseUrl;

    const supabaseKey =
      config.supabase_key || config.supabaseKey;

    if (!supabaseUrl || !supabaseKey) {
      throw new Error(
        "Supabase URL or key is missing from configuration."
      );
    }

    if (!window.supabase?.createClient) {
      throw new Error(
        "Supabase JavaScript library was not loaded."
      );
    }

    supabaseClient = window.supabase.createClient(
      supabaseUrl,
      supabaseKey
    );

    const { data, error } =
      await supabaseClient.auth.getSession();

    if (error) throw error;

    currentUser = data.session?.user || null;

    updateAccountUI();

    if (currentUser) {
      await ensureMyProfile();

      await loadConversations();

      renderSocialPage();
    }

    supabaseClient.auth.onAuthStateChange(
      (event, session) => {
        currentUser = session?.user || null;

        updateAccountUI();

        if (currentUser) {
          closeAuth();

          // Run database requests outside the auth callback.
          setTimeout(async () => {
            if (!currentUser) return;

            try {
              await ensureMyProfile();
              await loadConversations();
              renderSocialPage();
            } catch (error) {
              console.error("Auth background tasks:", error);
            }
          }, 0);

        } else {
          closeProfile();
          closeAuth();

          renderSocialPage();
        }
      }
    );

    console.log("ANISA AI Supabase initialized.");

  } catch (error) {
    console.error("Supabase initialization error:", error);

    showStatus(
      `Supabase error: ${error.message}`,
      "error"
    );
  }
}

/* =========================
   31. APP INITIALIZATION
========================= */

function initializeApp() {
  loadLocalHistory();

  if (!currentConversationId) {
    currentConversationId = makeId();
  }

  initializeLanguage();

  updateAccountUI();

  openPage("home");

  initializeSupabase();

  console.log("ANISA AI 4.0 is ready.");
}

if (document.readyState === "loading") {
  document.addEventListener(
    "DOMContentLoaded",
    initializeApp,
    { once: true }
  );
} else {
  initializeApp();
}

/* =========================================================
   END OF ANISA AI 4.0 APP.JS
   ========================================================= */
