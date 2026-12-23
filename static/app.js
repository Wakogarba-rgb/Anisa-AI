/* =========================================================
   ANISA AI 4.1 — COMPLETE APP.JS
   Matches the supplied index.html
   Features:
   - Supabase authentication and profile
   - AI chat API integration
   - Chat history (local + optional Supabase table)
   - Image attachment preview
   - Voice input and text-to-speech
   - Friends search and friend requests
   - Social profile, posts, follows, likes, comments, sharing
   - ANISA Shorts upload and feed
   ========================================================= */

"use strict";

/* =========================
   1. CONFIGURATION
========================= */

const ANISA_CONFIG = {
  configEndpoint: "/api/config",
  chatEndpoint: "/api/chat", // Change this if your backend uses another route.
  chatHistoryTable: "chat_history",
  profilesTable: "profiles",
  friendRequestsTable: "friend_requests",
  postsTable: "posts",
  followsTable: "follows",
  likesTable: "post_likes",
  commentsTable: "post_comments",
  shortsTable: "shorts",
  avatarsBucket: "avatars",
  postsBucket: "posts",
  shortsBucket: "shorts",
  maxImageBytes: 5 * 1024 * 1024,
  maxPostMediaBytes: 50 * 1024 * 1024,
  maxShortBytes: 100 * 1024 * 1024,
  maxShortDurationSeconds: 15
};

const $ = (id) => document.getElementById(id);

let supabaseClient = null;
let currentUser = null;
let currentProfile = null;
let chatHistory = [];
let selectedImageFile = null;
let selectedImageDataUrl = null;
let authMode = "login";
let currentChatId = null;
let currentLanguage = "om";
let shortPreviewUrl = null;
let socialInitialized = false;

/* =========================
   2. GENERAL HELPERS
========================= */

function showStatus(message, type = "info") {
  let node = $("anisa-status");
  if (!node) {
    node = document.createElement("div");
    node.id = "anisa-status";
    Object.assign(node.style, {
      position: "fixed",
      right: "18px",
      bottom: "18px",
      zIndex: "10001",
      maxWidth: "min(420px, calc(100vw - 36px))",
      padding: "12px 16px",
      borderRadius: "10px",
      color: "#fff",
      fontSize: "14px",
      boxShadow: "0 8px 28px rgba(0,0,0,.2)"
    });
    document.body.appendChild(node);
  }
  node.textContent = message;
  node.style.background =
    type === "error" ? "#b42318" :
    type === "success" ? "#16803c" :
    "#35206e";
  node.hidden = false;
  clearTimeout(showStatus.timer);
  showStatus.timer = setTimeout(() => { node.hidden = true; }, 4200);
}

function safeText(value) {
  return String(value ?? "");
}

