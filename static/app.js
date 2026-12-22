
const pages = [...document.querySelectorAll(".page")];
const navItems = [...document.querySelectorAll("[data-page]")];

const pageName = document.getElementById("page-name");
const sidebar = document.getElementById("sidebar");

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

// PAGE NAVIGATION
function showPage(name) {
  if (!names[name]) name = "home";

  pages.forEach(page => {
    page.classList.toggle("active", page.id === "page-" + name);
  });

  document.querySelectorAll(".nav-item").forEach(button => {
    button.classList.toggle("active", button.dataset.page === name);
  });

  if (pageName) pageName.textContent = names[name];
  if (sidebar) sidebar.classList.remove("open");

  window.scrollTo({ top: 0, behavior: "smooth" });
}

navItems.forEach(button => {
  button.addEventListener("click", () => showPage(button.dataset.page));
});

const mobileMenu = document.getElementById("mobile-menu");

if (mobileMenu && sidebar) {
  mobileMenu.addEventListener("click", () => {
    sidebar.classList.toggle("open");
  });
}

// CHAT ELEMENTS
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

const voiceButton = document.getElementById("voice-input");
const voiceStatus = document.getElementById("voice-status");

const STORAGE_KEY = "anisa_ai_chat_history_v1";

let history = [];
let activeChatId = null;
let recognition = null;
let listening = false;

// CHECK CHAT ELEMENTS
if (!form || !input || !chat || !send) {
  console.error("ANISA AI: Chat elements were not found.");
}

// CHAT HISTORY
function readSavedChats() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");

    return Array.isArray(saved)
      ? saved.filter(item =>
          item &&
          typeof item.id === "string" &&
          Array.isArray(item.messages)
        )
      : [];
  } catch (error) {
    console.warn("Chat history could not be read:", error);
    return [];
  }
}

function writeSavedChats(chats) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(chats.slice(0, 50))
    );
    return true;
  } catch (error) {
    console.warn("Chat history could not be saved:", error);
    return false;
  }
}

function saveCurrentChat() {
  if (!activeChatId || history.length === 0) return;

  const chats = readSavedChats();

  const firstMessage =
    history.find(item => item.role === "user")?.content ||
    "Marii haaraa";

  const record = {
    id: activeChatId,
    title: firstMessage.slice(0, 55),
    updatedAt: new Date().toISOString(),
    messages: history
  };

  const index = chats.findIndex(item => item.id === activeChatId);

  if (index >= 0) {
    chats[index] = record;
  } else {
    chats.unshift(record);
  }

  chats.sort(
    (a, b) =>
      new Date(b.updatedAt || 0) -
      new Date(a.updatedAt || 0)
  );

  writeSavedChats(chats);
  renderHistoryList();
}

// DISPLAY MESSAGES
function addMessage(role, content) {
  const div = document.createElement("div");

  div.className = "msg " + role;
  div.textContent = content;

  chat.appendChild(div);

  div.scrollIntoView({
    behavior: "smooth",
    block: "end"
  });
}

function renderMessages(messages) {
  chat.replaceChildren();

  messages.forEach(item => {
    addMessage(
      item.role === "user" ? "user" : "ai",
      item.content || ""
    );
  });

  if (intro) {
    intro.style.display = messages.length ? "none" : "block";
  }
}

// DISPLAY CHAT HISTORY
function renderHistoryList() {
  if (!historyList) return;

  const chats = readSavedChats();

  historyList.replaceChildren();

  if (historyEmpty) {
    historyEmpty.hidden = chats.length > 0;
  }

  chats.forEach(record => {
    const row = document.createElement("div");
    row.className = "history-row";

    const open = document.createElement("button");
    open.type = "button";
    open.className = "history-open";
    open.textContent = record.title || "Marii ANISA AI";

    open.addEventListener("click", () => {
      loadChat(record.id);
    });

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "history-delete";
    remove.textContent = "✕";
    remove.title = "Marii kana haqi";

    remove.addEventListener("click", () => {
      deleteChat(record.id);
    });

    row.append(open, remove);
    historyList.appendChild(row);
  });
}

// LOAD OLD CHAT
function loadChat(id) {
  const record = readSavedChats().find(item => item.id === id);

  if (!record) return;

  activeChatId = record.id;
  history = record.messages;

  renderMessages(history);

  if (historyPanel) historyPanel.hidden = true;

  if (toggleHistoryButton) {
    toggleHistoryButton.setAttribute("aria-expanded", "false");
  }

  input.focus();
}

// DELETE CHAT
function deleteChat(id) {
  const chats = readSavedChats().filter(item => item.id !== id);

  writeSavedChats(chats);

  if (activeChatId === id) {
    startNewChat();
  }

  renderHistoryList();
}

// START NEW CHAT
function startNewChat() {
  activeChatId = null;
  history = [];

  renderMessages(history);

  input.value = "";

  if (historyPanel) historyPanel.hidden = true;

  if (toggleHistoryButton) {
    toggleHistoryButton.setAttribute("aria-expanded", "false");
  }

  input.focus();
}

