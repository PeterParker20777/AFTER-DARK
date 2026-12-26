// AFTER DARK — THE TRAITOR engine (Among Us style).
// Pure game logic, no DOM. The UI calls these functions; tests call them directly.
//
// Map: 8 rooms connected by corridors. Each crew member has 3 tasks in random rooms.
// The impostor(s) have 3 fake tasks, which look identical but never count.
// One action per turn: move, wait, do a task, kill, report a body, or call an emergency meeting.
// Meetings: discussion, then a secret vote (skip allowed). A plurality ejects; a tie or skip ejects nobody.
// Win: crew finishes all tasks, or every impostor is ejected. Impostors win when they equal the
// living crew, or when the round limit runs out.

export const ROOMS = {
  hall:         { en: "Hall",         ar: "الصالة",           adj: ["kitchen", "library", "garage"] },
  kitchen:      { en: "Kitchen",      ar: "المطبخ",           adj: ["hall", "dining", "lab"] },
  library:      { en: "Library",      ar: "المكتبة",          adj: ["hall", "conservatory"] },
  conservatory: { en: "Conservatory", ar: "الحديقة الزجاجية", adj: ["library", "terrace"] },
  garage:       { en: "Garage",       ar: "الجراج",           adj: ["hall", "terrace"] },
  lab:          { en: "Lab",          ar: "المعمل",           adj: ["kitchen", "terrace"] },
  dining:       { en: "Dining Room",  ar: "غرفة الطعام",      adj: ["kitchen", "terrace"] },
  terrace:      { en: "Terrace",      ar: "التراس",           adj: ["conservatory", "garage", "lab", "dining"] }
};
export const ROOM_KEYS = Object.keys(ROOMS);
export const TASKS_PER_CREW = 3;
export const KILL_COOLDOWN = 2;      // impostor turns after a kill
export const DEFAULT_MAX_ROUNDS = 30;

const shuffle = (rng, arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];

export function impostorCountFor(n) { return n <= 6 ? 1 : 2; }

export function createGame({ names, rng = Math.random, maxRounds = DEFAULT_MAX_ROUNDS }) {
  const n = names.length;
  const impostorIds = new Set(shuffle(rng, names.map((_, i) => i)).slice(0, impostorCountFor(n)));
  const players = names.map((name, id) => {
    const impostor = impostorIds.has(id);
    return {
      id, name,
      role: impostor ? "impostor" : "crew",
      alive: true,
      ejected: false,
      room: pick(rng, ROOM_KEYS),
      cooldown: impostor ? KILL_COOLDOWN : 0,
      emergencyUsed: false,
      // Impostor tasks are flagged fake: they can be "completed" to look busy, but never count.
      tasks: Array.from({ length: TASKS_PER_CREW }, (_, k) => ({
        id: `${id}-${k}`,
        room: pick(rng, ROOM_KEYS),
        kind: rng() < 0.5 ? "sequence" : "sort",
        done: false,
        fake: impostor
      }))
    };
  });
  const crewCount = players.filter(p => p.role === "crew").length;
  const state = {
    rng, players, maxRounds,
    bodies: [],
    round: 1,
    queue: shuffle(rng, players.map(p => p.id)),
    qIdx: 0,
    phase: "turn",            // turn | meeting | over
    meeting: null,
    progress: 0,
    total: crewCount * TASKS_PER_CREW,
    winner: null,
    winReason: null,
    events: []                // public log, e.g. "A body was found in the Lab"
  };
  beginTurn(state);
  return state;
}

// ---------- queries ----------
export const alivePlayers = s => s.players.filter(p => p.alive);
export const currentPlayer = s => s.players[s.queue[s.qIdx]];
export const playersIn = (s, room, exceptId) => s.players.filter(p => p.alive && p.room === room && p.id !== exceptId);
export const bodyIn = (s, room) => s.bodies.find(b => b.room === room) || null;
export const crewAlive = s => s.players.filter(p => p.alive && p.role === "crew").length;
export const impostorsAlive = s => s.players.filter(p => p.alive && p.role === "impostor").length;

// Everything the current player may do this turn. Nothing else is shown to them.
export function turnOptions(s) {
  const p = currentPlayer(s);
  const room = p.room;
  const tasksHere = p.tasks.filter(t => !t.done && t.room === room);
  const kill = p.role === "impostor" && p.alive && p.cooldown === 0
    ? (() => {
        const here = playersIn(s, room, p.id);
        const victim = here.length === 1 && here[0].role === "crew" ? here[0] : null;
        return victim ? victim.id : null;
      })()
    : null;
  return {
    moves: ROOMS[room].adj.slice(),
    wait: true,
    tasks: tasksHere.map(t => ({ id: t.id, kind: t.kind })),
    report: !!(p.alive && bodyIn(s, room)),
    emergency: !!(p.alive && !p.emergencyUsed),
    kill                       // victim id, or null
  };
}