function escapeHTML(value) {
  return safeText(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function makeId() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function formatDate(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString();
}

function setButtonBusy(button, busy, busyText = "Please wait...") {
  if (!button) return;
  if (busy) {
    button.dataset.oldText = button.textContent;
    button.disabled = true;
    button.textContent = busyText;
  } else {
    button.disabled = false;
    if (button.dataset.oldText) button.textContent = button.dataset.oldText;
    delete button.dataset.oldText;
  }
}

function requireLogin() {
  if (currentUser) return true;
  openAuthModal();
  showStatus("Please sign in first.", "error");
  return false;
}

function getPublicUrl(bucket, path) {
  const { data } = supabaseClient.storage.from(bucket).getPublicUrl(path);
  return data?.publicUrl || "";
}

function setHidden(element, hidden) {
  if (element) element.hidden = Boolean(hidden);
}

/* =========================
   3. PAGE NAVIGATION
========================= */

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

function navigateTo(pageName) {
  const page = $(`page-${pageName}`);
  if (!page) return;

  document.querySelectorAll(".page").forEach((item) => item.classList.remove("active"));
  page.classList.add("active");

  document.querySelectorAll(".nav-item[data-page]").forEach((item) => {
    item.classList.toggle("active", item.dataset.page === pageName);
  });

  const title = $("page-name");
  if (title) title.textContent = pageTitles[pageName] || pageName;

  $("sidebar")?.classList.remove("open");
  if (pageName === "social") {
    loadFriendRequests();
    loadFriends();
    loadSocialFeed();
  }
  if (pageName === "shorts") loadShorts();
  if (pageName === "home") loadHomeFeed();
}

function initializeNavigation() {
  document.querySelectorAll("[data-page]").forEach((button) => {
    button.addEventListener("click", () => navigateTo(button.dataset.page));
  });

  $("mobile-menu")?.addEventListener("click", () => {
    $("sidebar")?.classList.toggle("open");
  });
}

/* =========================
   4. CHAT UI
========================= */

function appendChatMessage(role, content, imageUrl = null) {
  const chat = $("chat");
  if (!chat) return;

  const message = document.createElement("div");
  message.className = `chat-message ${role === "user" ? "user-message" : "assistant-message"}`;

  const body = document.createElement("div");
  body.className = "message-content";
  body.textContent = safeText(content);

  if (imageUrl) {
    const image = document.createElement("img");
    image.src = imageUrl;
    image.alt = "Uploaded image";
    image.style.maxWidth = "220px";
    image.style.maxHeight = "220px";
    image.style.display = "block";
    image.style.borderRadius = "10px";
    image.style.marginBottom = "8px";
    message.appendChild(image);
  }

  message.appendChild(body);
  chat.appendChild(message);
  chat.scrollTop = chat.scrollHeight;
  setHidden($("intro"), true);
  return message;
}

function clearChat() {
  const chat = $("chat");
  if (chat) chat.innerHTML = "";
  chatHistory = [];
  currentChatId = makeId();
  setHidden($("intro"), false);
}

function renderChatHistoryList() {
  const list = $("history-list");
  const empty = $("history-empty");
  if (!list) return;

  list.innerHTML = "";
  if (!chatHistory.length) {
    setHidden(empty, false);
    return;
  }
  setHidden(empty, true);

  chatHistory.slice().reverse().forEach((item, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "history-item";
    button.textContent = item.title || `Conversation ${chatHistory.length - index}`;
    button.addEventListener("click", () => restoreConversation(item));
    list.appendChild(button);
  });
}

function restoreConversation(item) {
  currentChatId = item.id || makeId();
  const chat = $("chat");
  if (chat) chat.innerHTML = "";
  (item.messages || []).forEach((message) => appendChatMessage(message.role, message.content));
  setHidden($("intro"), Boolean(item.messages?.length));
}

function saveLocalConversation() {
  try {
    const chat = $("chat");
    if (!chat || !chat.children.length) return;
    const messages = Array.from(chat.querySelectorAll(".chat-message")).map((node) => ({
      role: node.classList.contains("user-message") ? "user" : "assistant",
      content: node.querySelector(".message-content")?.textContent || ""
    }));
    const item = {
      id: currentChatId || makeId(),
      title: messages.find((m) => m.role === "user")?.content?.slice(0, 55) || "New conversation",
      messages,
      updated_at: new Date().toISOString()
    };
    const existing = chatHistory.findIndex((entry) => entry.id === item.id);
    if (existing >= 0) chatHistory[existing] = item;
    else chatHistory.push(item);
    chatHistory = chatHistory.slice(-30);
    localStorage.setItem("anisa_chat_history", JSON.stringify(chatHistory));
    renderChatHistoryList();
  } catch (error) {
    console.warn("Could not save local chat history:", error);
  }
}

function loadLocalConversationHistory() {
  try {
    const saved = JSON.parse(localStorage.getItem("anisa_chat_history") || "[]");
    chatHistory = Array.isArray(saved) ? saved : [];
  } catch {
    chatHistory = [];
  }
  renderChatHistoryList();
}

async function saveChatToSupabase(userMessage, assistantMessage) {
  if (!supabaseClient || !currentUser) return;
  try {
    const { error } = await supabaseClient.from(ANISA_CONFIG.chatHistoryTable).insert({
      user_id: currentUser.id,
      conversation_id: currentChatId,
      user_message: userMessage,
      assistant_message: assistantMessage
    });
    if (error) {
      // Local history remains available if this optional table/schema is not configured.
      console.warn("Chat history database save skipped:", error.message);
    }
  } catch (error) {
    console.warn("Chat history save skipped:", error);
  }
}

/* =========================
   5. SEND CHAT MESSAGE
========================= */

async function sendChatMessage(event) {
  event?.preventDefault();

  const input = $("message");
  const sendButton = $("send");
  const prompt = input?.value.trim() || "";
  const imageFile = selectedImageFile;

  if (!prompt && !imageFile) return;

  if (imageFile && imageFile.size > ANISA_CONFIG.maxImageBytes) {
    showStatus("Image must be 5 MB or smaller.", "error");
    return;
  }

  const preview = selectedImageDataUrl;
  appendChatMessage("user", prompt || "Please describe this image.", preview);
  if (input) input.value = "";
  removeSelectedImage();
  if (!currentChatId) currentChatId = makeId();

  const thinking = appendChatMessage("assistant", "ANISA AI is thinking...");
  setButtonBusy(sendButton, true, "Thinking...");

  try {
    const formData = new FormData();
    formData.append("message", prompt);
    formData.append("language", currentLanguage);
    formData.append("conversation_id", currentChatId);
    if (imageFile) formData.append("image", imageFile);

    const response = await fetch(ANISA_CONFIG.chatEndpoint, {
      method: "POST",
      body: formData,
      headers: currentUser ? { "Authorization": `Bearer ${(await supabaseClient.auth.getSession()).data.session?.access_token || ""}` } : {}
    });

    let result;
    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("application/json")) result = await response.json();
    else result = { reply: await response.text() };

    if (!response.ok) {
      throw new Error(result.error || result.message || `Chat server error (${response.status}).`);
    }

    const answer = result.reply || result.response || result.message || result.answer || "I could not generate a response.";
    if (thinking) thinking.querySelector(".message-content").textContent = answer;
    saveLocalConversation();
    await saveChatToSupabase(prompt, answer);
  } catch (error) {
    console.error("Chat error:", error);
    if (thinking) thinking.querySelector(".message-content").textContent =
      `Chat connection error: ${error.message}. Check that your backend route ${ANISA_CONFIG.chatEndpoint} is running.`;
    saveLocalConversation();
    showStatus("Could not connect to ANISA AI server.", "error");
  } finally {
    setButtonBusy(sendButton, false);
  }
}

/* =========================
   6. IMAGE UPLOAD PREVIEW
========================= */

function showImagePreview(file) {
  if (!file || !file.type.startsWith("image/")) {
    showStatus("Please select an image file.", "error");
    return;
  }
  if (file.size > ANISA_CONFIG.maxImageBytes) {
    showStatus("Image must be 5 MB or smaller.", "error");
    return;
  }

  selectedImageFile = file;
  const reader = new FileReader();
  reader.onload = () => {
    selectedImageDataUrl = String(reader.result);
    const image = $("selected-image");
    if (image) image.src = selectedImageDataUrl;
    setHidden($("image-preview"), false);
  };
  reader.readAsDataURL(file);
}

function removeSelectedImage() {
  selectedImageFile = null;
  selectedImageDataUrl = null;
  if ($("image-input")) $("image-input").value = "";
  if ($("selected-image")) $("selected-image").src = "";
  setHidden($("image-preview"), true);
}

/* =========================
   7. VOICE INPUT / SPEECH
========================= */

function startVoiceInput() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    showStatus("Voice input is not supported by this browser.", "error");
    return;
  }

  const recognition = new SpeechRecognition();
  recognition.lang = currentLanguage === "om" ? "en-US" :
    currentLanguage === "am" ? "am-ET" :
    currentLanguage === "sw" ? "sw-KE" : "en-US";
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  const status = $("voice-status");
  if (status) status.textContent = "Listening...";

  recognition.onresult = (event) => {
    const transcript = event.results?.[0]?.[0]?.transcript || "";
    const input = $("message");
    if (input) input.value = `${input.value} ${transcript}`.trim();
    if (status) status.textContent = "";
  };
  recognition.onerror = () => {
    if (status) status.textContent = "";
    showStatus("Voice recognition could not hear you.", "error");
  };
  recognition.onend = () => {
    if (status) status.textContent = "";
  };
  recognition.start();
}

