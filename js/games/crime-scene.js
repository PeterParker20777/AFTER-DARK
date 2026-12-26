// AFTER DARK — CRIME SCENE: THE LAST TOAST
// Pass & Play murder mystery. Logic: briefing -> evidence -> statements ->
// private accusation per player (with a "pass the device" screen) -> verdict + scoring.
import { playSound } from "../audio.js";
import { generateCase } from "./crime-generator.js";

export const CRIME_SCENE_ID = "crime-scene";
const POINTS_CORRECT_VOTE = 100; // each detective who names the real culprit
const POINTS_GROUP_BONUS = 50;   // extra for everyone when the group verdict is correct

export function startCrimeScene({ root, players, lang, onExit, onFinish, rng = Math.random }) {
  const ar = lang === "ar";
  const newCase = () => generateCase({ lang: ar ? "ar" : "en", rng });
  let data = newCase();
  let culpritIndex = data.culpritIndex;

  const tr = (en, arabic) => (ar ? arabic : en);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const button = (label, action, value = "", cls = "button-primary") =>
    `<button class="button ${cls} crime-action" data-action="${action}" data-value="${value}">${label}</button>`;

  let phase = "briefing";
  let evidenceIndex = 0, statementIndex = 0, voterIndex = 0;
  let pendingChoice = null;          // suspect index chosen, waiting for confirmation
  let votes = [];                    // [{ name, choice }]
  let finished = false;
  let view = null;                   // function that renders the current screen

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
      ${content}
      <footer class="crime-footer"><span>AFTER DARK / CRIME SCENE</span><span>${tr("TRUST NO ONE. SURVIVE TOGETHER.", "متثقش في حد. انجوا سوا.")}</span></footer>
    </div>`;
    root.querySelectorAll("[data-action]").forEach(el =>
      el.addEventListener("click", () => act(el.dataset.action, el.dataset.value)));
    root.querySelector(".crime-back")?.focus({ preventScroll: true });
  }

  function show(fn) { view = fn; fn(); }

  function heading(eyebrow, title, desc = "") {
    return `<div class="crime-heading"><div class="crime-eyebrow">${esc(eyebrow)}</div><h1>${esc(title)}</h1>${desc ? `<p>${esc(desc)}</p>` : ""}</div>`;
  }

  function progress() {
    const step2 = phase === "evidence" || phase === "statements";
    const step3 = phase === "pass" || phase === "vote" || phase === "result";
    return `<div class="crime-progress">
      <span class="${phase === "briefing" ? "active" : ""}">01 ${tr("BRIEFING", "القضية")}</span><i></i>
      <span class="${step2 ? "active" : ""}">02 ${tr("EVIDENCE", "الأدلة")}</span><i></i>
      <span class="${step3 ? "active" : ""}">03 ${tr("VERDICT", "الحكم")}</span></div>`;
  }

  // ---------- Screens ----------
  function renderBriefing() {
    phase = "briefing";
    paint(`<main class="crime-main">${progress()}
      ${heading(tr("A DEATH IN THE MANOR", "جريمة في القصر"), data.title, tr("Read the case carefully. Every detail matters.", "اقروا تفاصيل القضية كويس. كل تفصيلة ممكن تفرق."))}
      <div class="case-overview">
        <div class="case-photo"><span>CLASSIFIED</span><strong>${esc(data.time.split(" ")[0])}</strong><small>${esc(data.location)}</small></div>
        <div class="case-facts">
          <div><small>${tr("VICTIM", "الضحية")}</small><strong>${esc(data.victim)}</strong></div>
          <div><small>${tr("TIME OF INCIDENT", "وقت الحادثة")}</small><strong>${esc(data.time)}</strong></div>
          <div><small>${tr("INVESTIGATORS", "المحققين")}</small><strong>${players.length} ${tr("DETECTIVES", "محققين")}</strong></div>
        </div>
      </div>
      <p class="case-intro">${esc(data.intro)}</p>
      <div class="suspect-grid">${data.suspects.map((s, i) => `<article class="suspect-card"><span>0${i + 1} / ${tr("SUSPECT", "مشتبه فيه")}</span><h3>${esc(s.name)}</h3><small>${esc(s.role)}</small><p>${esc(s.motive)}</p></article>`).join("")}</div>
      <div class="crime-bottom">${button(tr("START INVESTIGATION →", "ابدأ التحقيق ←"), "evidence")}</div>
    </main>`, tr("CASE FILE / 001", "ملف القضية / 001"));
  }

  function renderEvidence() {
    phase = "evidence";
    const clue = data.evidence[evidenceIndex];
    const last = evidenceIndex === data.evidence.length - 1;
    paint(`<main class="crime-main">${progress()}
      ${heading(tr(`EVIDENCE ${pad(evidenceIndex + 1)} / ${pad(data.evidence.length)}`, `الدليل ${pad(evidenceIndex + 1)} / ${pad(data.evidence.length)}`), tr("PIECES OF THE TRUTH", "قطع من الحقيقة"), tr("Discuss what this clue means before moving on.", "اتناقشوا في معنى الدليل قبل ما تكملوا."))}
      <div class="evidence-card"><div class="evidence-stamp">${tr("EVIDENCE", "دليل")} ${pad(evidenceIndex + 1)}</div><div class="evidence-icon">⌕</div><h2>${esc(clue.title)}</h2><p>${esc(clue.body)}</p></div>
      <div class="evidence-dots">${data.evidence.map((_, i) => `<span class="${i <= evidenceIndex ? "filled" : ""}"></span>`).join("")}</div>
      <div class="crime-bottom crime-between">
        <button class="button button-ghost" data-action="prev-clue" ${evidenceIndex === 0 ? "disabled" : ""}>${tr("← PREVIOUS", "السابق ←")}</button>
        ${button(last ? tr("HEAR THE STATEMENTS →", "اسمعوا الشهادات ←") : tr("NEXT EVIDENCE →", "الدليل التالي ←"), "next-clue")}
      </div></main>`, tr("INVESTIGATION / EVIDENCE", "تحقيق / أدلة"));
  }

  function renderStatements() {
    phase = "statements";
    const suspect = data.suspects[statementIndex];
    const last = statementIndex === data.suspects.length - 1;
    const initials = suspect.name.split(" ").filter(w => !w.endsWith(".")).map(x => x[0]).join("").slice(0, 2);
    paint(`<main class="crime-main">${progress()}
      ${heading(tr("FOUR STORIES. ONE LIE.", "أربع روايات. كذبة واحدة."), tr("WITNESS STATEMENTS", "شهادات المشتبه فيهم"), tr("Listen to each account. Look for details that do not fit.", "اسمعوا كل رواية وركزوا في التفاصيل المتناقضة."))}
      <div class="statement-card">
        <span class="statement-number">${pad(statementIndex + 1)} / ${pad(data.suspects.length)}</span>
        <div class="statement-portrait">${esc(initials)}</div>
        <h2>${esc(suspect.name)}</h2><small>${esc(suspect.role)}</small>
        <blockquote>${esc(data.statements[statementIndex])}</blockquote>
        <div class="alibi-box"><small>${tr("CLAIMED ALIBI", "الحجة اللي بيقولها")}</small><p>${esc(suspect.alibi)}</p></div>
      </div>
      <div class="crime-bottom crime-between">
        <button class="button button-ghost" data-action="prev-statement" ${statementIndex === 0 ? "disabled" : ""}>${tr("← PREVIOUS", "السابق ←")}</button>
        ${button(last ? tr("MOVE TO ACCUSATION →", "ابدأوا الاتهام ←") : tr("NEXT STATEMENT →", "الشهادة التالية ←"), "next-statement")}
      </div></main>`, tr("INVESTIGATION / TESTIMONIES", "تحقيق / شهادات"));
  }

  // Privacy screen shown before each detective's private vote.
  function renderPass() {
    phase = "pass";
    if (voterIndex >= players.length) return show(renderResult);
    const name = players[voterIndex];
    paint(`<main class="crime-main">${progress()}
      ${heading(tr("PRIVATE ACCUSATION", "الاتهام السري"), tr(`DETECTIVE ${voterIndex + 1} OF ${players.length}`, `المحقق ${voterIndex + 1} من ${players.length}`), tr("Everyone else, look away from the screen.", "باقي اللاعبين، ابعدوا عيونكم عن الشاشة."))}
      <div class="vote-pass pass-screen">
        <div class="pass-lock">◈</div>
        <small>${tr("PASS THE DEVICE", "مرّروا الجهاز")}</small>
        <h2>${esc(name)}</h2>
        <p>${tr("Only this detective should see the next screen.", "المحقق ده بس اللي يشوف الشاشة الجاية.")}</p>
        <div class="crime-bottom">${button(tr(`I AM ${esc(name.toUpperCase())} — OPEN MY VOTE`, `أنا ${esc(name)} — افتح تصويتي`), "open-vote")}</div>
      </div></main>`, tr("FINAL VOTE / PASS DEVICE", "التصويت النهائي / مرّر الجهاز"));
  }

  function renderVote() {
    phase = "vote";
    const name = players[voterIndex];
    const confirming = pendingChoice !== null;
    const body = confirming
      ? `<p>${tr("Confirm your accusation. Once confirmed, your vote is locked.", "أكدوا اختياركم. بعد التأكيد الصوت بيتقفل.")}</p>
         <div class="confirm-box"><small>${tr("YOUR ACCUSATION", "اتهامك")}</small><strong>${esc(data.suspects[pendingChoice].name)}</strong></div>
         <div class="crime-bottom">
           <button class="button button-ghost crime-action" data-action="cancel-choice">${tr("← CHANGE", "غيّر ←")}</button>
           ${button(tr("CONFIRM VOTE ✓", "أكّد الصوت ✓"), "confirm-vote")}
         </div>`
      : `<p>${tr("Choose who you believe is responsible.", "اختار الشخص اللي شايف إنه المسؤول عن الجريمة.")}</p>
         <div class="vote-options">${data.suspects.map((s, i) => `<button class="vote-option" data-action="select-vote" data-value="${i}"><span>0${i + 1}</span><strong>${esc(s.name)}</strong><i>↗</i></button>`).join("")}</div>`;
    paint(`<main class="crime-main">${progress()}
      ${heading(tr("THE FINAL ACCUSATION", "الاتهام الأخير"), tr(`DETECTIVE ${voterIndex + 1} OF ${players.length}`, `المحقق ${voterIndex + 1} من ${players.length}`))}
      <div class="vote-pass"><div class="pass-lock">◈</div><small>${tr("PRIVATE VOTE", "تصويت سري")}</small><h2>${esc(name)}</h2>${body}</div>
      </main>`, tr("FINAL VOTE / PRIVATE", "التصويت النهائي / سري"));
  }

  function tally() {
    return data.suspects.map((s, i) => ({ name: s.name, index: i, count: votes.filter(v => v.choice === i).length }));
  }

  // Core scoring: plurality verdict, ties mean "no consensus" (no group bonus).
  function computeResult() {
    const counts = tally();
    const max = Math.max(...counts.map(c => c.count));
    const leaders = counts.filter(c => c.count === max);
    const tie = leaders.length > 1;
    const verdictIndex = tie ? null : leaders[0].index;
    const solved = verdictIndex === culpritIndex;
    const scores = votes.map(v => {
      const correct = v.choice === culpritIndex;
      const points = (correct ? POINTS_CORRECT_VOTE : 0) + (solved ? POINTS_GROUP_BONUS : 0);
      return { name: v.name, choice: v.choice, correct, points };
    });
    return { counts, tie, verdictIndex, solved, scores, total: scores.reduce((s, x) => s + x.points, 0) };
  }

  function renderResult() {
    phase = "result";
    const r = computeResult();
    const verdictName = r.tie ? null : data.suspects[r.verdictIndex].name;
    const ranked = [...r.scores].sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
    if (!finished) {
      finished = true;
      playSound(r.solved ? "win" : "fail");
      onFinish?.({
        game: CRIME_SCENE_ID,
        date: new Date().toISOString(),
        players: [...players],
        solved: r.solved,
        culprit: data.solution,
        verdict: verdictName,
        points: r.total,
        scores: ranked.map(x => ({ name: x.name, points: x.points, correct: x.correct }))
      });
    }
    const verdictTitle = r.tie ? tr("NO CONSENSUS", "مفيش اتفاق") : esc(verdictName);
    paint(`<main class="crime-main">
      ${heading(tr("CASE CLOSED", "إغلاق القضية"), tr("THE TRUTH IS OUT.", "الحقيقة ظهرت."), tr("The votes are in. Here is what really happened.", "التصويت انتهى. وده اللي حصل فعلًا."))}
      <div class="verdict-card">
        <div class="verdict-seal">${r.tie ? "?" : r.solved ? "✓" : "!"}</div>
        <small>${tr("THE GROUP ACCUSED", "اختيار المجموعة")}</small>
        <h2>${verdictTitle}</h2>
        <p>${r.tie ? tr("The group could not agree on one suspect. No group bonus.", "المجموعة متفقتش على مشتبه واحد. مفيش مكافأة جماعية.") : `${r.counts[r.verdictIndex].count} / ${players.length} ${tr("votes", "صوت")}`}</p>
        <div class="vote-bars">${r.counts.map(x => `<div class="vote-bar-row"><span>${esc(x.name)}</span><div><i style="width:${players.length ? (x.count / players.length) * 100 : 0}%"></i></div><b>${x.count}</b></div>`).join("")}</div>
      </div>
      <div class="score-card">
        <div class="crime-eyebrow">${tr("DETECTIVE SCORES", "نقاط المحققين")}</div>
        <table class="score-table">
          <thead><tr><th>${tr("DETECTIVE", "المحقق")}</th><th>${tr("ACCUSED", "اتهم")}</th><th>${tr("RESULT", "النتيجة")}</th><th>${tr("POINTS", "النقاط")}</th></tr></thead>
          <tbody>${ranked.map(x => `<tr><td>${esc(x.name)}</td><td>${esc(data.suspects[x.choice].name)}</td><td class="${x.correct ? "result-correct" : "result-wrong"}">${x.correct ? "✓" : "✗"}</td><td><b>${x.points}</b></td></tr>`).join("")}</tbody>
        </table>
        <p class="score-note">${tr(`Correct accusation: +${POINTS_CORRECT_VOTE}. Group solved it: +${POINTS_GROUP_BONUS} each.`, `اتهام صح: +${POINTS_CORRECT_VOTE}. المجموعة حلت القضية: +${POINTS_GROUP_BONUS} لكل واحد.`)}</p>
      </div>
      <div class="solution-card">
        <div class="crime-eyebrow">${tr("THE ACTUAL CULPRIT", "الجاني الحقيقي")}</div>
        <h2>${esc(data.solution)}</h2>
        <p>${esc(data.explanation)}</p>
        <strong class="${r.solved ? "result-correct" : "result-wrong"}">${r.solved ? tr("CASE SOLVED — WELL DONE", "القضية اتحلت — برافو عليكم") : tr("THE CULPRIT GOT AWAY", "الجاني قدر يفلت منكم")}</strong>
      </div>
      <div class="crime-bottom">
        ${button(tr("PLAY AGAIN ↻", "العبوا تاني ↻"), "restart")}
        ${button(tr("BACK TO LOBBY", "العودة للّوبي"), "exit", "", "button-ghost")}
      </div>
    </main>`, tr("CASE FILE / DECLASSIFIED", "ملف القضية / مرفوع السرية"));
  }

  function pad(n) { return String(n).padStart(2, "0"); }

  function act(action, value) {
    switch (action) {
      case "exit":
        root.hidden = true; root.innerHTML = ""; view = null;
        onExit?.();
        return;
      case "evidence": evidenceIndex = 0; return show(renderEvidence);
      case "next-clue":
        if (evidenceIndex < data.evidence.length - 1) { evidenceIndex++; playSound("click"); return show(renderEvidence); }
        statementIndex = 0; playSound("reveal"); return show(renderStatements);
      case "prev-clue": evidenceIndex = Math.max(0, evidenceIndex - 1); return show(renderEvidence);
      case "next-statement":
        if (statementIndex < data.suspects.length - 1) { statementIndex++; playSound("click"); return show(renderStatements); }
        voterIndex = 0; votes = []; pendingChoice = null; playSound("open"); return show(renderPass);
      case "prev-statement": statementIndex = Math.max(0, statementIndex - 1); return show(renderStatements);
      case "open-vote": pendingChoice = null; playSound("open"); return show(renderVote);
      case "select-vote": pendingChoice = Number(value); playSound("select"); return show(renderVote);
      case "cancel-choice": pendingChoice = null; return show(renderVote);
      case "confirm-vote":
        votes.push({ name: players[voterIndex], choice: pendingChoice });
        pendingChoice = null; voterIndex++;
        playSound("select");
        return show(renderPass);
      case "restart":
        data = newCase(); culpritIndex = data.culpritIndex;
        evidenceIndex = statementIndex = voterIndex = 0; votes = []; pendingChoice = null; finished = false;
        return show(renderBriefing);
    }
  }

  show(renderBriefing);
  return {
    // Re-render on demand (kept for future language switching while a game is open).
    refresh() { view?.(); },
    getCase() { return data; }
  };
}