// ---------- actions ----------
// Returns true if the action was legal and applied.
export function act(s, action) {
  if (s.phase === "over") return false;
  if (s.phase === "meeting") return actMeeting(s, action);
  const p = currentPlayer(s);
  const opt = turnOptions(s);
  switch (action.type) {
    case "move":
      if (!opt.moves.includes(action.to)) return false;
      p.room = action.to; break;
    case "wait":
      break;
    case "task": {
      const t = p.tasks.find(x => x.id === action.taskId);
      if (!t || t.done || t.room !== p.room) return false;
      t.done = true;
      if (!t.fake) s.progress++;
      break;
    }
    case "report": {
      if (!opt.report) return false;
      const body = bodyIn(s, p.room);
      s.events.push({ type: "reported", room: p.room, by: p.id, body: body.victimId });
      return startMeeting(s, "body", p.id);   // the caller's turn ends when the meeting does
    }
    case "emergency": {
      if (!opt.emergency) return false;
      p.emergencyUsed = true;
      return startMeeting(s, "emergency", p.id);
    }
    case "kill": {
      if (opt.kill === null || action.target !== opt.kill) return false;
      const victim = s.players[opt.kill];
      victim.alive = false;
      s.bodies.push({ room: victim.room, victimId: victim.id });
      p.cooldown = KILL_COOLDOWN;
      break;
    }
    default:
      return false;
  }
  return endTurn(s);
}

function endTurn(s) {
  if (checkWin(s)) return true;
  advanceTurn(s);
  checkWin(s);
  return true;
}

function advanceTurn(s) {
  s.qIdx++;
  if (s.qIdx >= s.queue.length) {
    s.round++;
    s.queue = shuffle(s.rng, s.players.filter(p => !p.ejected).map(p => p.id));
    s.qIdx = 0;
  }
  beginTurn(s);
}

// Impostor cooldown counts down on the impostor's own turns.
function beginTurn(s) {
  const p = currentPlayer(s);
  if (p && p.role === "impostor" && p.cooldown > 0) p.cooldown--;
}

// ---------- meetings ----------
function startMeeting(s, reason, callerId) {
  s.phase = "meeting";
  s.meeting = { reason, caller: callerId, stage: "discuss", voters: [], votes: [], vIdx: 0 };
  return true;
}

function actMeeting(s, action) {
  const m = s.meeting;
  if (m.stage === "discuss" && action.type === "meeting-start-vote") {
    m.stage = "vote";
    m.voters = shuffle(s.rng, alivePlayers(s).map(p => p.id));
    m.vIdx = 0;
    return true;
  }
  if (m.stage === "vote" && action.type === "meeting-vote") {
    const voter = m.voters[m.vIdx];
    const ok = action.target === -1 || (action.target !== voter && s.players[action.target]?.alive);
    if (!ok) return false;
    m.votes.push(action.target);
    m.vIdx++;
    if (m.vIdx >= m.voters.length) resolveMeeting(s);
    return true;
  }
  return false;
}

// Plurality over every option, including skip. Unique non-skip maximum is ejected.
export function tallyVotes(votes) {
  const counts = new Map();
  votes.forEach(v => counts.set(v, (counts.get(v) || 0) + 1));
  if (!counts.size) return null;
  const max = Math.max(...counts.values());
  const top = [...counts].filter(([, c]) => c === max).map(([k]) => k);
  if (top.length !== 1 || top[0] === -1) return null;
  return top[0];
}

function resolveMeeting(s) {
  const target = tallyVotes(s.meeting.votes);
  if (target !== null) {
    const p = s.players[target];
    p.alive = false; p.ejected = true;
    s.events.push({ type: "ejected", id: p.id, role: p.role });
  } else {
    s.events.push({ type: "no-ejection" });
  }
  s.bodies = [];                       // bodies are cleared when the meeting ends
  const callerTurnId = s.queue[s.qIdx];
  s.queue = s.queue.filter(id => !s.players[id].ejected);
  // Resume after the caller's turn, even if the ejection shifted the queue.
  const at = s.queue.indexOf(callerTurnId);
  s.qIdx = at >= 0 ? at : s.qIdx;
  s.meeting = null;
  s.phase = "turn";
  if (checkWin(s)) return;
  advanceTurn(s);
  checkWin(s);
}

// ---------- win ----------
export function checkWin(s) {
  if (s.phase === "over") return true;
  let winner = null, reason = null;
  if (s.progress >= s.total) { winner = "crew"; reason = "tasks"; }
  else if (impostorsAlive(s) === 0) { winner = "crew"; reason = "ejected"; }
  else if (impostorsAlive(s) >= crewAlive(s)) { winner = "impostors"; reason = "outnumber"; }
  else if (s.round > s.maxRounds) { winner = "impostors"; reason = "time"; }
  if (winner) { s.phase = "over"; s.winner = winner; s.winReason = reason; return true; }
  return false;
}