function speakText(text) {
  if (!("speechSynthesis" in window)) {
    showStatus("Text-to-speech is not supported.", "error");
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(safeText(text));
  utterance.lang = currentLanguage === "om" ? "en-US" : currentLanguage;
  window.speechSynthesis.speak(utterance);
}

/* =========================
   8. AUTH MODAL
========================= */

function openAuthModal(mode = "login") {
  authMode = mode;
  updateAuthModal();
  setHidden($("auth-modal"), false);
}

function closeAuthModal() {
  setHidden($("auth-modal"), true);
}

function updateAuthModal() {
  const registering = authMode === "register";
  if ($("auth-title")) $("auth-title").textContent = registering ? "Create Account" : "Welcome Back";
  if ($("auth-description")) $("auth-description").textContent = registering ? "Join ANISA AI today." : "Sign in to your account.";
  if ($("auth-submit")) $("auth-submit").textContent = registering ? "Register" : "Login";
  if ($("auth-switch")) $("auth-switch").textContent = registering ? "Already have an account? Login" : "Create an account";
  setHidden($("auth-name-wrap"), !registering);
  if ($("auth-name")) $("auth-name").required = registering;
  if ($("auth-message")) $("auth-message").textContent = "";
}

async function handleAuthSubmit(event) {
  event.preventDefault();
  if (!supabaseClient) {
    showStatus("Supabase is not configured. Check /api/config.", "error");
    return;
  }

  const email = $("auth-email")?.value.trim();
  const password = $("auth-password")?.value || "";
  const fullName = $("auth-name")?.value.trim();
  const button = $("auth-submit");
  setButtonBusy(button, true, "Please wait...");

  try {
    if (authMode === "register") {
      const { data, error } = await supabaseClient.auth.signUp({
        email, password, options: { data: { full_name: fullName } }
      });
      if (error) throw error;

      if (data.user && data.session) {
        currentUser = data.user;
        await ensureProfile(fullName);
        closeAuthModal();
        showStatus("Account created successfully.", "success");
      } else {
        if ($("auth-message")) $("auth-message").textContent =
          "Account created. Check your email to confirm, then log in.";
      }
    } else {
      const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
      if (error) throw error;
      currentUser = data.user;
      await ensureProfile();
      closeAuthModal();
      showStatus("Welcome back!", "success");
    }
  } catch (error) {
    console.error("Authentication error:", error);
    if ($("auth-message")) $("auth-message").textContent = error.message || "Authentication failed.";
    else showStatus(error.message || "Authentication failed.", "error");
  } finally {
    setButtonBusy(button, false);
  }
}

/* =========================
   9. PROFILE / ACCOUNT
========================= */

async function ensureProfile(fullName = "") {
  if (!supabaseClient || !currentUser) return null;

  const { data: existing, error: readError } = await supabaseClient
    .from(ANISA_CONFIG.profilesTable)
    .select("*")
    .eq("id", currentUser.id)
    .maybeSingle();

  if (readError) console.warn("Profile lookup:", readError.message);

  const name = fullName || currentUser.user_metadata?.full_name || currentUser.email?.split("@")[0] || "ANISA User";

  if (!existing) {
    const { data, error } = await supabaseClient.from(ANISA_CONFIG.profilesTable)
      .upsert({
        id: currentUser.id,
        full_name: name,
        email: currentUser.email,
        updated_at: new Date().toISOString()
      }, { onConflict: "id" })
      .select()
      .single();
    if (error) {
      console.warn("Profile create:", error.message);
      currentProfile = { id: currentUser.id, full_name: name, email: currentUser.email };
    } else currentProfile = data;
  } else {
    currentProfile = existing;
    if (fullName && existing.full_name !== fullName) {
      const { data } = await supabaseClient.from(ANISA_CONFIG.profilesTable)
        .update({ full_name: fullName, updated_at: new Date().toISOString() })
        .eq("id", currentUser.id).select().maybeSingle();
      if (data) currentProfile = data;
    }
  }

  renderAccount();
  return currentProfile;
}

function renderAccount() {
  const profile = currentProfile || {};
  const name = profile.full_name || currentUser?.user_metadata?.full_name || "ANISA User";
  if ($("profile-name")) $("profile-name").textContent = name;
  if ($("profile-email")) $("profile-email").textContent = currentUser?.email || profile.email || "";
  if ($("profile-avatar")) {
    $("profile-avatar").src = profile.avatar_url || "";
    $("profile-avatar").alt = `${name} profile picture`;
  }
}

function openProfileModal() {
  if (!requireLogin()) return;
  renderAccount();
  setHidden($("profile-details"), false);
}

function closeProfileModal() {
  setHidden($("profile-details"), true);
}

async function logout() {
  if (supabaseClient) {
    const { error } = await supabaseClient.auth.signOut();
    if (error) {
      showStatus(error.message, "error");
      return;
    }
  }
  currentUser = null;
  currentProfile = null;
  closeProfileModal();
  renderAccount();
  showStatus("You have signed out.", "success");
  loadFriendRequests();
  loadFriends();
}

/* =========================
   10. AVATAR UPLOAD
========================= */

async function uploadProfilePicture(file) {
  if (!requireLogin()) return;
  if (!file || !file.type.startsWith("image/")) {
    showStatus("Please select an image.", "error");
    return;
  }
  if (file.size > ANISA_CONFIG.maxImageBytes) {
    showStatus("Image must be 5 MB or smaller.", "error");
    return;
  }

  try {
    const extension = file.name.split(".").pop()?.toLowerCase() || "jpg";
    const path = `${currentUser.id}/${makeId()}.${extension}`;
    const { error: uploadError } = await supabaseClient.storage
      .from(ANISA_CONFIG.avatarsBucket).upload(path, file, { upsert: true, contentType: file.type });
    if (uploadError) throw uploadError;

    const avatarUrl = getPublicUrl(ANISA_CONFIG.avatarsBucket, path);
    const { data, error } = await supabaseClient.from(ANISA_CONFIG.profilesTable)
      .update({ avatar_url: avatarUrl, updated_at: new Date().toISOString() })
      .eq("id", currentUser.id).select().single();
    if (error) throw error;
    currentProfile = data;
    renderAccount();
    showStatus("Profile picture updated.", "success");
  } catch (error) {
    console.error(error);
    showStatus(error.message || "Could not upload profile picture.", "error");
  }
}

async function removeProfilePicture() {
  if (!requireLogin()) return;
  const { data, error } = await supabaseClient.from(ANISA_CONFIG.profilesTable)
    .update({ avatar_url: null, updated_at: new Date().toISOString() })
    .eq("id", currentUser.id).select().single();
  if (error) {
    showStatus(error.message, "error");
    return;
  }
  currentProfile = data;
  renderAccount();
  showStatus("Profile picture removed.", "success");
}

/* =========================
   11. FRIENDS
========================= */

async function searchFriends() {
  const results = $("friend-search-results");
  const term = $("friend-search")?.value.trim();
  if (!results) return;
  if (!term) {
    results.textContent = "Search for people to connect with.";
    return;
  }
  if (!supabaseClient) return;

  if (!currentUser) {
    results.textContent = "Please sign in to search for friends.";
    return;
  }

  results.textContent = "Searching...";
  const { data, error } = await supabaseClient.from(ANISA_CONFIG.profilesTable)
    .select("id,full_name,email,avatar_url,username")
    .or(`full_name.ilike.%${term}%,email.ilike.%${term}%,username.ilike.%${term}%`)
    .neq("id", currentUser.id)
    .limit(20);

  if (error) {
    console.error(error);
    results.textContent = error.message;
    return;
  }

  results.innerHTML = "";
  if (!data?.length) {
    results.textContent = "No users found.";
    return;
  }

  data.forEach((user) => {
    const row = document.createElement("div");
    row.className = "social-user";
    const name = document.createElement("span");
    name.textContent = `${user.full_name || user.username || "ANISA User"} (${user.email || ""})`;
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Add Friend";
    button.addEventListener("click", () => sendFriendRequest(user.id, button));
    row.append(name, button);
    results.appendChild(row);
  });
}

async function sendFriendRequest(receiverId, button = null) {
  if (!requireLogin()) return;
  if (receiverId === currentUser.id) return;

  setButtonBusy(button, true, "Sending...");
  try {
    const { data: existing, error: checkError } = await supabaseClient
      .from(ANISA_CONFIG.friendRequestsTable)
      .select("id,status")
      .or(`and(sender_id.eq.${currentUser.id},receiver_id.eq.${receiverId}),and(sender_id.eq.${receiverId},receiver_id.eq.${currentUser.id})`)
      .limit(1);

    if (checkError) throw checkError;
    if (existing?.length) {
      showStatus("A friend request or friendship already exists.", "info");
      return;
    }

    const { error } = await supabaseClient.from(ANISA_CONFIG.friendRequestsTable).insert({
      sender_id: currentUser.id,
      receiver_id: receiverId,
      status: "pending"
    });
    if (error) throw error;
    showStatus("Friend request sent.", "success");
  } catch (error) {
    console.error("Friend request error:", error);
    showStatus(error.message || "Could not send friend request.", "error");
  } finally {
    setButtonBusy(button, false);
  }
}

async function loadFriendRequests() {
  const container = $("friend-requests");
  if (!container) return;
  if (!supabaseClient || !currentUser) {
    container.textContent = "Sign in to view friend requests.";
    return;
  }

  const { data, error } = await supabaseClient.from(ANISA_CONFIG.friendRequestsTable)
    .select("id,sender_id,receiver_id,status,created_at,profiles:sender_id(full_name,email)")
    .eq("receiver_id", currentUser.id)
    .eq("status", "pending")
    .order("created_at", { ascending: false });

  if (error) {
    console.warn("Friend requests:", error.message);
    container.textContent = `Could not load requests: ${error.message}`;
    return;
  }

  container.innerHTML = "";
  if (!data?.length) {
    container.textContent = "No pending requests.";
    return;
  }

  data.forEach((request) => {
    const row = document.createElement("div");
    row.className = "social-user";
    const label = document.createElement("span");
    label.textContent = request.profiles?.full_name || request.profiles?.email || "ANISA User";
    const actions = document.createElement("div");
    const accept = document.createElement("button");
    accept.textContent = "Accept";
    accept.addEventListener("click", () => respondFriendRequest(request.id, "accepted"));
    const reject = document.createElement("button");
    reject.textContent = "Reject";
    reject.addEventListener("click", () => respondFriendRequest(request.id, "rejected"));
    actions.append(accept, reject);
    row.append(label, actions);
    container.appendChild(row);
  });
}

async function respondFriendRequest(requestId, status) {
  if (!requireLogin()) return;
  const { error } = await supabaseClient.from(ANISA_CONFIG.friendRequestsTable)
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", requestId)
    .eq("receiver_id", currentUser.id);
  if (error) {
    showStatus(error.message, "error");
    return;
  }
  showStatus(status === "accepted" ? "Friend request accepted." : "Friend request rejected.", "success");
  loadFriendRequests();
  loadFriends();
}

async function loadFriends() {
  const container = $("friends-list");
  if (!container) return;
  if (!supabaseClient || !currentUser) {
    container.textContent = "Sign in to view your friends.";
    return;
  }

  const { data, error } = await supabaseClient.from(ANISA_CONFIG.friendRequestsTable)
    .select("id,sender_id,receiver_id,status")
    .eq("status", "accepted")
    .or(`sender_id.eq.${currentUser.id},receiver_id.eq.${currentUser.id}`);

  if (error) {
    console.warn("Friends:", error.message);
    container.textContent = `Could not load friends: ${error.message}`;
    return;
  }

  container.innerHTML = "";
  if (!data?.length) {
    container.textContent = "You have no friends yet.";
    return;
  }

  const otherIds = data.map((item) => item.sender_id === currentUser.id ? item.receiver_id : item.sender_id);
  const { data: profiles, error: profileError } = await supabaseClient.from(ANISA_CONFIG.profilesTable)
    .select("id,full_name,email")
    .in("id", otherIds);
  if (profileError) {
    container.textContent = profileError.message;
    return;
  }

  data.forEach((friendship) => {
    const otherId = friendship.sender_id === currentUser.id ? friendship.receiver_id : friendship.sender_id;
    const profile = profiles?.find((item) => item.id === otherId);
    const row = document.createElement("div");
    row.className = "social-user";
    const name = document.createElement("span");
    name.textContent = profile?.full_name || profile?.email || "ANISA User";
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Remove";
    remove.addEventListener("click", () => removeFriend(friendship.id));
    row.append(name, remove);
    container.appendChild(row);
  });
}

async function removeFriend(friendshipId) {
  if (!requireLogin()) return;
  if (!confirm("Remove this friend?")) return;
  const { error } = await supabaseClient.from(ANISA_CONFIG.friendRequestsTable)
    .delete().eq("id", friendshipId)
    .or(`sender_id.eq.${currentUser.id},receiver_id.eq.${currentUser.id}`);
  if (error) {
    showStatus(error.message, "error");
    return;
  }
  showStatus("Friend removed.", "success");
  loadFriends();
}

/* =========================
   12. SOCIAL UI CONTAINERS
========================= */

function ensureSocialContainers() {
  const home = $("page-home");
  if (home && !$("home-feed")) {
    const section = document.createElement("section");
    section.id = "home-feed";
    section.className = "anisa-feed-section";
    section.innerHTML = `
      <div class="section-heading"><div><h2>ANISA Home Feed</h2><p>Posts from the ANISA community.</p></div></div>
      <div id="home-composer" class="upload-card"></div>
      <div id="home-posts"></div>`;
    const bottom = home.querySelector(".home-bottom");
    home.insertBefore(section, bottom || null);
  }

  const social = $("page-social");
  if (social && !$("social-feed")) {
    const section = document.createElement("section");
    section.id = "social-feed";
    section.className = "anisa-feed-section";
    section.innerHTML = `
      <div class="upload-card">
        <h2>📝 Create a Post</h2>
        <textarea id="social-post-caption" rows="3" placeholder="What would you like to share?"></textarea>
        <input id="social-post-file" type="file" accept="image/*,video/*">
        <button id="social-post-submit" type="button">Publish Post</button>
      </div>
      <div id="social-posts"></div>`;
    social.appendChild(section);
  }

  renderPostComposer();
}

function renderPostComposer() {
  const composer = $("home-composer");
  if (!composer) return;
  composer.innerHTML = `
    <h3>Share an update</h3>
    <textarea id="home-post-caption" rows="3" placeholder="What is on your mind?"></textarea>
    <input id="home-post-file" type="file" accept="image/*,video/*">
    <button id="home-post-submit" type="button">Publish</button>`;
  $("home-post-submit")?.addEventListener("click", () => createPost("home"));
  $("social-post-submit")?.addEventListener("click", () => createPost("social"));
}

/* =========================
   13. SOCIAL POSTS
========================= */

async function createPost(source = "social") {
  if (!requireLogin()) return;

  const caption = $(source === "home" ? "home-post-caption" : "social-post-caption")?.value.trim() || "";
  const file = $(source === "home" ? "home-post-file" : "social-post-file")?.files?.[0] || null;

  if (!caption && !file) {
    showStatus("Write something or choose a photo/video.", "error");
    return;
  }
  if (file && file.size > ANISA_CONFIG.maxPostMediaBytes) {
    showStatus("Post media must be 50 MB or smaller.", "error");
    return;
  }

  try {
    let mediaUrl = null;
    let mediaType = null;

    if (file) {
      const extension = file.name.split(".").pop()?.toLowerCase() || "bin";
      const path = `${currentUser.id}/${makeId()}.${extension}`;
      const { error: uploadError } = await supabaseClient.storage.from(ANISA_CONFIG.postsBucket)
        .upload(path, file, { upsert: false, contentType: file.type });
      if (uploadError) throw uploadError;
      mediaUrl = getPublicUrl(ANISA_CONFIG.postsBucket, path);
      mediaType = file.type.startsWith("video/") ? "video" : "image";
    }

    const { error } = await supabaseClient.from(ANISA_CONFIG.postsTable).insert({
      user_id: currentUser.id,
      caption,
      media_url: mediaUrl,
      media_type: mediaType
    });
    if (error) throw error;

    const captionInput = $(source === "home" ? "home-post-caption" : "social-post-caption");
    const fileInput = $(source === "home" ? "home-post-file" : "social-post-file");
    if (captionInput) captionInput.value = "";
    if (fileInput) fileInput.value = "";
    showStatus("Post published.", "success");
    await loadSocialFeed();
  } catch (error) {
    console.error("Create post:", error);
    showStatus(error.message || "Could not publish post.", "error");
  }
}

function renderPostCard(post, profile, target) {
  const card = document.createElement("article");
  card.className = "upload-card anisa-post";
  card.dataset.postId = post.id;

  const header = document.createElement("div");
  header.className = "social-user";
  const author = document.createElement("strong");
  author.textContent = profile?.full_name || profile?.username || "ANISA User";
  author.style.cursor = "pointer";
  author.addEventListener("click", () => openPublicProfile(post.user_id));
  const date = document.createElement("small");
  date.textContent = formatDate(post.created_at);
  header.append(author, date);

  const caption = document.createElement("p");
  caption.textContent = post.caption || "";

  card.append(header);
  if (caption.textContent) card.append(caption);

  if (post.media_url) {
    if (post.media_type === "video") {
      const video = document.createElement("video");
      video.src = post.media_url;
      video.controls = true;
      video.playsInline = true;
      video.style.width = "100%";
      video.style.maxHeight = "520px";
      card.appendChild(video);
    } else {
      const image = document.createElement("img");
      image.src = post.media_url;
      image.alt = "Post image";
      image.loading = "lazy";
      image.style.width = "100%";
      image.style.maxHeight = "520px";
      image.style.objectFit = "contain";
      card.appendChild(image);
    }
  }

  const actions = document.createElement("div");
  actions.className = "post-actions";
  Object.assign(actions.style, {
    display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center", marginTop: "12px"
  });

  // Facebook-style reactions. Each signed-in user can select one reaction per post.
  const reactions = [
    { key: "like", label: "👍 Like" },
    { key: "love", label: "❤️ Love" },
    { key: "haha", label: "😂 Haha" },
    { key: "wow", label: "😮 Wow" },
    { key: "sad", label: "😢 Sad" },
    { key: "angry", label: "😡 Angry" },
    { key: "care", label: "🤗 Care" }
  ];
  reactions.forEach((reaction) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = reaction.label;
    button.dataset.reaction = reaction.key;
    button.addEventListener("click", () => togglePostLike(post.id, reaction.key));
    actions.appendChild(button);
  });

  const commentButton = document.createElement("button");
  commentButton.type = "button";
  commentButton.textContent = "💬 Comment";
  commentButton.addEventListener("click", () => {
    const box = card.querySelector(".post-comment-input");
    box?.focus();
  });
  const share = document.createElement("button");
  share.type = "button";
  share.textContent = "↗ Share";
  share.addEventListener("click", () => sharePost(post.id));
  actions.append(commentButton, share);
  card.appendChild(actions);

  const commentArea = document.createElement("div");
  commentArea.className = "post-comments";
  const commentInput = document.createElement("input");
  commentInput.className = "post-comment-input";
  commentInput.placeholder = "Write a comment...";
  const commentSend = document.createElement("button");
  commentSend.type = "button";
  commentSend.textContent = "Send";
  commentSend.addEventListener("click", async () => {
    await addPostComment(post.id, commentInput.value);
    commentInput.value = "";
    loadPostComments(post.id, commentArea);
  });
  commentArea.append(commentInput, commentSend);
  card.appendChild(commentArea);

  const commentsList = document.createElement("div");
  commentsList.className = "post-comments-list";
  commentArea.appendChild(commentsList);
  loadPostComments(post.id, commentsList);

  if (currentUser?.id === post.user_id) {
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Delete post";
    remove.addEventListener("click", () => deletePost(post.id));
    card.appendChild(remove);
  }

  target.appendChild(card);
}

