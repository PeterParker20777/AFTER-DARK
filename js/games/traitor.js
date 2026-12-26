// AFTER DARK — THE TRAITOR (Among Us style, Pass & Play)
// UI for the engine in traitor-engine.js. Each player takes their own turn on the shared
// device: pass, read your room, act, hide, pass. Nobody sees another player's room or tasks.
import { playSound } from "../audio.js";
import * as E from "./traitor-engine.js";

export const TRAITOR_ID = "traitor";
const POINTS_WIN = 100;
const SYMBOLS = ["●", "▲", "■", "◆", "★", "✚"];

export function startTraitor({ root, players: names, lang, onExit, onFinish, rng = Math.random, timeScale = 1 }) {
  const ar = lang === "ar";
  const tr = (en, arb) => (ar ? arb : en);
  const roomName = k => E.ROOMS[k][ar ? "ar" : "en"];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const btn = (label, action, value = "", cls = "button-primary") =>
    `<button class="button ${cls} crime-action" data-action="${action}" data-value="${value}">${label}</button>`;
  const ROLE = { crew: tr("CREW", "طاقم"), impostor: tr("IMPOSTOR", "خاين") };
  const ROLE_TEXT = {
    crew: tr("Finish your tasks around the house. Watch who is near bodies. Call a meeting when something looks wrong.",
             "خلّص تاسكاتك في البيت. راقب مين قريب من الجثث. نادي اجتماع لو حاجة مش مظبوطة."),
    impostor: tr("Eliminate the crew one at a time when you are alone with them. Fake tasks to look busy. Blend in.",
                 "اقتل الطاقم واحد واحد لما تكون لوحدك معاه. ادّعي التاسكات عشان تبان مشغول. اندمج وسطهم.")
  };
  const RULES = [
    tr("1. Each player takes one turn on the device. Look at your own screen only.", "1. كل لاعب ياخد دور واحد على الجهاز. شوف شاشتك بس."),
    tr("2. On your turn you may move to a connected room, wait, do one of your tasks in this room, report a body, call an emergency meeting, or (impostor) kill.", "2. في دورك تقدر تتحرك لغرفة متصلة، أو تستنى، أو تعمل تاسك في الغرفة دي، أو تبلّغ عن جثة، أو تنادي اجتماع طوارئ، أو (الخاين) تقتل."),
    tr("3. Tasks are mini-games: memorize a sequence and repeat it, or tap numbers from smallest to largest.", "3. التاسكات ألعاب صغيرة: احفظ تسلسل وأعده، أو دوس الأرقام من الأصغر للأكبر."),
    tr("4. The impostor can only kill when alone with one crew member, and then waits for a cooldown. Other players in the room are witnesses.", "4. الخاين يقدر يقتل بس لما يكون لوحده مع طاقم واحد، ولازم يستنى كولداون. أي لاعب تاني في الغرفة بيبقى شاهد."),
    tr("5. Meetings: everyone discusses, then votes in secret. Skip is allowed. The most-voted player is ejected and their role is revealed. A tie ejects nobody.", "5. الاجتماعات: الكل يتناقش، وبعدين يصوّت بالسر. تقدر تعمل تخطي. اللي ياخد أكتر أصوات يتطرد ودوره يتكشف. التعادل معناه محدش يتطرد."),
    tr("6. Win: the crew wins when all tasks are done or every impostor is ejected. The impostors win when they equal the living crew, or when the round limit runs out.", "6. الفوز: الطاقم يكسب لما كل التاسكات تخلص أو كل الخونة يتطردوا. الخونة يكسبوا لما يتساووا مع الطاقم الحي، أو لما يخلص وقت الجولات.")
  ];

  let game = null;
  let screen = "rules";     // rules | roles | turn-pass | turn | task | turn-done | meeting-alert | meeting-discuss | vote-pass | vote | meeting-result | over
  let roleIdx = 0, roleShown = false;
  let task = null;          // { id, kind, seq, shown, input, sortNums, message }
  let pending = null;       // vote choice awaiting confirmation
  let lastNote = "";        // private result text for the turn-done screen
  let finished = false;
  let alarmed = false;

  const cur = () => E.currentPlayer(game);
  const pad = n => String(n).padStart(2, "0");
  const crewTasksLine = () => `${tr("Crew tasks", "تاسكات الطاقم")}: ${game.progress} / ${game.total}`;

  function paint(content, status) {
    root.hidden = false;
    root.lang = ar ? "ar" : "en";
    root.dir = ar ? "rtl" : "ltr";
    root.innerHTML = `<div class="crime-shell">
      <header class="crime-top">
        <button class="crime-back" data-action="exit">← ${tr("LOBBY", "العودة للّوبي")}</button>
        <div class="crime-brand"><img src="assets/logo/after-dark-icon.png" alt=""><span>AFTER <b>DARK</b></span></div>
        <span class="crime-status">${esc(status)}</span>
      </header>
      <main class="crime-main">${content}</main>
      <footer class="crime-footer"><span>AFTER DARK / THE TRAITOR</span><span>${tr("TRUST NO ONE. SURVIVE TOGETHER.", "متثقش في حد. انجوا سوا.")}</span></footer>
    </div>`;
    root.querySelectorAll("[data-action]").forEach(el => el.addEventListener("click", () => act(el.dataset.action, el.dataset.value)));
    root.querySelector(".crime-back")?.focus({ preventScroll: true });
  }
  const heading = (eyebrow, title, desc = "") =>
    `<div class="crime-heading"><div class="crime-eyebrow">${esc(eyebrow)}</div><h1>${esc(title)}</h1>${desc ? `<p>${esc(desc)}</p>` : ""}</div>`;

  function render() {
    if (screen === "rules") return rulesScreen();
    if (screen === "roles") return rolesScreen();
    if (screen === "turn-pass") return turnPassScreen();
    if (screen === "turn") return turnScreen();
    if (screen === "task") return taskScreen();
    if (screen === "turn-done") return turnDoneScreen();
    if (screen === "meeting-alert") return meetingAlertScreen();
    if (screen === "meeting-discuss") return meetingDiscussScreen();
    if (screen === "vote-pass") return votePassScreen();
    if (screen === "vote") return voteScreen();
    if (screen === "meeting-result") return meetingResultScreen();
    if (screen === "over") return overScreen();
  }

  // ---------- setup screens ----------
  function rulesScreen() {
    paint(`${heading(tr("HOW TO PLAY", "إزاي تلعبوا"), tr("THE TRAITOR", "الخاين"))}
      <div class="case-intro">${RULES.map(r => `<p>${esc(r)}</p>`).join("")}</div>
      <div class="crime-bottom">${btn(tr("I UNDERSTAND — START", "فهمت — ابدأ"), "rules-continue")}</div>`, tr("RULES", "القواعد"));
  }

  function rolesScreen() {
    const p = game.players[roleIdx];
    if (!roleShown) {
      return paint(`${heading(tr("SECRET ROLES", "الأدوار السرية"), tr(`PLAYER ${roleIdx + 1} OF ${game.players.length}`, `اللاعب ${roleIdx + 1} من ${game.players.length}`))}
        <div class="vote-pass pass-screen"><div class="pass-lock">◈</div><small>${tr("PASS THE DEVICE", "مرّروا الجهاز")}</small><h2>${esc(p.name)}</h2>
        <p>${tr("Everyone else, look away.", "باقي اللاعبين، ابعدوا عيونكم.")}</p>
        <div class="crime-bottom">${btn(tr("I AM READY — SHOW MY ROLE", "أنا جاهز — اعرض دوري"), "show-role")}</div></div>`, tr("ROLE REVEAL", "كشف الأدوار"));
    }
    const mates = p.role === "impostor" ? game.players.filter(x => x.role === "impostor" && x !== p).map(x => x.name) : [];
    paint(`${heading(tr("YOUR ROLE", "دورك"), p.name)}
      <div class="verdict-card"><div class="verdict-seal">${p.role === "impostor" ? "!" : "✓"}</div>
        <small>${tr("SECRET ROLE", "الدور السري")}</small><h2>${esc(ROLE[p.role])}</h2><p>${esc(ROLE_TEXT[p.role])}</p>
        ${mates.length ? `<p><b>${tr("Your fellow impostors:", "خونتك:")}</b> ${esc(mates.join(", "))}</p>` : ""}</div>
      <div class="crime-bottom">${btn(tr("MEMORIZED — HIDE & PASS", "حفظته — اخفيه ومرّر"), "hide-role")}</div>`, tr("PRIVATE ROLE", "دور سري"));
  }

  // ---------- turns ----------
  function turnPassScreen() {
    const p = cur();
    paint(`${heading(tr(`ROUND ${game.round}`, `الجولة ${game.round}`), tr("YOUR TURN", "دورك"), crewTasksLine())}
      <div class="vote-pass pass-screen"><div class="pass-lock">◈</div><small>${tr("PASS THE DEVICE", "مرّروا الجهاز")}</small><h2>${esc(p.name)}</h2>
      <p>${tr("Only this player should see the next screen.", "اللاعب ده بس اللي يشوف الشاشة الجاية.")}</p>
      <div class="crime-bottom">${btn(tr("I AM READY — OPEN MY TURN", "أنا جاهز — افتح دوري"), "open-turn")}</div></div>`, tr(`ROUND ${game.round}`, `الجولة ${game.round}`));
  }

  function turnScreen() {
    const p = cur();
    const o = E.turnOptions(game);
    const here = E.playersIn(game, p.room, p.id).map(x => x.name);
    const body = E.bodyIn(game, p.room);
    const ghost = !p.alive;
    const moves = o.moves.map(k => `<button class="button button-ghost crime-action" data-action="move" data-value="${k}">→ ${esc(roomName(k))}</button>`).join("");
    const taskBtns = o.tasks.map(t => btn(tr(`DO TASK · ${t.kind === "sequence" ? "SEQUENCE" : "SORT"}`, `تاسك · ${t.kind === "sequence" ? "تسلسل" : "ترتيب"}`), "start-task", t.id)).join("");
    const killBtn = o.kill !== null ? btn(tr(`ELIMINATE ${esc(game.players[o.kill].name)}`, `اقتل ${esc(game.players[o.kill].name)}`), "kill", o.kill, "button-danger") : "";
    const reportBtn = o.report ? btn(tr("REPORT THE BODY", "بلّغ عن الجثة"), "report", "", "button-primary") : "";
    const emergBtn = o.emergency ? btn(tr("EMERGENCY MEETING", "اجتماع طوارئ"), "emergency", "", "button-ghost") : "";
    const pct = game.total ? Math.round(game.progress / game.total * 100) : 0;
    paint(`${heading(tr(`ROUND ${game.round}`, `الجولة ${game.round}`), roomName(p.room), crewTasksLine())}
      <div class="taskprog" aria-label="${pct}%"><i style="width:${pct}%"></i></div>
      ${body ? `<div class="body-alert">⚠ ${tr("A BODY IS IN THIS ROOM", "جثة في المكان ده")}</div>` : ""}
      <div class="case-overview"><div class="case-facts">
        <div><small>${tr("YOU", "انت")}</small><strong>${esc(p.name)}${ghost ? tr(" (GHOST)", " (شبح)") : ""}</strong></div>
        <div><small>${tr("IN THIS ROOM", "في الغرفة")}</small><strong>${here.length ? esc(here.join(", ")) : tr("nobody else", "محدش غيرك")}</strong></div>
        <div><small>${tr("BODY HERE", "جثة هنا")}</small><strong>${body ? tr("YES", "أيوه") : tr("no", "لأ")}</strong></div>
      </div></div>
      <p class="case-intro">${tr("Choose one action for this turn.", "اختار حاجة واحدة تعملها في دورك.")}</p>
      <div class="vote-options">${taskBtns}${reportBtn}${killBtn}${emergBtn}</div>
      <h3 class="profile-h">${tr("MOVE", "تحرك")}</h3><div class="vote-options">${moves}</div>
      <div class="crime-bottom">${btn(tr("WAIT", "استنى"), "wait", "", "button-ghost")}</div>`, tr("PRIVATE TURN", "دور سري"));
  }

  // ---------- mini-games ----------
  // Timers: memorize 5s, then 20s for sequence input, 25s for sort. Times scale for tests.
  const MEMO_MS = 5000, SEQ_MS = 20000, SORT_MS = 25000;
  let timer = null;

  function stopTimer() { if (timer) { clearInterval(timer.id); timer = null; } }
  function startTimer(ms, onExpire) {
    stopTimer();
    const total = ms * timeScale;
    const t = { total, end: Date.now() + total, onExpire, lastSec: null, id: null };
    t.id = setInterval(() => tickTimer(t), 100);
    timer = t;
  }
  function tickTimer(t) {
    if (timer !== t) return;
    const left = Math.max(0, t.end - Date.now());
    const bar = root.querySelector("#taskBar");
    if (bar) bar.style.width = (left / t.total * 100) + "%";
    const sec = Math.ceil(left / 1000);
    const label = root.querySelector("#taskSec");
    if (label) label.textContent = sec;
    if (sec !== t.lastSec) {
      if (t.lastSec !== null && task?.phase === "memo") playSound("tick");
      t.lastSec = sec;
    }
    if (left <= 0) { const cb = t.onExpire; stopTimer(); cb(); }
  }

  function newTask(kind) {
    if (kind === "sequence") {
      const seq = Array.from({ length: 4 }, () => SYMBOLS[Math.floor(rng() * SYMBOLS.length)]);
      // The buttons are fixed once per task: every needed symbol is present, plus distractors.
      const extras = SYMBOLS.filter(x => !seq.includes(x)).slice(0, 2);
      const choices = [...new Set([...seq, ...extras])].sort(() => rng() - 0.5);
      return { kind, seq, choices, phase: "memo", input: [], message: "", flash: null };
    }
    const nums = [];
    while (nums.length < 5) { const x = 1 + Math.floor(rng() * 50); if (!nums.includes(x)) nums.push(x); }
    const ordered = [...nums].sort((a, b) => a - b);      // the ONE correct order: smallest first
    const shuffled = [...nums].sort(() => rng() - 0.5);
    return { kind, ordered, shuffled, phase: "sort", next: 0, message: "", flash: null };
  }

  function startTask(id) {
    const t = cur().tasks.find(x => x.id === id);
    task = { id: t.id, ...newTask(t.kind) };
    screen = "task";
    playSound("open");
    if (task.kind === "sequence") startMemo(); else startTimer(SORT_MS, () => timeUp());
    render();
  }

  function startMemo() {
    task.phase = "memo";
    startTimer(MEMO_MS, () => { task.phase = "input"; startTimer(SEQ_MS, () => timeUp()); render(); });
  }

  function timeUp() {
    if (!task) return;
    task.message = tr("Time's up. Start again.", "الوقت خلص. ابدأ من تاني.");
    if (task.kind === "sequence") task.input = []; else task.next = 0;
    task.flash = null;
    playSound("wrong");
    startTimer(task.kind === "sequence" ? SEQ_MS : SORT_MS, () => timeUp());
    render();
  }

  function taskScreen() {
    const t = task;
    const elapsed = timer ? Math.round(timer.total / 1000) : 0;
    const timerBox = `<div class="task-timer"><span id="taskSec">${timer ? Math.ceil((timer.end - Date.now()) / 1000) : ""}</span>
      <div class="task-bar"><i id="taskBar" style="width:100%"></i></div></div>`;
    if (t.kind === "sequence" && t.phase === "memo") {
      return paint(`<div class="task-stage task-memo">
        <div class="task-kicker">${tr("TASK · SEQUENCE", "تاسك · تسلسل")}</div>
        <h1 class="task-title">${tr("MEMORIZE", "احفظ")}</h1>
        <p class="task-sub">${tr("The order is revealed for a few seconds. Lock it in.", "الترتيب بيظهر لثواني. احفظه كويس.")}</p>
        <div class="task-slots">${t.seq.map(x => `<span class="task-slot shown">${x}</span>`).join("")}</div>
        ${timerBox}
        <div class="crime-bottom">${btn(tr("I HAVE IT — HIDE", "حفظته — اخفيه"), "task-hide")}</div>
      </div>`, tr("TASK", "تاسك"));
    }
    if (t.kind === "sequence") {
      const filled = t.seq.map((_, i) => `<span class="task-slot ${i < t.input.length ? "filled" : ""}">${i < t.input.length ? t.input[i] : ""}</span>`).join("");
      return paint(`<div class="task-stage">
        <div class="task-kicker">${tr("TASK · SEQUENCE", "تاسك · تسلسل")}</div>
        <h1 class="task-title">${tr("REPEAT THE ORDER", "أعد الترتيب")}</h1>
        <p class="task-sub ${t.message ? "task-msg" : ""}">${esc(t.message || tr("Tap the symbols in the order you memorized.", "دوس الرموز بالترتيب اللي حفظته."))}</p>
        <div class="task-slots">${filled}</div>
        ${timerBox}
        <div class="task-grid">${t.choices.map(x => `<button class="task-tile ${t.flash?.value === x ? (t.flash.ok ? "tap-ok" : "tap-bad") : ""}" data-action="task-tap" data-value="${x}"><span>${x}</span></button>`).join("")}</div>
        <div class="crime-bottom">${btn(tr("← BACK TO TURN", "← رجوع للدور"), "task-cancel", "", "button-ghost")}</div>
      </div>`, tr("TASK", "تاسك"));
    }
    // sort: tap from smallest to largest
    return paint(`<div class="task-stage">
      <div class="task-kicker">${tr("TASK · SORT", "تاسك · ترتيب")}</div>
      <h1 class="task-title">${tr("SMALLEST → LARGEST", "من الأصغر للأكبر")}</h1>
      <p class="task-sub ${t.message ? "task-msg" : ""}">${esc(t.message || tr(`Tap the numbers in order. ${t.next} of ${t.ordered.length} done.`, `دوس الأرقام بالترتيب. ${t.next} من ${t.ordered.length} اتعملوا.`))}</p>
      ${timerBox}
      <div class="task-grid sort">${t.shuffled.map(n => {
        const done = t.ordered.slice(0, t.next).includes(n);
        const flashed = t.flash && t.flash.value === n ? (t.flash.ok ? " tap-ok" : " tap-bad") : "";
        return `<button class="task-tile${done ? " done" : ""}${flashed}" data-action="task-tap" data-value="${n}"${done ? " disabled" : ""}><span>${n}</span></button>`;
      }).join("")}</div>
      <div class="crime-bottom">${btn(tr("← BACK TO TURN", "← رجوع للدور"), "task-cancel", "", "button-ghost")}</div>
    </div>`, tr("TASK", "تاسك"));
  }

  function taskTap(value) {
    const t = task;
    const v = Number(value);
    if (t.kind === "sequence") {
      const i = t.input.length;
      if (value === t.seq[i]) {
        t.input.push(value); t.message = ""; t.flash = { value, ok: true };
        playSound("tick");
        if (t.input.length === t.seq.length) return completeTask();
      } else {
        t.input = []; t.message = tr("Wrong order. Try again.", "الترتيب غلط. جرّب تاني.");
        t.flash = { value, ok: false }; playSound("wrong");
      }
    } else {
      const expected = t.ordered[t.next];
      if (v === expected) {
        t.next++; t.message = ""; t.flash = { value: v, ok: true };
        playSound("tick");
        if (t.next === t.ordered.length) return completeTask();
      } else {
        t.next = 0; t.message = tr("Wrong number. Start again from the smallest.", "الرقم غلط. ابدأ من الأصغر من تاني.");
        t.flash = { value: v, ok: false }; playSound("wrong");
      }
    }
    render();
    if (task) task.flash = null;   // the flash plays once, on the render that created it
  }

  function completeTask() {
    const id = task.id;
    stopTimer();
    task = null;
    const ok = E.act(game, { type: "task", taskId: id });
    playSound("task");
    lastNote = tr("Task complete. Nice work.", "التاسك خلص. شغل حلو.");
    afterAction(ok);
  }

  // ---------- after an action ----------
  function afterAction(ok) {
    if (!ok) { lastNote = tr("That action is not allowed right now.", "الحركة دي مش مسموحة دلوقتي."); }
    if (game.phase === "over") { screen = "over"; return finish(); }
    if (game.phase === "meeting") { screen = "meeting-alert"; return render(); }
    screen = "turn-done"; render();
  }

  function turnDoneScreen() {
    const p = cur();
    paint(`${heading(tr("TURN OVER", "انتهى دورك"), p.name, lastNote)}
      <div class="crime-bottom">${btn(tr("HIDE & PASS", "اخفيها ومرّر"), "next-turn")}</div>`, tr("PRIVATE", "سري"));
  }

  // ---------- meetings ----------
  function latestReport() { return [...game.events].reverse().find(e => e.type === "reported"); }
  function meetingAlertScreen() {
    const m = game.meeting;
    if (!alarmed) { alarmed = true; playSound("alarm"); }
    const caller = game.players[m.caller];
    const rep = latestReport();
    const body = m.reason === "body" && rep ? `${tr("A body was found in the", "جثة اتلاقت في")} ${roomName(rep.room)}.` : "";
    paint(`<div class="alarm-band">${tr("EMERGENCY", "طوارئ")}</div>${heading(tr("EMERGENCY MEETING", "اجتماع طوارئ"), m.reason === "body" ? tr("BODY REPORTED", "بلاغ عن جثة") : tr("EMERGENCY", "طوارئ"),
      `${caller.name} ${m.reason === "body" ? tr("reported the body.", "بلّغ عن الجثة.") : tr("called the meeting.", "نادى الاجتماع.")} ${body}`)}
      <div class="crime-bottom">${btn(tr("START DISCUSSION →", "ابدأ النقاش ←"), "discuss")}</div>`, tr("MEETING", "اجتماع"));
  }
  function meetingDiscussScreen() {
    const alive = E.alivePlayers(game);
    paint(`${heading(tr("DISCUSS", "اتناقشوا"), tr("TALK IT THROUGH", "اتكلموا"), tr("Who was where? Who is lying? When you are ready, vote in secret.", "مين كان فين؟ مين بيكدب؟ لما تكونوا جاهزين صوّتوا بالسر."))}
      <div class="suspect-grid">${alive.map(p => `<article class="suspect-card"><h3>${esc(p.name)}</h3></article>`).join("")}</div>
      <div class="crime-bottom">${btn(tr("START SECRET VOTE →", "ابدأ التصويت السري ←"), "start-vote")}</div>`, tr("DISCUSS", "نقاش"));
  }
  function votePassScreen() {
    const m = game.meeting;
    const voter = game.players[m.voters[m.vIdx]];
    paint(`${heading(tr("SECRET VOTE", "تصويت سري"), tr(`VOTE ${m.vIdx + 1} OF ${m.voters.length}`, `تصويت ${m.vIdx + 1} من ${m.voters.length}`))}
      <div class="vote-pass pass-screen"><div class="pass-lock">◈</div><small>${tr("PASS THE DEVICE", "مرّروا الجهاز")}</small><h2>${esc(voter.name)}</h2>
      <div class="crime-bottom">${btn(tr("I AM READY TO VOTE — OPEN", "أنا جاهز أصوّت — افتح"), "open-vote")}</div></div>`, tr("VOTE / PASS", "التصويت / مرّر"));
  }
  function voteScreen() {
    const m = game.meeting;
    const voter = game.players[m.voters[m.vIdx]];
    const options = E.alivePlayers(game).filter(p => p.id !== voter.id).map(p => p.id);
    const body = pending === null
      ? `<p>${tr("Who do you want to eject?", "مين عايز تطرد؟")}</p>
         <div class="vote-options">${options.map(i => `<button class="vote-option" data-action="pick" data-value="${i}"><span>${pad(i + 1)}</span><strong>${esc(game.players[i].name)}</strong><i>↗</i></button>`).join("")}
         <button class="vote-option" data-action="pick" data-value="-1"><span>—</span><strong>${tr("SKIP", "تخطي")}</strong><i>↗</i></button></div>`
      : `<p>${tr("Confirm your vote. It cannot be changed.", "أكّد صوتك. بعد كده مش هيتغير.")}</p>
         <div class="confirm-box"><small>${tr("YOUR VOTE", "صوتك")}</small><strong>${pending === -1 ? tr("SKIP", "تخطي") : esc(game.players[pending].name)}</strong></div>
         <div class="crime-bottom"><button class="button button-ghost crime-action" data-action="cancel">${tr("← CHANGE", "غيّر ←")}</button>${btn(tr("CONFIRM ✓", "أكّد ✓"), "confirm")}</div>`;
    paint(`${heading(tr("SECRET VOTE", "تصويت سري"), voter.name)}<div class="vote-pass">${body}</div>`, tr("VOTE / PRIVATE", "التصويت / سري"));
  }
  function meetingResultScreen() {
    const ev = [...game.events].reverse().find(e => e.type === "ejected" || e.type === "no-ejection");
    let title, desc;
    if (ev && ev.type === "ejected") {
      const p = game.players[ev.id];
      title = p.name;
      desc = `${tr("was ejected. Role:", "اتطرد. الدور:")} ${ROLE[p.role]}.`;
    } else { title = tr("NO ONE EJECTED", "محدش اتطرد"); desc = tr("The vote was tied or skipped.", "التصويت اتعادل أو اتخطى."); }
    paint(`${heading(tr("MEETING RESULT", "نتيجة الاجتماع"), title, desc)}
      <div class="crime-bottom">${btn(tr("CONTINUE →", "كمّل ←"), "after-meeting")}</div>`, tr("RESULT", "النتيجة"));
  }

  function overScreen() {
    const crewWon = game.winner === "crew";
    const label = crewWon ? tr("CREW WON", "الطاقم كسب") : tr("IMPOSTORS WON", "الخونة كسبوا");
    const why = {
      tasks: tr("All tasks were completed.", "كل التاسكات خلصت."),
      ejected: tr("Every impostor was ejected.", "كل الخونة اتطردوا."),
      outnumber: tr("The impostors equal the living crew.", "الخونة بقوا يساووا الطاقم الحي."),
      time: tr("The round limit ran out.", "خلص وقت الجولات.")
    }[game.winReason];
    const winners = game.players.filter(p => (crewWon ? p.role === "crew" : p.role === "impostor"));
    const scores = game.players.map(p => ({ name: p.name, points: winners.includes(p) ? POINTS_WIN : 0, correct: winners.includes(p) }));
    const total = scores.reduce((s, x) => s + x.points, 0);
    if (!finished) {
      finished = true;
      playSound(crewWon ? "win" : "fail");
      onFinish?.({ game: TRAITOR_ID, date: new Date().toISOString(), players: [...names], solved: crewWon,
        culprit: null, verdict: label, outcome: label, points: total,
        scores: scores.map(x => ({ name: x.name, points: x.points, correct: x.correct })) });
    }
    paint(`${heading(tr("GAME OVER", "انتهت اللعبة"), label, why)}
      <div class="score-card"><table class="score-table"><thead><tr><th>${tr("PLAYER", "اللاعب")}</th><th>${tr("ROLE", "الدور")}</th><th>${tr("STATUS", "الحالة")}</th><th>${tr("POINTS", "النقاط")}</th></tr></thead>
        <tbody>${game.players.map((p, i) => `<tr><td>${esc(p.name)}</td><td>${esc(ROLE[p.role])}</td><td>${p.ejected ? tr("Ejected", "اتطرد") : p.alive ? tr("Alive", "عايش") : tr("Eliminated", "اتقتل")}</td><td><b>${scores[i].points}</b></td></tr>`).join("")}</tbody></table></div>
      <div class="crime-bottom">${btn(tr("PLAY AGAIN ↻", "العبوا تاني ↻"), "restart")}${btn(tr("BACK TO LOBBY", "العودة للّوبي"), "exit", "", "button-ghost")}</div>`, tr("GAME OVER", "انتهت اللعبة"));
  }
  function finish() { stopTimer(); render(); }

  // ---------- actions ----------
  function act(action, value) {
    if (action === "exit") { stopTimer(); root.hidden = true; root.innerHTML = ""; onExit?.(); return; }
    if (action === "rules-continue") { screen = "roles"; roleIdx = 0; roleShown = false; return render(); }
    if (action === "show-role") { roleShown = true; return render(); }
    if (action === "hide-role") { roleIdx++; roleShown = false; if (roleIdx >= game.players.length) { screen = "turn-pass"; } return render(); }
    if (action === "open-turn") { screen = "turn"; playSound("open"); return render(); }
    if (action === "move") { const ok = E.act(game, { type: "move", to: value }); lastNote = tr(`You moved to ${roomName(value)}.`, `اتحركت لـ ${roomName(value)}.`); return afterAction(ok); }
    if (action === "wait") { const ok = E.act(game, { type: "wait" }); lastNote = tr("You waited.", "استنّيت."); return afterAction(ok); }
    if (action === "report") { const ok = E.act(game, { type: "report" }); return afterAction(ok); }
    if (action === "emergency") { const ok = E.act(game, { type: "emergency" }); return afterAction(ok); }
    if (action === "kill") {
      const victim = game.players[Number(value)];
      const ok = E.act(game, { type: "kill", target: Number(value) });
      lastNote = tr(`You eliminated ${victim.name}.`, `قتلت ${victim.name}.`);
      playSound("kill");
      return afterAction(ok);
    }
    if (action === "start-task") return startTask(value);
    if (action === "task-hide") { if (task?.phase === "memo") { stopTimer(); task.phase = "input"; startTimer(SEQ_MS, () => timeUp()); } return render(); }
    if (action === "task-tap") return taskTap(value);
    if (action === "task-cancel") { stopTimer(); task = null; screen = "turn"; return render(); }
    if (action === "next-turn") { screen = "turn-pass"; return render(); }
    if (action === "discuss") { screen = "meeting-discuss"; alarmed = false; return render(); }
    if (action === "start-vote") { E.act(game, { type: "meeting-start-vote" }); screen = "vote-pass"; pending = null; return render(); }
    if (action === "open-vote") { screen = "vote"; pending = null; playSound("open"); return render(); }
    if (action === "pick") { pending = Number(value); playSound("select"); return render(); }
    if (action === "cancel") { pending = null; return render(); }
    if (action === "confirm") {
      const v = pending; pending = null;
      E.act(game, { type: "meeting-vote", target: v });
      playSound("select");
      if (game.phase === "meeting") { screen = "vote-pass"; return render(); }
      // votes finished: the meeting resolved inside the engine
      screen = game.phase === "over" ? "over" : "meeting-result";
      if (screen === "over") return finish();
      return render();
    }
    if (action === "after-meeting") {
      if (game.phase === "over") { screen = "over"; return finish(); }
      screen = "turn-pass"; return render();
    }
    if (action === "restart") { startGame(); return; }
  }

  function startGame() {
    stopTimer(); alarmed = false;
    game = E.createGame({ names, rng });
    finished = false; screen = "rules"; roleIdx = 0; roleShown = false; task = null; pending = null; lastNote = "";
    render();
  }

  startGame();
  return {
    getGame: () => game,
    getTask: () => task,          // for tests: the current mini-game's answer key
    getTimer: () => timer,
    refresh() { render(); }
  };
}