if (newChatButton) {
  newChatButton.addEventListener("click", startNewChat);
}

if (toggleHistoryButton && historyPanel) {
  toggleHistoryButton.addEventListener("click", () => {
    historyPanel.hidden = !historyPanel.hidden;

    toggleHistoryButton.setAttribute(
      "aria-expanded",
      String(!historyPanel.hidden)
    );

    if (!historyPanel.hidden) {
      renderHistoryList();
    }
  });
}

renderHistoryList();

// SUGGESTION BUTTONS
document.querySelectorAll(".suggestion").forEach(button => {
  button.addEventListener("click", () => {
    input.value = button.textContent;
    input.focus();
  });
});

// VOICE LANGUAGE SETTINGS
const voiceLanguages = {
  om: "om-ET",
  am: "am-ET",
  en: "en-US",
  sw: "sw-KE",
  ti: "ti-ET",
  ar: "ar-SA",
  fr: "fr-FR",
  es: "es-ES",
  auto: "om-ET"
};

// SPEAK AI ANSWER
function speakAnswer(text) {
  if (!("speechSynthesis" in window)) return;

  window.speechSynthesis.cancel();

  const speech = new SpeechSynthesisUtterance(text);

  speech.lang = voiceLanguages[language?.value] || "en-US";
  speech.rate = 0.95;

  window.speechSynthesis.speak(speech);
}

// MICROPHONE
const SpeechRecognition =
  window.SpeechRecognition ||
  window.webkitSpeechRecognition;

if (voiceButton) {
  if (SpeechRecognition) {
    recognition = new SpeechRecognition();

    recognition.lang = voiceLanguages[language?.value] || "om-ET";
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onstart = () => {
      listening = true;
      voiceButton.textContent = "🔴";
      if (voiceStatus) {
        voiceStatus.textContent = "🎙️ Si dhaggeeffachaa jira...";
      }
    };

    recognition.onresult = event => {
      const transcript = event.results[0][0].transcript;

      input.value = (
        input.value ? input.value + " " : ""
      ) + transcript;

      input.focus();

      if (voiceStatus) {
        voiceStatus.textContent = "✓ Sagaleen gara barruutti jijjiirame.";
      }
    };

    recognition.onerror = event => {
      if (voiceStatus) {
        voiceStatus.textContent =
          "Microphone error: " + event.error;
      }
    };

    recognition.onend = () => {
      listening = false;
      voiceButton.textContent = "🎤";
    };

    voiceButton.addEventListener("click", () => {
      if (listening) {
        recognition.stop();
        return;
      }

      recognition.lang = voiceLanguages[language?.value] || "om-ET";

      try {
        recognition.start();
      } catch (error) {
        console.warn("Microphone could not start:", error);
      }
    });
  } else {
    voiceButton.addEventListener("click", () => {
      if (voiceStatus) {
        voiceStatus.textContent =
          "Browser kana keessatti microphone hin deeggaramu. Chrome fayyadami.";
      }
    });
  }
}

// SEND MESSAGE TO ANISA AI
if (form) {
  form.addEventListener("submit", async event => {
    event.preventDefault();

    const message = input.value.trim();

    if (!message) {
      input.focus();
      return;
    }

    if (!activeChatId) {
      activeChatId =
        window.crypto && crypto.randomUUID
          ? crypto.randomUUID()
          : String(Date.now());
    }

    if (intro) intro.style.display = "none";

    addMessage("user", message);

    history.push({
      role: "user",
      content: message
    });

    saveCurrentChat();

    input.value = "";

    send.disabled = true;
    send.textContent = "...";

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          message: message,
          language: language?.value || "auto",
          history: history.slice(0, -1)
        })
      });

      let data;

      try {
        data = await response.json();
      } catch {
        throw new Error("Server irraa deebii sirrii hin arganne.");
      }

      if (!response.ok) {
        throw new Error(
          data.error || "Tajaajilli yeroo ammaa hin hojjenne."
        );
      }

      const answer = data.answer || "Deebiin hin argamne.";

      addMessage("ai", answer);

      history.push({
        role: "assistant",
        content: answer
      });

      saveCurrentChat();

      speakAnswer(answer);

    } catch (error) {
      const errorMessage =
        "Dhiifama: " + (error.message || "Rakkoon uumame.");

      addMessage("ai", errorMessage);

      history.pop();
      saveCurrentChat();

      console.error("ANISA AI error:", error);

    } finally {
      send.disabled = false;
      send.textContent = "Ergi ↑";
      input.focus();
    }
  });
}

// LOCAL VIDEO PREVIEW
const videoInput = document.getElementById("short-file");
const preview = document.getElementById("short-preview");
const objectUrls = [];

if (videoInput && preview) {
  videoInput.addEventListener("change", () => {
    preview.replaceChildren();

    [...videoInput.files].slice(0, 4).forEach(file => {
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
}

// CLEAN UP VIDEO URLS
window.addEventListener("beforeunload", () => {
  objectUrls.forEach(url => URL.revokeObjectURL(url));
});