async function loadSocialFeed() {
  if (!supabaseClient) return;
  const containers = [$("social-posts"), $("home-posts")].filter(Boolean);
  if (!containers.length) return;
  containers.forEach((node) => { node.innerHTML = "<p>Loading posts...</p>"; });

  const { data: posts, error } = await supabaseClient.from(ANISA_CONFIG.postsTable)
    .select("id,user_id,caption,media_url,media_type,created_at")
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    containers.forEach((node) => { node.textContent = `Could not load posts: ${error.message}`; });
    console.warn("Load posts:", error.message);
    return;
  }

  const ids = [...new Set((posts || []).map((post) => post.user_id))];
  let profiles = [];
  if (ids.length) {
    const result = await supabaseClient.from(ANISA_CONFIG.profilesTable)
      .select("id,full_name,username,avatar_url").in("id", ids);
    if (!result.error) profiles = result.data || [];
  }

  containers.forEach((node) => {
    node.innerHTML = "";
    if (!posts?.length) {
      node.textContent = "No posts yet. Be the first to share something!";
      return;
    }
    posts.forEach((post) => {
      const profile = profiles.find((item) => item.id === post.user_id);
      renderPostCard(post, profile, node);
    });
  });
}

async function loadHomeFeed() {
  if (!supabaseClient) return;
  await loadSocialFeed();
}

