/* =========================================================
   ANISA AI — Chat + Supabase Auth + Persistent Chat History
   ========================================================= */

const pages = [...document.querySelectorAll(".page")];
const navItems = [...document.querySelectorAll("[data-page]")];
const pageName = document.getElementById("page-name");
const sidebar = document.getElementById("sidebar");
const names = {home:"Home",ai:"ANISA AI",shorts:"ANISA Shorts",tv:"ANISA TV",social:"ANISA Social",learn:"ANISA Learn",market:"ANISA Market",wallet:"ANISA Wallet",games:"ANISA Games"};

function showPage(name) {
  if (!names[name]) name = "home";
  pages.forEach(page => page.classList.toggle("active", page.id === "page-" + name));
  document.querySelectorAll(".nav-item").forEach(button => button.classList.toggle("active", button.dataset.page === name));
  if (pageName) pageName.textContent = names[name];
  if (sidebar) sidebar.classList.remove("open");
  window.scrollTo({top:0, behavior:"smooth"});
}
navItems.forEach(button => button.addEventListener("click", () => showPage(button.dataset.page)));
document.querySelectorAll("[data-page]").forEach(button => {
  if (!navItems.includes(button)) button.addEventListener("click", () => showPage(button.dataset.page));
});
document.getElementById("mobile-menu")?.addEventListener("click", () => sidebar?.classList.toggle("open"));

/* ---------- ANISA AI CHAT + CHAT HISTORY ---------- */
const form = document.getElementById("chat-form");
const input = document.getElementById("message");
const chat = document.getElementById("chat");
const send = document.getElementById("send");
const intro = document.getElementById("intro");
const language = document.getElementById("language");
const history = [];

let supabaseClient = null;
let authReady = false;
let currentUser = null;
let currentConversationId = null;
let historyPanel = null;
let historyList = null;
let historyStatus = null;
let saveTimer = null;

function addMessage(role, content) {
  if (!chat) return;
  const div = document.createElement("div");
  div.className = "msg " + role;
  div.textContent = content;
  chat.appendChild(div);
  div.scrollIntoView({behavior:"smooth", block:"end"});
}

function renderMessages(messages) {
  if (!chat) return;
  chat.innerHTML = "";
  messages.forEach(item => {
    if (item && (item.role === "user" || item.role === "assistant")) {
      addMessage(item.role === "assistant" ? "ai" : "user", String(item.content || ""));
    }
  });
  if (intro) intro.style.display = messages.length ? "none" : "";
}

function setHistoryStatus(message, isError=false) {
  if (!historyStatus) return;
  historyStatus.textContent = message;
  historyStatus.style.color = isError ? "#9b1c1c" : "#625879";
}

function buildChatHistoryPanel() {
  const page = document.getElementById("page-ai");
  const chatPanel = page?.querySelector(".chat-panel");
  if (!chatPanel || document.getElementById("anisa-chat-history")) return;

  const style = document.createElement("style");
  style.id = "anisa-chat-history-styles";
  style.textContent = `
    #anisa-chat-history{margin:0 0 14px;padding:14px;border:1px solid #e5def7;border-radius:14px;background:#fff}
    #anisa-chat-history .history-top{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
    #anisa-chat-history h3{margin:0;color:#26105f;font-size:16px}
    #anisa-chat-history button{border:0;border-radius:9px;padding:9px 12px;cursor:pointer;font:inherit;font-weight:650}
    #anisa-new-chat{background:#5c35bd;color:#fff}
    #anisa-history-list{display:grid;gap:7px;margin-top:10px}
    #anisa-history-list button{background:#f5f2fb;color:#34215e;text-align:left;overflow-wrap:anywhere}
    #anisa-history-list button:hover{background:#ebe4fa}
    #anisa-history-status{font-size:12px;margin-top:8px}
  `;
  document.head.appendChild(style);

  historyPanel = document.createElement("section");
  historyPanel.id = "anisa-chat-history";
  historyPanel.innerHTML = `
    <div class="history-top">
      <h3>Chat History</h3>
      <button id="anisa-new-chat" type="button">+ New Chat</button>
    </div>
    <div id="anisa-history-status" aria-live="polite">Login godhi; haasa'aan kee ni kuufama.</div>
    <div id="anisa-history-list"></div>
  `;
  chatPanel.insertBefore(historyPanel, chatPanel.firstChild);
  historyList = historyPanel.querySelector("#anisa-history-list");
  historyStatus = historyPanel.querySelector("#anisa-history-status");

  historyPanel.querySelector("#anisa-new-chat").addEventListener("click", () => {
    history.splice(0, history.length);
    currentConversationId = null;
    if (chat) chat.innerHTML = "";
    if (intro) intro.style.display = "";
    setHistoryStatus(currentUser ? "Haasa'aa haaraa jalqabde. Ergaa kee ergi." : "Guest mode: haasa'aan kun yeroo kana qofa tura.");
    input?.focus();
  });
}

