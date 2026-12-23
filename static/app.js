/* =========================================================
   ANISA AI — SOCIAL STYLE UPDATE
   Load this file AFTER app.js in index.html.
   Adds Facebook/TikTok-inspired styling, reaction totals,
   and a Hide Feed / Show Feed control.
   ========================================================= */
(() => {a
  "use strict";

  const style = document.createElement("style");
  style.id = "anisa-social-style-update";
  style.textContent = `
    .anisa-feed-section { max-width: 820px; margin: 18px auto; padding: 0 12px; }
    .anisa-post, .anisa-short-card {
      background: var(--card-bg, #fff); color: var(--text-color, #211b2d);
      border: 1px solid rgba(120,100,150,.16); border-radius: 18px;
      padding: 16px; margin: 16px 0; box-shadow: 0 8px 28px rgba(25,15,50,.07);
      overflow: hidden;
    }
    .anisa-post .social-user { display:flex; align-items:center; justify-content:space-between; gap:12px; }
    .anisa-post video, .anisa-post img {
      display:block; width:100%; max-height:620px; object-fit:contain;
      border-radius:14px; background:#090909; margin-top:10px;
    }
    .anisa-post .post-actions { gap:7px !important; }
    .anisa-post .post-actions button {
      border:1px solid rgba(120,100,150,.2); background:#f7f5fb; color:#302447;
      border-radius:999px; padding:9px 12px; font-weight:600; cursor:pointer;
      transition:transform .15s, background .15s;
    }
    .anisa-post .post-actions button:hover { background:#ebe5f8; transform:translateY(-1px); }
    .anisa-reaction-counts {
      display:flex; flex-wrap:wrap; align-items:center; gap:8px;
      padding:10px 2px 4px; color:#514666; font-size:13px;
    }
    .anisa-reaction-counts span {
      background:#f2eff8; border-radius:999px; padding:5px 9px;
      white-space:nowrap;
    }
    .anisa-feed-toolbar {
      display:flex; align-items:center; justify-content:space-between; gap:12px;
      margin:12px 0; padding:12px 14px; border-radius:14px;
      background:linear-gradient(135deg,#24144c,#493078); color:#fff;
    }
    .anisa-feed-toolbar button {
      border:0; border-radius:999px; padding:9px 15px; cursor:pointer;
      background:#fff; color:#35205e; font-weight:700;
    }
    .anisa-feed-hidden { display:none !important; }
    .anisa-short-card { max-width:520px; margin:18px auto; background:#101010; color:#fff; border:0; }
    .anisa-short-card video {
      display:block; width:100%; max-height:78vh; aspect-ratio:9/16;
      object-fit:cover; background:#000; border-radius:14px;
    }
    .anisa-short-card p { color:#fff; }
    @media(max-width:600px) {
      .anisa-feed-section { padding:0 8px; }
      .anisa-post { border-radius:14px; padding:12px; }
      .anisa-post .post-actions button { padding:8px 10px; font-size:12px; }
    }
  `;
  document.head.appendChild(style);

  let reactionClient = null;
  let reactionClientPromise = null;

  async function getReactionClient() {
    if (reactionClient) return reactionClient;
    if (reactionClientPromise) return reactionClientPromise;
    reactionClientPromise = (async () => {
      if (!window.supabase?.createClient) return null;
      const response = await fetch("/api/config", { cache: "no-store" });
      if (!response.ok) throw new Error("Could not load ANISA configuration.");
      const cfg = await response.json();
      const url = cfg.supabase_url || cfg.supabaseUrl || cfg.url;
      const key = cfg.supabase_key || cfg.supabaseKey || cfg.anon_key || cfg.anonKey || cfg.key;
      if (!url || !key) return null;
      reactionClient = window.supabase.createClient(url, key);
      return reactionClient;
    })().catch((err) => {
      console.warn("ANISA reaction totals unavailable:", err);
      reactionClientPromise = null;
      return null;
    });
    return reactionClientPromise;
  }

  const reactionLabels = [
    ["like", "👍"], ["love", "❤️"], ["haha", "😂"], ["wow", "😮"],
    ["sad", "😢"], ["angry", "😡"], ["care", "🤗"]
  ];

  async function addReactionTotals(card) {
    if (!card || card.dataset.reactionTotalsLoaded === "yes") return;
    const postId = card.dataset.postId;
    if (!postId) return;
    card.dataset.reactionTotalsLoaded = "yes";

    const client = await getReactionClient();
    if (!client) return;
    const { data, error } = await client.from("post_likes")
      .select("reaction").eq("post_id", postId);
    if (error) {
      console.warn("Could not load reaction totals:", error.message);
      card.dataset.reactionTotalsLoaded = "no";
      return;
    }

    const counts = Object.fromEntries(reactionLabels.map(([key]) => [key, 0]));
    (data || []).forEach((row) => {
      if (Object.prototype.hasOwnProperty.call(counts, row.reaction)) counts[row.reaction]++;
    });

    let bar = card.querySelector(".anisa-reaction-counts");
    if (!bar) {
      bar = document.createElement("div");
      bar.className = "anisa-reaction-counts";
      const actions = card.querySelector(".post-actions");
      if (actions) actions.insertAdjacentElement("afterend", bar);
      else card.appendChild(bar);
    }
    bar.innerHTML = "";
    reactionLabels.forEach(([key, emoji]) => {
      const item = document.createElement("span");
      item.textContent = `${emoji} ${counts[key]}`;
      item.title = `${key}: ${counts[key]}`;
      bar.appendChild(item);
    });
  }

  function addFeedToggle(section, postsContainer, storageKey) {
    if (!section || !postsContainer || section.querySelector(`[data-anisa-toggle="${storageKey}"]`)) return;
    const toolbar = document.createElement("div");
    toolbar.className = "anisa-feed-toolbar";
    toolbar.dataset.anisaToggle = storageKey;

    const label = document.createElement("strong");
    label.textContent = "ANISA Feed";
    const button = document.createElement("button");
    button.type = "button";

    const savedHidden = localStorage.getItem(storageKey) === "hidden";
    postsContainer.classList.toggle("anisa-feed-hidden", savedHidden);
    button.textContent = savedHidden ? "Show Feed 👁️" : "Hide Feed 🙈";
    button.addEventListener("click", () => {
      const hide = !postsContainer.classList.contains("anisa-feed-hidden");
      postsContainer.classList.toggle("anisa-feed-hidden", hide);
      localStorage.setItem(storageKey, hide ? "hidden" : "visible");
      button.textContent = hide ? "Show Feed 👁️" : "Hide Feed 🙈";
    });

    toolbar.append(label, button);
    postsContainer.insertAdjacentElement("beforebegin", toolbar);
  }

  function enhanceExistingFeeds() {
    const socialSection = document.getElementById("social-feed");
    const socialPosts = document.getElementById("social-posts");
    if (socialSection && socialPosts) addFeedToggle(socialSection, socialPosts, "anisa_social_feed_hidden");

    const homeSection = document.getElementById("home-feed");
    const homePosts = document.getElementById("home-posts");
    if (homeSection && homePosts) addFeedToggle(homeSection, homePosts, "anisa_home_feed_hidden");

    document.querySelectorAll(".anisa-post[data-post-id]").forEach(addReactionTotals);
    document.querySelectorAll(".anisa-short-card video").forEach((video) => {
      video.playsInline = true;
      video.preload = "metadata";
    });
  }

  const observer = new MutationObserver(() => enhanceExistingFeeds());
  document.addEventListener("DOMContentLoaded", () => {
    enhanceExistingFeeds();
    observer.observe(document.body, { childList: true, subtree: true });
  });

  // Also run if this add-on is loaded after the page has already initialized.
  if (document.readyState !== "loading") {
    enhanceExistingFeeds();
    observer.observe(document.body, { childList: true, subtree: true });
  }
})();