async function togglePostLike(postId, reaction = "like") {
  if (!requireLogin()) return;
  const allowed = ["like", "love", "care", "haha", "wow", "sad", "angry"];
  if (!allowed.includes(reaction)) return;

  const { data: existing, error: readError } = await supabaseClient.from(ANISA_CONFIG.likesTable)
    .select("id,reaction").eq("post_id", postId).eq("user_id", currentUser.id).maybeSingle();
  if (readError) {
    showStatus(readError.message, "error");
    return;
  }

  let error;
  if (existing?.reaction === reaction) {
    ({ error } = await supabaseClient.from(ANISA_CONFIG.likesTable)
      .delete().eq("post_id", postId).eq("user_id", currentUser.id));
  } else {
    ({ error } = await supabaseClient.from(ANISA_CONFIG.likesTable)
      .upsert({ post_id: postId, user_id: currentUser.id, reaction }, { onConflict: "post_id,user_id" }));
  }
  if (error) showStatus(error.message, "error");
  else {
    showStatus("Reaction updated.", "success");
    await loadSocialFeed();
  }
}

async function addPostComment(postId, content) {
  if (!requireLogin()) return;
  const text = content.trim();
  if (!text) return;
  const { error } = await supabaseClient.from(ANISA_CONFIG.commentsTable).insert({
    post_id: postId,
    user_id: currentUser.id,
    content: text
  });
  if (error) showStatus(error.message, "error");
}