async function loadChatHistory() {
  if (!supabaseClient || !currentUser || !historyList) return;
  historyList.innerHTML = "";
  setHistoryStatus("Chat History fe'amaa jira...");
  const {data, error} = await supabaseClient
    .from("chat_history")
    .select("id,title,messages,updated_at")
    .eq("user_id", currentUser.id)
    .order("updated_at", {ascending:false})
    .limit(30);

  if (error) {
    setHistoryStatus("Chat History fe'uun hin milkoofne: " + error.message, true);
    return;
  }

  if (!data || data.length === 0) {
    setHistoryStatus("Ammaaf haasaan duraanii hin jiru. Haasaa haaraa jalqabi.");
    return;
  }

  setHistoryStatus("Haasa'aa kee " + data.length + " argame.");
  data.forEach(item => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = item.title || "Haasaa haaraa";
    button.title = "Haasaa kana banuuf cuqaasi";
    button.addEventListener("click", () => {
      currentConversationId = item.id;
      const messages = Array.isArray(item.messages) ? item.messages : [];
      history.splice(0, history.length, ...messages);
      renderMessages(history);
      setHistoryStatus("Haasaa duraanii banteetta.");
    });
    historyList.appendChild(button);
  });
}

async function saveChatHistory() {
  if (!supabaseClient || !currentUser || history.length === 0) {
    if (!currentUser) setHistoryStatus("Kuusuuf Login godhi. Guest mode keessatti haasa'aan hin kuufamu.");
    return;
  }

  const firstUserMessage = history.find(item => item.role === "user")?.content || "Haasaa haaraa";
  const title = String(firstUserMessage).replace(/\s+/g, " ").slice(0, 65);
  const messages = history.map(item => ({role:item.role, content:item.content}));
  const now = new Date().toISOString();

  let result;
  if (currentConversationId) {
    result = await supabaseClient
      .from("chat_history")
      .update({title, messages, updated_at:now})
      .eq("id", currentConversationId)
      .eq("user_id", currentUser.id);
  } else {
    result = await supabaseClient
      .from("chat_history")
      .insert({user_id:currentUser.id, title, messages, updated_at:now})
      .select("id")
      .single();
    if (!result.error && result.data) currentConversationId = result.data.id;
  }

  if (result.error) {
    setHistoryStatus("Haasaa kuusuun hin milkoofne: " + result.error.message, true);
    return;
  }
  setHistoryStatus("Haasaan kee Supabase keessatti kuufameera.");
  await loadChatHistory();
}

document.querySelectorAll(".suggestion").forEach(button => button.addEventListener("click", () => {
  if (input) { input.value = button.textContent; input.focus(); }
}));

