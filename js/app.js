// AFTER DARK — application shell: header, lobby, library, profile and game launching.
import { initStorage, savePlayers, loadPlayers, saveSession, saveMatch, getStats } from "./storage.js";
import { translations } from "./i18n.js";
import { startCrimeScene, CRIME_SCENE_ID } from "./games/crime-scene.js";
import { startTraitor, TRAITOR_ID } from "./games/traitor.js";
import { isSoundOn, setSoundOn, unlockAudio, playSound } from "./audio.js";

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const MIN_PLAYERS = 4, MAX_PLAYERS = 8;

const state = {
  lang: readPref("ad_language", "en") === "ar" ? "ar" : "en",
  players: [],
  sound: isSoundOn()
};
let currentGame = null;
// Playable games. Anything not listed here shows the IN DEVELOPMENT notice.
const GAME_LAUNCHERS = { [CRIME_SCENE_ID]: startCrimeScene, [TRAITOR_ID]: startTraitor };

// Game id -> translation key used for its title.
const GAME_TITLE_KEYS = {
  "crime-scene": "crimeScene", traitor: "theTraitor", undercover: "undercover", "escape-room": "escapeRoom",
  "the-unknown": "theUnknown", "last-survivor": "lastSurvivor", "final-challenge": "finalChallenge", "double-agent": "doubleAgent"
};

function readPref(key, fallback) {
  try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
}
function writePref(key, value) {
  try { localStorage.setItem(key, value); } catch { /* storage blocked */ }
}

function t(key) { return translations[state.lang]?.[key] ?? translations.en[key] ?? key; }
function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function formatDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(state.lang === "ar" ? "ar-EG" : "en-GB", { dateStyle: "medium", timeStyle: "short" }).format(d);
}

function applyLanguage() {
  const rtl = state.lang === "ar";
  document.documentElement.lang = state.lang;
  document.documentElement.dir = rtl ? "rtl" : "ltr";
  document.body.dir = rtl ? "rtl" : "ltr";
  $$("[data-i18n]").forEach(el => { const text = t(el.dataset.i18n); if (text) el.textContent = text; });
  $("#languageToggle").textContent = rtl ? "English" : "العربية";
  document.title = rtl ? "AFTER DARK — ألعاب جماعية" : "AFTER DARK — Party Games";
  applySoundUI();
  renderPlayerInputs();
}

function applySoundUI() {
  $("#soundIcon").textContent = state.sound ? "♫" : "♪̸";
  const btn = $("#soundToggle");
  btn.setAttribute("aria-pressed", String(state.sound));
  btn.setAttribute("aria-label", state.sound ? t("soundOn") : t("soundOff"));
  btn.title = state.sound ? t("soundOn") : t("soundOff");
}

function uniqueNames(names) {
  return new Set(names.map(n => n.trim().toLocaleLowerCase())).size === names.length;
}
function validPlayers(names) {
  return names.length >= MIN_PLAYERS && names.length <= MAX_PLAYERS && names.every(n => n.trim()) && uniqueNames(names);
}

function renderPlayerInputs() {
  const container = $("#playerInputs");
  container.innerHTML = "";
  state.players.forEach((name, index) => {
    const label = document.createElement("label");
    label.className = "player-field";
    const number = document.createElement("span");
    number.className = "player-index";
    number.textContent = String(index + 1).padStart(2, "0");
    const input = document.createElement("input");
    input.type = "text";
    input.maxLength = 20;
    input.autocomplete = "off";
    input.placeholder = `${t("playerPlaceholder")} ${index + 1}`;
    input.value = name;
    input.setAttribute("aria-label", `${t("player")} ${index + 1}`);
    input.addEventListener("input", () => { state.players[index] = input.value; updateSetupState(); });
    label.append(number, input);
    if (index >= MIN_PLAYERS) {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "remove-player";
      remove.textContent = "×";
      remove.setAttribute("aria-label", t("removePlayer"));
      remove.addEventListener("click", () => { state.players.splice(index, 1); renderPlayerInputs(); });
      label.append(remove);
    }
    container.append(label);
  });
  updateSetupState();
}