async function loadPostComments(postId, container) {
  if (!supabaseClient || !container) return;
  const { data, error } = await supabaseClient.from(ANISA_CONFIG.commentsTable)
    .select("id,user_id,content,created_at")
    .eq("post_id", postId)
    .order("created_at", { ascending: true })
    .limit(30);
  if (error) {
    console.warn("Comments:", error.message);
    return;
  }
  container.innerHTML = "";
  (data || []).forEach((comment) => {
    const p = document.createElement("p");
    p.textContent = comment.content;
    container.appendChild(p);
  });
}

async function sharePost(postId) {
  const url = `${location.origin}${location.pathname}#post-${encodeURIComponent(postId)}`;
  try {
    if (navigator.share) await navigator.share({ title: "ANISA Social", url });
    else if (navigator.clipboard) {
      await navigator.clipboard.writeText(url);
      showStatus("Post link copied.", "success");
    } else {
      prompt("Copy this post link:", url);
    }
  } catch (error) {
    if (error.name !== "AbortError") showStatus("Could not share this post.", "error");
  }
}

async function deletePost(postId) {
  if (!requireLogin() || !confirm("Delete this post?")) return;
  const { error } = await supabaseClient.from(ANISA_CONFIG.postsTable)
    .delete().eq("id", postId).eq("user_id", currentUser.id);
  if (error) showStatus(error.message, "error");
  else {
    showStatus("Post deleted.", "success");
    loadSocialFeed();
  }
}

/* =========================
   14. SOCIAL PROFILE / FOLLOWS
========================= */

async function openPublicProfile(userId) {
  if (!supabaseClient) return;
  const { data: profile, error } = await supabaseClient.from(ANISA_CONFIG.profilesTable)
    .select("id,full_name,email,username,bio,avatar_url,cover_url")
    .eq("id", userId).maybeSingle();
  if (error || !profile) {
    showStatus(error?.message || "Profile not found.", "error");
    return;
  }

  const { data: posts } = await supabaseClient.from(ANISA_CONFIG.postsTable)
    .select("id,user_id,caption,media_url,media_type,created_at")
    .eq("user_id", userId).order("created_at", { ascending: false }).limit(30);

  const panel = document.createElement("div");
  panel.className = "anisa-public-profile";
  Object.assign(panel.style, {
    position: "fixed", inset: "4%", zIndex: "10000", overflow: "auto",
    background: "#fff", color: "#24183d", borderRadius: "16px", padding: "22px",
    boxShadow: "0 12px 50px rgba(0,0,0,.3)"
  });

  const close = document.createElement("button");
  close.textContent = "✕ Close";
  close.addEventListener("click", () => panel.remove());
  const cover = document.createElement("div");
  Object.assign(cover.style, {
    height: "140px", borderRadius: "12px", background: "#e9e2f7",
    backgroundImage: profile.cover_url ? `url("${profile.cover_url}")` : "none",
    backgroundSize: "cover", backgroundPosition: "center"
  });
  const title = document.createElement("h2");
  title.textContent = profile.full_name || profile.username || "ANISA User";
  const bio = document.createElement("p");
  bio.textContent = profile.bio || "";
  panel.append(close, cover, title, bio);

  if (currentUser && currentUser.id !== userId) {
    const followButton = document.createElement("button");
    followButton.textContent = "Follow";
    followButton.addEventListener("click", async () => {
      await toggleFollow(userId);
      followButton.textContent = "Following";
    });
    panel.appendChild(followButton);
  }

  const postsTitle = document.createElement("h3");
  postsTitle.textContent = "Posts";
  panel.appendChild(postsTitle);
  (posts || []).forEach((post) => renderPostCard(post, profile, panel));
  document.body.appendChild(panel);
}