form?.addEventListener("submit", async event => {
  event.preventDefault();
  const message = input?.value.trim();
  if (!message) return;
  if (intro) intro.style.display = "none";
  addMessage("user", message);
  history.push({role:"user", content:message});
  input.value = "";
  if (send) { send.disabled = true; send.textContent = "..."; }
  try {
    const response = await fetch("/api/chat", {
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({message, language:language?.value || "auto", history:history.slice(0,-1)})
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Tajaajilli yeroo ammaa hin hojjenne.");
    addMessage("ai", data.answer);
    history.push({role:"assistant", content:data.answer});
    await saveChatHistory();
  } catch(error) {
    addMessage("ai", "Dhiifama: " + error.message);
    history.pop();
  } finally {
    if (send) { send.disabled = false; send.textContent = "Ergi ↑"; }
    input?.focus();
  }
});

/* ---------- VIDEO LOCAL PREVIEW (upload will be next stage) ---------- */
const videoInput = document.getElementById("short-file");
const preview = document.getElementById("short-preview");
const objectUrls = [];
videoInput?.addEventListener("change", () => {
  if (!preview) return;
  preview.innerHTML = "";
  [...videoInput.files].slice(0,4).forEach(file => {
    if (!file.type.startsWith("video/")) return;
    const url = URL.createObjectURL(file);
    objectUrls.push(url);
    const video = document.createElement("video");
    video.controls = true;
    video.playsInline = true;
    video.src = url;
    video.setAttribute("aria-label", "Local video preview");
    preview.appendChild(video);
  });
});
window.addEventListener("beforeunload", () => objectUrls.forEach(URL.revokeObjectURL));

/* ---------- SUPABASE AUTH ---------- */
function loadSupabaseLibrary() {
  return new Promise((resolve, reject) => {
    if (window.supabase?.createClient) return resolve();
    const existing = document.querySelector('script[data-supabase-js="yes"]');
    if (existing) {
      existing.addEventListener("load", resolve, {once:true});
      existing.addEventListener("error", reject, {once:true});
      return;
    }
    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
    script.dataset.supabaseJs = "yes";
    script.onload = resolve;
    script.onerror = () => reject(new Error("Supabase JavaScript library hin buufamne. Internetii ilaali."));
    document.head.appendChild(script);
  });
}

function addAuthStyles() {
  if (document.getElementById("anisa-auth-styles")) return;
  const style = document.createElement("style");
  style.id = "anisa-auth-styles";
  style.textContent = `
    .anisa-auth-box{margin:22px 0;padding:22px;border:1px solid #e5def7;border-radius:18px;background:#fff;box-shadow:0 10px 30px #24105f0d}
    .anisa-auth-box h2{margin:0 0 8px;color:#26105f}.anisa-auth-box p{color:#706b7e}
    .anisa-auth-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-top:15px}
    .anisa-auth-box input{box-sizing:border-box;width:100%;padding:12px 14px;border:1px solid #dcd6e9;border-radius:10px;margin:5px 0 10px;font:inherit}
    .anisa-auth-box button{border:0;border-radius:10px;padding:11px 16px;margin:5px 7px 5px 0;cursor:pointer;font-weight:700}
    .anisa-auth-primary{background:#5c35bd;color:white}.anisa-auth-secondary{background:#eee9f8;color:#32166d}
    .anisa-auth-status{padding:10px 12px;border-radius:9px;background:#f4f0fb;margin-top:12px;overflow-wrap:anywhere}
    .anisa-auth-user{font-weight:700;color:#26105f}
  `;
  document.head.appendChild(style);
}

function buildAuthPanel() {
  const social = document.getElementById("page-social");
  if (!social || document.getElementById("anisa-auth-box")) return;
  const box = document.createElement("div");
  box.className = "anisa-auth-box";
  box.id = "anisa-auth-box";
  box.innerHTML = `
    <h2>ANISA Account</h2>
    <p>Account haaraa uumi yookaan seeni.</p>
    <div id="anisa-auth-current" class="anisa-auth-status">Supabase waliin wal qunnamaa jira...</div>
    <div class="anisa-auth-grid">
      <div>
        <h3>Account Uumi</h3>
        <input id="anisa-signup-name" type="text" maxlength="80" placeholder="Maqaa kee" autocomplete="name">
        <input id="anisa-signup-email" type="email" placeholder="Email" autocomplete="email">
        <input id="anisa-signup-password" type="password" minlength="6" placeholder="Password (yoo xiqqaate 6)" autocomplete="new-password">
        <button class="anisa-auth-primary" id="anisa-signup-btn" type="button">Register</button>
      </div>
      <div>
        <h3>Login</h3>
        <input id="anisa-login-email" type="email" placeholder="Email" autocomplete="email">
        <input id="anisa-login-password" type="password" placeholder="Password" autocomplete="current-password">
        <button class="anisa-auth-primary" id="anisa-login-btn" type="button">Login</button>
        <button class="anisa-auth-secondary" id="anisa-logout-btn" type="button" hidden>Logout</button>
      </div>
    </div>
    <div id="anisa-auth-message" class="anisa-auth-status" role="status">Email fi password kee of eeggadhu; asitti nama biraatti hin qoodin.</div>
  `;
  const heading = social.querySelector(".page-title");
  if (heading) heading.insertAdjacentElement("afterend", box);
  else social.prepend(box);
}

function authMessage(message, isError=false) {
  const target = document.getElementById("anisa-auth-message");
  if (target) {
    target.textContent = message;
    target.style.background = isError ? "#fff0f0" : "#f1f8f1";
    target.style.color = isError ? "#9b1c1c" : "#245b2b";
  }
}

function displayAuthUser(user) {
  const target = document.getElementById("anisa-auth-current");
  const logout = document.getElementById("anisa-logout-btn");
  if (target) {
    if (user) {
      const displayName = user.user_metadata?.full_name || user.email || "ANISA User";
      target.textContent = "Seenteetta: " + displayName;
    } else {
      target.textContent = "Amma Guest dha. Account uumi yookaan Login godhi.";
    }
  }
  if (logout) logout.hidden = !user;
}

async function handleAuthSession(user) {
  currentUser = user || null;
  currentConversationId = null;
  history.splice(0, history.length);
  if (chat) chat.innerHTML = "";
  if (intro) intro.style.display = "";
  displayAuthUser(currentUser);
  if (currentUser) {
    await loadChatHistory();
    setHistoryStatus("Login gooteetta. Haasaa duraanii keessaa filadhu yookaan New Chat jalqabi.");
  } else {
    if (historyList) historyList.innerHTML = "";
    setHistoryStatus("Guest mode: haasa'aan kee Supabase keessatti hin kuufamu.");
  }
}

async function initAnisaAuth() {
  addAuthStyles();
  buildAuthPanel();
  buildChatHistoryPanel();
  if (authReady) return;
  try {
    const configResponse = await fetch("/api/config", {cache:"no-store"});
    if (!configResponse.ok) throw new Error("Server config hin argamne.");
    const config = await configResponse.json();
    if (!config.supabase_url || !config.supabase_anon_key) {
      throw new Error("SUPABASE_URL fi SUPABASE_ANON_KEY .env keessa guutuu isaanii mirkaneessi.");
    }
    await loadSupabaseLibrary();
    supabaseClient = window.supabase.createClient(config.supabase_url, config.supabase_anon_key);
    authReady = true;

    const {data:{session}, error} = await supabaseClient.auth.getSession();
    if (error) throw error;
    await handleAuthSession(session?.user || null);

    supabaseClient.auth.onAuthStateChange((_event, newSession) => {
      // Defer Supabase data calls until after the auth callback completes.
      setTimeout(() => { handleAuthSession(newSession?.user || null); }, 0);
    });

    document.getElementById("anisa-signup-btn")?.addEventListener("click", async () => {
      const name = document.getElementById("anisa-signup-name").value.trim();
      const email = document.getElementById("anisa-signup-email").value.trim();
      const password = document.getElementById("anisa-signup-password").value;
      if (!name || !email || password.length < 6) {
        authMessage("Maqaa, email fi password yoo xiqqaate qubee 6 qabu guuti.", true);
        return;
      }
      const button = document.getElementById("anisa-signup-btn");
      button.disabled = true;
      try {
        const {data, error} = await supabaseClient.auth.signUp({
          email, password, options:{data:{full_name:name}}
        });
        if (error) throw error;
        if (data.session) {
          authMessage("Account uumameera! Baga nagaan dhuftan.");
        } else {
          authMessage("Account uumameera. Email kee ilaali; link mirkaneessaa yoo dhufe cuqaasi.");
        }
      } catch (error) {
        authMessage(error.message || "Register hin milkoofne.", true);
      } finally { button.disabled = false; }
    });

    document.getElementById("anisa-login-btn")?.addEventListener("click", async () => {
      const email = document.getElementById("anisa-login-email").value.trim();
      const password = document.getElementById("anisa-login-password").value;
      if (!email || !password) { authMessage("Email fi password guuti.", true); return; }
      const button = document.getElementById("anisa-login-btn");
      button.disabled = true;
      try {
        const {error} = await supabaseClient.auth.signInWithPassword({email, password});
        if (error) throw error;
        authMessage("Login milkaa'eera. Baga nagaan dhuftan!");
      } catch (error) {
        authMessage(error.message || "Login hin milkoofne.", true);
      } finally { button.disabled = false; }
    });

    document.getElementById("anisa-logout-btn")?.addEventListener("click", async () => {
      try {
        const {error} = await supabaseClient.auth.signOut();
        if (error) throw error;
        authMessage("Logout milkaa'eera.");
      } catch (error) {
        authMessage(error.message || "Logout hin milkoofne.", true);
      }
    });
  } catch (error) {
    const target = document.getElementById("anisa-auth-current");
    if (target) target.textContent = error.message || "Supabase connection error.";
    authMessage("Qindaa'ina Supabase, internetii fi .env ilaali.", true);
    setHistoryStatus("Supabase hin qunnamne; Chat History hin hojjetu.", true);
  }
}

document.addEventListener("DOMContentLoaded", initAnisaAuth);
if (document.readyState !== "loading") initAnisaAuth();
