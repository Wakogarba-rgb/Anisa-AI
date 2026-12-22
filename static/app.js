const pages = [...document.querySelectorAll(".page")];
const navItems = [...document.querySelectorAll("[data-page]")];
const pageName = document.getElementById("page-name");
const sidebar = document.getElementById("sidebar");
const names = {home:"Home",ai:"ANISA AI",shorts:"ANISA Shorts",tv:"ANISA TV",social:"ANISA Social",learn:"ANISA Learn",market:"ANISA Market",wallet:"ANISA Wallet",games:"ANISA Games"};

function showPage(name) {
  if (!names[name]) name = "home";
  pages.forEach(page => page.classList.toggle("active", page.id === "page-" + name));
  document.querySelectorAll(".nav-item").forEach(button => button.classList.toggle("active", button.dataset.page === name));
  pageName.textContent = names[name];
  sidebar.classList.remove("open");
  window.scrollTo({top:0, behavior:"smooth"});
}
navItems.forEach(button => button.addEventListener("click", () => showPage(button.dataset.page)));
document.getElementById("mobile-menu").addEventListener("click", () => sidebar.classList.toggle("open"));

const form = document.getElementById("chat-form");
const input = document.getElementById("message");
const chat = document.getElementById("chat");
const send = document.getElementById("send");
const intro = document.getElementById("intro");
const language = document.getElementById("language");
const newChatButton = document.getElementById("new-chat");
const toggleHistoryButton = document.getElementById("toggle-history");
const historyPanel = document.getElementById("history-panel");
const historyList = document.getElementById("history-list");
const historyEmpty = document.getElementById("history-empty");
const STORAGE_KEY = "anisa_ai_chat_history_v1";
let history = [];
let activeChatId = null;

function readSavedChats() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(saved) ? saved.filter(item => item && typeof item.id === "string" && Array.isArray(item.messages)) : [];
  } catch (error) {
    console.warn("ANISA chat history could not be read", error);
    return [];
  }
}
function writeSavedChats(chats) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(chats.slice(0, 50)));
    return true;
  } catch (error) {
    console.warn("ANISA chat history could not be saved", error);
    return false;
  }
}
function saveCurrentChat() {
  if (!activeChatId || history.length === 0) return;
  const chats = readSavedChats();
  const firstUserMessage = history.find(item => item.role === "user")?.content || "Marii haaraa";
  const record = {
    id: activeChatId,
    title: firstUserMessage.slice(0, 55),
    updatedAt: new Date().toISOString(),
    messages: history
  };
  const index = chats.findIndex(item => item.id === activeChatId);
  if (index >= 0) chats[index] = record;
  else chats.unshift(record);
  chats.sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
  const saved = writeSavedChats(chats);
  renderHistoryList();
  if (!saved) alert("Seenaa marii kuusuu hin dandeenye. Browser storage guutamuu danda'a.");
}
function addMessage(role, content) {
  const div = document.createElement("div");
  div.className = "msg " + role;
  div.textContent = content;
  chat.appendChild(div);
  div.scrollIntoView({behavior:"smooth", block:"end"});
}
function renderMessages(messages) {
  chat.replaceChildren();
  messages.forEach(item => addMessage(item.role === "user" ? "user" : "ai", item.content || ""));
  intro.style.display = messages.length ? "none" : "block";
}
function recognition.onend = () => {       listening = false;       voiceButton.textContent = "🎤";     };      recognition.start();   }); }  function speakAnswer(text) {   if (!("speechSynthesis" in window)) return;    window.speechSynthesis.cancel();    const speech = new SpeechSynthesisUtterance(text);   speech.lang = voiceLanguages[language.value] || "om-ET";   speech.rate = 0.95;    window.speechSynthesis.speak(speech); }() {
  const chats = readSavedChats();
  historyList.replaceChildren();
  historyEmpty.hidden = chats.length > 0;
  chats.forEach(record => {
    const row = document.createElement("div");
    row.className = "history-row";
    const open = document.createElement("button");
    open.type = "button";
    open.className = "history-open";
    open.textContent = record.title || "Marii ANISA AI";
    open.title = "Marii kana bani";
    open.addEventListener("click", () => loadChat(record.id));
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "history-delete";
    remove.textContent = "✕";
    remove.title = "Marii kana haqi";
    remove.setAttribute("aria-label", "Marii kana haqi");
    remove.addEventListener("click", () => deleteChat(record.id));
    row.append(open, remove);
    historyList.appendChild(row);
  });
}
function loadChat(id) {
  const record = readSavedChats().find(item => item.id === id);
  if (!record) return;
  activeChatId = record.id;
  history = record.messages;
  renderMessages(history);
  historyPanel.hidden = true;
  toggleHistoryButton.setAttribute("aria-expanded", "false");
  input.focus();
}
function deleteChat(id) {
  const chats = readSavedChats().filter(item => item.id !== id);
  writeSavedChats(chats);
  if (activeChatId === id) startNewChat();
  renderHistoryList();
}
function startNewChat() {
  activeChatId = null;
  history = [];
  renderMessages(history);
  input.value = "";
  historyPanel.hidden = true;
  toggleHistoryButton.setAttribute("aria-expanded", "false");
  input.focus();
}
newChatButton.addEventListener("click", startNewChat);
toggleHistoryButton.addEventListener("click", () => {
  historyPanel.hidden = !historyPanel.hidden;
  toggleHistoryButton.setAttribute("aria-expanded", String(!historyPanel.hidden));
  if (!historyPanel.hidden) renderHistoryList();
});
renderHistoryList();

document.querySelectorAll(".suggestion").forEach(button => button.addEventListener("click", () => {
  input.value = button.textContent;
  input.focus();
}));

form.addEventListener("submit", async event => {
  event.preventDefault();
  const message = input.value.trim();
  if (!message) return;
  if (!activeChatId) activeChatId = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2);
  intro.style.display = "none";
  addMessage("user", message);
  history.push({role:"user", content:message});
  saveCurrentChat();
  input.value = "";
  send.disabled = true;
  send.textContent = "...";
  try {
    const response = await fetch("/api/chat", {
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({message, language:language.value, history:history.slice(0,-1)})
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Tajaajilli yeroo ammaa hin hojjenne.");
    addMessage("ai", data.answer);
    history.push({role:"assistant", content:data.answer});
    saveCurrentChat();
  } catch(error) {
    addMessage("ai", "Dhiifama: " + error.message);
    history.pop();
    saveCurrentChat();
  } finally {
    send.disabled = false;
    send.textContent = "Ergi ↑";
    input.focus();
  }
});

// Local video preview only. Persistent/public upload requires a server-side media service.
const videoInput = document.getElementById("short-file");
const preview = document.getElementById("short-preview");
const objectUrls = [];
videoInput.addEventListener("change", () => {
  preview.innerHTML = "";
  [...videoInput.files].slice(0,4).forEach(file => {
    if (!file.type.startsWith("video/")) return;
    const url = URL.createObjectURL(file);
    objectUrls.push(url);
    const video = document.createElement("video");
    video.controls = true;
    video.src = url;
    video.setAttribute("aria-label", "Local video preview");
    preview.appendChild(video);
  });
});
window.addEventListener("beforeunload", () => objectUrls.forEach(URL.revokeObjectURL));