async function toggleFollow(followingId) {
  if (!requireLogin() || currentUser.id === followingId) return;
  const { data: existing, error: readError } = await supabaseClient.from(ANISA_CONFIG.followsTable)
    .select("id").eq("follower_id", currentUser.id).eq("following_id", followingId).maybeSingle();
  if (readError) {
    showStatus(readError.message, "error");
    return;
  }
  if (existing) {
    const { error } = await supabaseClient.from(ANISA_CONFIG.followsTable)
      .delete().eq("id", existing.id).eq("follower_id", currentUser.id);
    if (error) showStatus(error.message, "error");
    else showStatus("Unfollowed.", "success");
  } else {
    const { error } = await supabaseClient.from(ANISA_CONFIG.followsTable)
      .insert({ follower_id: currentUser.id, following_id: followingId });
    if (error) showStatus(error.message, "error");
    else showStatus("Now following.", "success");
  }
}

/* =========================
   15. ANISA SHORTS
========================= */

function ensureShortsUI() {
  const page = $("page-shorts");
  if (!page || $("shorts-feed")) return;

  const feed = document.createElement("div");
  feed.id = "shorts-feed";
  feed.className = "anisa-shorts-feed";
  const form = document.createElement("div");
  form.className = "upload-card";
  form.innerHTML = `
    <h3>Upload a Short</h3>
    <input id="short-caption" type="text" placeholder="Write a caption...">
    <button id="short-upload-button" type="button">Upload Short</button>`;
  const preview = $("short-preview");
  if (preview) preview.insertAdjacentElement("afterend", form);
  else page.appendChild(form);
  page.appendChild(feed);

  $("short-upload-button")?.addEventListener("click", async () => {
    const file = ($("short-file") || $("short-video"))?.files?.[0];
    await uploadShort(file, $("short-caption")?.value || "");
  });
}

function getVideoDuration(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      const duration = video.duration;
      URL.revokeObjectURL(url);
      resolve(duration);
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read this video. Please choose another file."));
    };
    video.src = url;
  });
}

function previewShort(file) {
  const container = $("short-preview");
  if (!container) return;
  container.innerHTML = "";
  if (shortPreviewUrl) URL.revokeObjectURL(shortPreviewUrl);
  shortPreviewUrl = null;
  if (!file) return;
  if (!file.type.startsWith("video/")) {
    showStatus("Please select a video file.", "error");
    return;
  }
  shortPreviewUrl = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.src = shortPreviewUrl;
  video.controls = true;
  video.playsInline = true;
  video.preload = "metadata";
  Object.assign(video.style, {
    width: "100%", maxWidth: "500px", maxHeight: "650px",
    display: "block", borderRadius: "12px", background: "#000"
  });
  video.addEventListener("loadedmetadata", () => {
    if (video.duration > ANISA_CONFIG.maxShortDurationSeconds) {
      showStatus("Short video must be 15 seconds or less.", "error");
    }
  }, { once: true });
  container.appendChild(video);
}

async function uploadShort(file, caption = "") {
  if (!requireLogin()) return;
  if (!file || !file.type.startsWith("video/")) {
    showStatus("Please select a video.", "error");
    return;
  }
  if (file.size > ANISA_CONFIG.maxShortBytes) {
    showStatus("Video must be 100 MB or smaller.", "error");
    return;
  }
  try {
    const duration = await getVideoDuration(file);
    if (!Number.isFinite(duration) || duration <= 0) {
      showStatus("This video has an invalid duration.", "error");
      return;
    }
    if (duration > ANISA_CONFIG.maxShortDurationSeconds) {
      showStatus("Short video must be 15 seconds or less.", "error");
      return;
    }
  } catch (durationError) {
    showStatus(durationError.message, "error");
    return;
  }

  const button = $("short-upload-button");
  setButtonBusy(button, true, "Uploading...");
  try {
    const extension = file.name.split(".").pop()?.toLowerCase() || "mp4";
    const path = `${currentUser.id}/${makeId()}.${extension}`;
    const { error: uploadError } = await supabaseClient.storage.from(ANISA_CONFIG.shortsBucket)
      .upload(path, file, { cacheControl: "3600", upsert: false, contentType: file.type });
    if (uploadError) throw uploadError;

    const videoUrl = getPublicUrl(ANISA_CONFIG.shortsBucket, path);
    const { error: insertError } = await supabaseClient.from(ANISA_CONFIG.shortsTable)
      .insert({ user_id: currentUser.id, caption, video_url: videoUrl });
    if (insertError) throw insertError;

    const shortInput = $("short-file") || $("short-video");
    if (shortInput) shortInput.value = "";
    if ($("short-caption")) $("short-caption").value = "";
    if ($("short-preview")) $("short-preview").innerHTML = "";
    if (shortPreviewUrl) URL.revokeObjectURL(shortPreviewUrl);
    shortPreviewUrl = null;
    showStatus("Your Short was uploaded successfully.", "success");
    await loadShorts();
  } catch (error) {
    console.error("Short upload:", error);
    showStatus(error.message || "Short upload failed.", "error");
  } finally {
    setButtonBusy(button, false);
  }
}

async function loadShorts() {
  const container = $("shorts-feed");
  if (!container || !supabaseClient) return;
  container.innerHTML = "<p>Loading Shorts...</p>";

  const { data, error } = await supabaseClient.from(ANISA_CONFIG.shortsTable)
    .select("id,user_id,caption,video_url,created_at")
    .order("created_at", { ascending: false }).limit(50);

  if (error) {
    container.textContent = `Could not load Shorts: ${error.message}`;
    console.warn(error);
    return;
  }

  container.innerHTML = "";
  if (!data?.length) {
    container.textContent = "No Shorts yet. Upload your first video!";
    return;
  }

  for (const short of data) {
    const card = document.createElement("article");
    card.className = "upload-card anisa-short-card";
    const video = document.createElement("video");
    video.src = short.video_url;
    video.controls = true;
    video.playsInline = true;
    video.preload = "metadata";
    Object.assign(video.style, { width: "100%", maxHeight: "650px", background: "#000", borderRadius: "12px" });
    const caption = document.createElement("p");
    caption.textContent = short.caption || "";
    card.append(video, caption);
    if (currentUser?.id === short.user_id) {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Delete Short";
      remove.addEventListener("click", () => deleteShort(short.id));
      card.appendChild(remove);
    }
    container.appendChild(card);
  }
}