function updateSetupState() {
  const count = state.players.length;
  const names = state.players.map(n => n.trim());
  const duplicate = !uniqueNames(names);
  $("#playerCount").textContent = `${String(count).padStart(2, "0")} / 08`;
  $("#addPlayer").disabled = count >= MAX_PLAYERS;
  $("#addPlayer").style.opacity = count >= MAX_PLAYERS ? ".35" : "1";
  $("#createSession").disabled = !validPlayers(state.players);
  $("#formMessage").textContent = duplicate ? t("duplicateNames") : "";
}

function showModal({ eyebrow, title, description = "", summary = "", returnFocus = null }) {
  $("#modalEyebrow").textContent = eyebrow;
  $("#modalTitle").textContent = title;
  const desc = $("#modalDescription");
  desc.textContent = description;
  desc.hidden = !description;
  $("#sessionSummary").innerHTML = summary;
  $("#modalDone").textContent = t("closeLabel");
  $("#modalBackdrop").hidden = false;
  modalReturnFocus = returnFocus;
  $("#modalClose").focus();
}
let modalReturnFocus = null;
function closeModal() {
  $("#modalBackdrop").hidden = true;
  modalReturnFocus?.focus?.({ preventScroll: true });
  modalReturnFocus = null;
}

function startGame(gameId = CRIME_SCENE_ID) {
  const names = state.players.map(n => n.trim());
  if (!validPlayers(names)) {
    $("#setup").scrollIntoView({ behavior: "smooth" });
    $("#formMessage").textContent = state.lang === "ar" ? "ضيفوا من 4 لـ 8 أسماء مختلفة، وبعدين اضغطوا ابدأ اللعبة." : "Add 4–8 unique player names, then press Start Game.";
    $("#playerInputs input")?.focus();
    return;
  }
  if (currentGame) return; // a game is already running
  try { savePlayers(names); } catch { /* storage optional */ }
  try {
    saveSession({ id: crypto.randomUUID?.() ?? `AD-${Date.now()}`, createdAt: new Date().toISOString(), players: names, game: gameId });
  } catch { /* storage optional */ }
  launchGame(gameId, names);
}

function launchGame(gameId, names) {
  if (currentGame) return;
  const start = GAME_LAUNCHERS[gameId];
  currentGame = start({
    root: $("#gameStage"),
    players: names,
    lang: state.lang,
    onExit: () => {
      currentGame = null;
      $(`.game-card[data-game="${gameId}"]`)?.focus({ preventScroll: true });
    },
    onFinish: match => {
      try { saveMatch({ id: crypto.randomUUID?.() ?? `M-${Date.now()}`, ...match }); } catch { /* storage optional */ }
    }
  });
}

function openCard(card) {
  const id = card.dataset.game;
  if (GAME_LAUNCHERS[id]) {
    const names = state.players.map(n => n.trim());
    if (!validPlayers(names)) {
      $("#setup").scrollIntoView({ behavior: "smooth" });
      $("#formMessage").textContent = state.lang === "ar" ? "ضيفوا أسماء اللاعبين الأول، وبعدين ابدأوا اللعبة." : "Add your player names first, then start the game.";
      $("#playerInputs input")?.focus();
      return;
    }
    return startGame(id);
  }
  showModal({
    eyebrow: t("devEyebrow"),
    title: t(GAME_TITLE_KEYS[id]),
    description: t("inDevelopmentNotice"),
    returnFocus: card
  });
}

