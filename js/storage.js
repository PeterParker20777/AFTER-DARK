// AFTER DARK — local storage abstraction.
// All reads/writes go through this module so it can later be replaced by a backend.
// Every write is wrapped: if localStorage is blocked, the game keeps running.

const KEYS = {
  players: "ad_players_v1",
  sessions: "ad_sessions_v1",
  current: "ad_current_session_v1",
  matches: "ad_matches_v1",
  initialized: "ad_initialized_v1"
};

function read(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "null");
    return value ?? fallback;
  } catch { return fallback; }
}

function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; }
  catch (error) { console.warn("AFTER DARK: storage write failed", error); return false; }
}

export function initStorage() {
  try { if (!localStorage.getItem(KEYS.initialized)) localStorage.setItem(KEYS.initialized, "true"); } catch { /* ignore */ }
}

export function savePlayers(players) { return write(KEYS.players, players); }
export function loadPlayers() { const v = read(KEYS.players, null); return Array.isArray(v) ? v : null; }

export function saveSession(session) {
  const sessions = loadSessions();
  sessions.unshift(session);
  write(KEYS.sessions, sessions.slice(0, 100));
  try { localStorage.setItem(KEYS.current, session.id); } catch { /* ignore */ }
}
export function loadSessions() { const v = read(KEYS.sessions, []); return Array.isArray(v) ? v : []; }

// Match history: one record per finished game.
// { id, game, date, players, solved, culprit, verdict, scores:[{name, votes, points}], points }
export function saveMatch(match) {
  const matches = loadMatches();
  matches.unshift(match);
  return write(KEYS.matches, matches.slice(0, 200));
}
export function loadMatches() { const v = read(KEYS.matches, []); return Array.isArray(v) ? v : []; }

// Profile statistics derived from saved matches.
export function getStats() {
  const matches = loadMatches();
  const sorted = [...matches].sort((a, b) => (a.date < b.date ? 1 : -1));
  let streak = 0, bestStreak = 0, running = 0;
  // current streak = consecutive solved matches from the most recent one
  for (const m of sorted) { if (m.solved) streak++; else break; }
  for (const m of [...matches].reverse()) {
    running = m.solved ? running + 1 : 0;
    bestStreak = Math.max(bestStreak, running);
  }
  const solved = matches.filter(m => m.solved).length;
  const points = matches.reduce((sum, m) => sum + (m.points || 0), 0);
  return {
    players: (loadPlayers() || []).length,
    sessions: loadSessions().length,
    gamesPlayed: matches.length,
    solved,
    failed: matches.length - solved,
    streak,
    bestStreak,
    points,
    xp: points,
    level: Math.floor(points / 500) + 1,
    history: matches.slice(0, 10)
  };
}

// Team points earned in one game (sum of every player's points in that game's matches).
export function pointsForGame(gameId) {
  return loadMatches().filter(m => m.game === gameId).reduce((sum, m) => sum + (Number(m.points) || 0), 0);
}

// Per-player points: one row per player, with points per game and a total.
export function playerTotals() {
  const rows = new Map();
  loadMatches().forEach(m => (m.scores || []).forEach(x => {
    const row = rows.get(x.name) || { name: x.name, total: 0, games: {} };
    row.total += Number(x.points) || 0;
    row.games[m.game] = (row.games[m.game] || 0) + (Number(x.points) || 0);
    rows.set(x.name, row);
  }));
  return [...rows.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}