async function deleteShort(shortId) {
  if (!requireLogin() || !confirm("Delete this Short?")) return;
  const { error } = await supabaseClient.from(ANISA_CONFIG.shortsTable)
    .delete().eq("id", shortId).eq("user_id", currentUser.id);
  if (error) showStatus(error.message, "error");
  else {
    showStatus("Short deleted.", "success");
    loadShorts();
  }
}

/* =========================
   16. LANGUAGE SELECTOR
========================= */

function initializeLanguage() {
  const selector = $("language");
  if (!selector) return;
  currentLanguage = selector.value || "om";
  selector.addEventListener("change", () => {
    currentLanguage = selector.value;
    document.documentElement.lang = currentLanguage;
  });
}

/* =========================
   17. SUPABASE INITIALIZATION
========================= */

async function initializeSupabase() {
  if (!window.supabase?.createClient) {
    console.error("Supabase JS library not loaded.");
    showStatus("Supabase library could not load.", "error");
    return;
  }

  try {
    const response = await fetch(ANISA_CONFIG.configEndpoint, { cache: "no-store" });
    if (!response.ok) throw new Error(`Config endpoint returned ${response.status}`);
    const config = await response.json();

    const url = config.supabase_url || config.supabaseUrl || config.url;
    const key = config.supabase_key || config.supabaseKey || config.anon_key || config.anonKey || config.key;

    if (!url || !key) throw new Error("Supabase URL or anon key is missing in /api/config.");

    supabaseClient = window.supabase.createClient(url, key);

    const { data, error } = await supabaseClient.auth.getSession();
    if (error) throw error;
    currentUser = data.session?.user || null;

    if (currentUser) await ensureProfile();

    supabaseClient.auth.onAuthStateChange((_event, session) => {
      // Defer Supabase calls to avoid doing async work inside the auth callback.
      setTimeout(async () => {
        currentUser = session?.user || null;
        if (currentUser) await ensureProfile();
        else {
          currentProfile = null;
          renderAccount();
        }
        loadFriendRequests();
        loadFriends();
        loadShorts();
        loadSocialFeed();
      }, 0);
    });

    console.info("ANISA AI connected to Supabase.");
  } catch (error) {
    console.error("Supabase initialization:", error);
    showStatus(`Supabase setup error: ${error.message}`, "error");
  }
}

/* =========================
   18. EVENT LISTENERS
========================= */

function initializeEventListeners() {
  $("chat-form")?.addEventListener("submit", sendChatMessage);
  $("new-chat")?.addEventListener("click", clearChat);
  $("image-button")?.addEventListener("click", () => $("image-input")?.click());
  $("image-input")?.addEventListener("change", (event) => {
    const file = event.target.files?.[0];
    if (file) showImagePreview(file);
  });
  $("remove-image")?.addEventListener("click", removeSelectedImage);
  $("voice-input")?.addEventListener("click", startVoiceInput);
  $("toggle-history")?.addEventListener("click", () => $("history-panel")?.classList.toggle("collapsed"));

  document.querySelectorAll(".suggestion").forEach((button) => {
    button.addEventListener("click", () => {
      if ($("message")) $("message").value = button.textContent.trim();
      navigateTo("ai");
      $("message")?.focus();
    });
  });

  $("auth-open")?.addEventListener("click", () => openAuthModal("login"));
  $("auth-close")?.addEventListener("click", closeAuthModal);
  $("auth-backdrop")?.addEventListener("click", closeAuthModal);
  $("auth-form")?.addEventListener("submit", handleAuthSubmit);
  $("auth-switch")?.addEventListener("click", () => {
    authMode = authMode === "login" ? "register" : "login";
    updateAuthModal();
  });

  $("profile-open")?.addEventListener("click", openProfileModal);
  $("profile-open-top")?.addEventListener("click", openProfileModal);
  $("profile-close")?.addEventListener("click", closeProfileModal);
  $("profile-details")?.addEventListener("click", (event) => {
    if (event.target === $("profile-details")) closeProfileModal();
  });
  $("auth-logout")?.addEventListener("click", logout);

  $("friend-search")?.addEventListener("input", debounce(searchFriends, 350));

  const shortInput = $("short-file") || $("short-video");
  if (shortInput) {
    shortInput.accept = "video/*";
    shortInput.addEventListener("change", (event) => {
      const file = event.target.files?.[0];
      previewShort(file);
    });
  }

  // Optional profile picture controls can be added to the profile modal without changing this file.
  $("profile-avatar")?.addEventListener("click", () => {
    if (!requireLogin()) return;
    let input = $("avatar-upload-input");
    if (!input) {
      input = document.createElement("input");
      input.id = "avatar-upload-input";
      input.type = "file";
      input.accept = "image/*";
      input.hidden = true;
      document.body.appendChild(input);
      input.addEventListener("change", (event) => {
        const file = event.target.files?.[0];
        if (file) uploadProfilePicture(file);
        input.value = "";
      });
    }
    input.click();
  });
}

function debounce(callback, delay) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => callback(...args), delay);
  };
}

/* =========================
   19. APP INITIALIZATION
========================= */

async function initializeApp() {
  initializeNavigation();
  initializeLanguage();
  initializeEventListeners();
  loadLocalConversationHistory();
  ensureSocialContainers();
  ensureShortsUI();

  await initializeSupabase();

  if (currentUser) {
    await ensureProfile();
  }
  loadFriendRequests();
  loadFriends();
  loadSocialFeed();
  loadShorts();

  // Keep the app usable if the optional database services are not configured.
  console.info("ANISA AI 4.1 initialized.");
}

document.addEventListener("DOMContentLoaded", initializeApp);

/* Expose selected functions for inline HTML integrations / debugging. */
window.ANISA = {
  navigateTo,
  openAuthModal,
  openProfileModal,
  uploadProfilePicture,
  removeProfilePicture,
  sendChatMessage,
  searchFriends,
  sendFriendRequest,
  loadFriendRequests,
  loadFriends,
  createPost,
  loadSocialFeed,
  togglePostLike,
  addPostComment,
  sharePost,
  uploadShort,
  loadShorts,
  toggleFollow
};