function buildProfileHTML() {
  const s = getStats();
  const crew = loadPlayers() || [];
  const stat = (label, value) => `<div class="profile-stat"><small>${escapeHTML(label)}</small><strong>${escapeHTML(value)}</strong></div>`;
  const history = s.history.length
    ? s.history.map(m => {
        const title = t(GAME_TITLE_KEYS[m.game]) || m.game;
        const result = m.outcome || (m.solved ? t("resultSolved") : t("resultLost"));
        return `<li class="match-row ${m.solved ? "won" : "lost"}"><span>${escapeHTML(title)}</span><span>${escapeHTML(result)}</span><b>${Number(m.points) || 0}</b><small>${escapeHTML(formatDate(m.date))}</small></li>`;
      }).join("")
    : `<li class="match-empty">${escapeHTML(t("profileEmpty"))}</li>`;
  const crewHTML = crew.length
    ? `<div class="crew-chips">${crew.map(n => `<span>${escapeHTML(n)}</span>`).join("")}</div>`
    : `<p class="profile-note">${escapeHTML(t("profileNoCrew"))}</p>`;
  return `
    <div class="profile-level"><span>${escapeHTML(t("profileLevel"))} ${s.level}</span><span>${escapeHTML(t("profileXp"))} ${s.xp}</span></div>
    <div class="profile-grid">
      ${stat(t("profileGames"), s.gamesPlayed)}
      ${stat(t("profileSolved"), s.solved)}
      ${stat(t("profileFailed"), s.failed)}
      ${stat(t("profileStreak"), s.streak)}
      ${stat(t("profileBest"), s.bestStreak)}
      ${stat(t("profileSavedPlayers"), s.players)}
    </div>
    <h4 class="profile-h">${escapeHTML(t("profileCrew"))}</h4>${crewHTML}
    <h4 class="profile-h">${escapeHTML(t("profileHistory"))}</h4><ul class="match-list">${history}</ul>
    <p class="profile-note">${escapeHTML(t("profileLocalNote"))}</p>`;
}

function init() {
  window.AD_READY = true;
  initStorage();
  const saved = loadPlayers();
  state.players = saved?.length >= MIN_PLAYERS && saved.length <= MAX_PLAYERS ? saved : ["", "", "", ""];
  applyLanguage();

  // Unlock audio on the first real gesture (browsers block autoplay otherwise).
  document.addEventListener("pointerdown", unlockAudio, { passive: true });
  // Button sound feedback everywhere (lobby, games, modals). Respects the global toggle.
  document.addEventListener("click", e => { if (e.target.closest("button")) playSound("click"); }, true);

  $("#languageToggle").addEventListener("click", () => {
    state.lang = state.lang === "en" ? "ar" : "en";
    writePref("ad_language", state.lang);
    applyLanguage();
  });
  $("#addPlayer").addEventListener("click", () => {
    if (state.players.length < MAX_PLAYERS) {
      state.players.push("");
      renderPlayerInputs();
      $("#playerInputs input:last-of-type")?.focus();
    }
  });
  $("#createSession").addEventListener("click", () => startGame());
  $("#startButton").addEventListener("click", () => {
    $("#setup").scrollIntoView({ behavior: "smooth" });
    setTimeout(() => $("#playerInputs input")?.focus({ preventScroll: true }), 350);
  });
  $("#howButton").addEventListener("click", () => $("#how").scrollIntoView({ behavior: "smooth" }));

  $("#modalClose").addEventListener("click", closeModal);
  $("#modalDone").addEventListener("click", closeModal);
  $("#modalBackdrop").addEventListener("click", e => { if (e.target === $("#modalBackdrop")) closeModal(); });
  document.addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    if (!$("#modalBackdrop").hidden) closeModal();
    else if (!$("#gameStage").hidden) $("#gameStage [data-action=exit]")?.click();
  });

  $("#soundToggle").addEventListener("click", () => {
    state.sound = !state.sound;
    setSoundOn(state.sound);
    applySoundUI();
    if (state.sound) { unlockAudio(); playSound("select"); }
  });

  $("#profileButton").addEventListener("click", () => {
    showModal({ eyebrow: "AFTER DARK / INFO", title: t("profileTitle"), summary: buildProfileHTML(), returnFocus: $("#profileButton") });
  });

  $$(".game-card").forEach(card => {
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.addEventListener("click", () => openCard(card));
    card.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openCard(card); } });
  });

  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    window.addEventListener("load", () => navigator.serviceWorker.register("./service-worker.js").catch(() => {}));
  }
}

init();
