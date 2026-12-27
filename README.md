# AFTER DARK — V1.6

A bilingual (Arabic / English) cinematic party-games website for GitHub Pages.

## Games status
| Game | Status |
|---|---|
| CRIME SCENE: THE LAST TOAST | Playable end-to-end (Pass & Play) |
| THE TRAITOR | Playable end-to-end (Pass & Play) |
| UNDERCOVER, ESCAPE ROOM, THE UNKNOWN, LAST SURVIVOR, THE FINAL CHALLENGE, DOUBLE AGENT | IN DEVELOPMENT — shown honestly, not playable |

## CRIME SCENE — how it plays
1. Enter 4–8 unique player names and press START GAME (or tap the card).
2. Read the briefing, go through 6 evidence cards, then the 4 witness statements.
3. Each detective gets a **pass-the-device screen**, then votes privately. A vote needs a **confirmation** before it is locked.
4. The verdict is the **plurality** vote. A tie is reported as **NO CONSENSUS** (never a random winner).
5. Scoring: a correct accusation = 100 points. If the group's verdict is correct, everyone gets +50.
6. The match is saved to the local profile (history, wins, streaks).

The culprit is fixed in the case data (`data.solution`), and the clues are written to be consistent with it.

## What changed in V1.4
- **Sound works**: synthesized sound effects (Web Audio, no files). Global toggle, saved preference, icon restored correctly after reload, audio starts only after a user gesture.
- **Service worker is network-first**: new deployments reach users immediately; cache is only an offline fallback. Old caches are removed on activate.
- **CRIME SCENE**: pass-the-device screens, confirmed votes, tie handling, scoring, and a case whose clues agree with the solution (the garden footprints and the silver tray now support the answer instead of leaving loose ends).
- **Profile** shows real data: games played, solved/lost, win streak, best streak, XP/level, saved crew, and match history. Empty states are explicit.
- **Game cards** are keyboard accessible (Tab + Enter/Space).
- **Logo** file reduced from 2.3 MB to 1.1 MB (proportions and transparency kept).
- **Manifest** icon purpose corrected to `any`.
- Multi-line modal text now renders correctly.

## Publish on GitHub Pages
1. Upload the **contents** of this folder to the repository root (`index.html` must be at root).
2. Settings → Pages → Deploy from a branch → `main` → `/(root)` → Save.
3. Open the HTTPS URL. After an update, hard-refresh once (Ctrl+F5); the new service worker then takes over.

## Testing
Logic tests were run with jsdom: the full CRIME SCENE flow (4 scenarios including tie and wrong majority), escaping of hostile names, and the app shell (language, sound, profile, cards, keyboard, Escape, match saving). Visual layout and RTL should still be checked by eye on a real phone and desktop browser.

## Known limitations (planned for later phases)
- Only CRIME SCENE is playable. The other seven games need their own modules.
- Private per-player clues (the spec's optional "private information") are not included in CRIME SCENE yet.
- Ambient suspense music is not included; only short sound effects.
- Online multiplayer requires a separate backend (not possible on GitHub Pages alone).
- Translations for CRIME SCENE content are inline in its module; the shell strings are in `js/i18n.js`.

## V1.5 — Troubleshooting
- **Nothing responds / no sound / no language switch:** the page now shows a red box explaining the cause. Press *Reset & reload* to clear the old cached version.
- **Opened by double-clicking index.html:** browsers block game scripts from local files. Use GitHub Pages or run `python3 -m http.server 8000` and open `http://localhost:8000`.
- **Manual reset (Chrome):** DevTools → Application → Service Workers → Unregister, then Application → Storage → Clear site data, then reload.


## V1.6 — Opens by double-clicking (no server needed)
- The game now loads `js/bundle.js`, a single classic script, so **double-clicking `index.html` works** in Chrome, Edge and Firefox.
- The source code is still split into modules in `js/` (app.js, storage.js, audio.js, i18n.js, games/…).
- **After editing any file in `js/`, run `python3 build.py`** to regenerate `js/bundle.js`. Commit both the source and the bundle.
- Tested by loading the real `index.html` from a `file://` URL: app start, language, sound, and a full CRIME SCENE game.
- Local saving (profile, match history) works in Chrome and Firefox when opened from a file.


## V1.7 — Procedural CRIME SCENE cases
- Every new game (and every "Play again") generates a **new case**: victim, house, four suspects with roles and motives, the culprit, the poison and its hiding place, witnesses, timeline, eight evidence cards, statements, and the explanation.
- Generator: `js/games/crime-generator.js`. It builds hidden facts first, then writes clues that prove them, so each case is solvable:
  - Each innocent suspect has a witness confirming an alibi somewhere else.
  - The culprit's stated alibi is false and contradicted by wet footprints.
  - The poison found in the culprit's hiding place matches a stain on the victim's glass.
  - The glass was handled after it was poured, by someone at the table.
- Works in English and Arabic. The generator takes an optional seeded `rng`, so a case can be reproduced in tests.
- Tests: `gen.test.mjs` checks 800 generated cases (400 per language) against these rules.
- After editing any file in `js/`, run `python3 build.py`.


## V1.8 — THE TRAITOR is playable
**Setup:** 4–8 players, each gets a secret role on their own private screen (Loyal, Traitor, or Watcher). 4–5 players have 1 traitor; 6–8 have 2. A Watcher exists from 5 players up. Traitors see their fellow traitors.

**Each round:**
1. **Night:** traitors choose one crew member to eliminate (privately; ties are broken at random). The Watcher checks one player's allegiance (private result).
2. **Dawn:** the victim is eliminated and their role is revealed.
3. **Day:** discussion, then a secret vote. The most-voted player is eliminated and their role revealed. A tie eliminates nobody.

**Events:** from round 2, about 45% of rounds get one event: *Blackout* (the Watcher cannot act that night) or *Hidden role* (the day's eliminated player's role stays secret).

**Win:** the crew wins when no traitors are alive. The traitors win when they equal or outnumber the living crew. Winners get 100 points each.

**Procedural:** roles, traitor count, watcher, and events are generated per game. The game's outcome is saved to the profile with its own label (CREW WON / TRAITORS WON).

**Tests:** role and rule checks, plus 250 full games played through the real UI by a bot. Every game ends with a winner, and points and match records match the result.


## V1.9 — THE TRAITOR: anonymous night and in-game rules
**Privacy at night.** Night is run by calls, not by names. "Traitors, open your eyes" and "Watcher, open your eyes" never print a player's name, and the device goes only to the group making the call. Traitors agree on one victim together, so there is no per-traitor screen. The Watcher is called every night in 5+ player games, even when the watcher is dead, so the table cannot tell whether a watcher exists.

**Night 1 has no kill.** The traitors are not called on the first night.

**Rules on screen.** Every game opens with a HOW TO PLAY screen that explains the phases, the win conditions and the events.

**Day votes** run in a new shuffled order each round.

**Tests.** The test bot checks 2630 night-call screens for player names, and none show one. 250 full games end with a winner. Team balance was measured with a random-play bot (about 82% traitor wins with random crew and no first-night kill). That is not a substitute for real play, so balance must be checked with real groups.


## V2.0 — THE TRAITOR is now an Among Us–style game (Pass & Play)
Online play is removed for now; everything runs on one device.

**The map.** 8 rooms connected by corridors: Hall, Kitchen, Library, Conservatory, Garage, Lab, Dining Room, Terrace.

**Roles.** 1 impostor for 4–6 players, 2 for 7–8. Everyone else is crew.

**Tasks.** Each crew member has 3 tasks in random rooms. Tasks are mini-games: memorize a sequence of symbols and repeat it, or tap numbers from smallest to largest. Wrong taps reset the attempt.

**Impostor.** Each impostor also gets 3 fake tasks. They look and play the same as real tasks, but never count. The impostor can kill only when alone with one crew member, and then waits 2 of their own turns (cooldown). Any other living player in the room is a witness.

**Turns.** On each turn the player takes one action: move to a connected room, do a task in the room, report a body, call an emergency meeting (once per player), kill (impostor), or wait. The device passes between turns. Each player sees only their own room, the people in it, and their own tasks.

**Meetings.** A report or an emergency meeting starts a discussion. Then everyone votes in secret, in a shuffled order, with a skip option. The most-voted player is ejected and their role is revealed. A tie or a skip-majority ejects nobody. Bodies are cleared after a meeting.

**Win.** The crew wins when all crew tasks are done, or every impostor is ejected. The impostors win when they equal the living crew, or when the round limit (30) runs out.

**Tests.**
- Engine: map consistency, kill rules, cooldowns, witnesses, meeting resolution, fake tasks never count, and 1000 bot games that all end with a winner.
- UI: a bot plays through the real screens (120 games). It checks that every pass screen names the right player, and that each turn screen shows only the room's real occupants and the player's own task buttons.

**Balance.** The engine bot gives about 50/50 (crew 495, impostors 505). The UI bot, which kills at every chance, gives the impostors about 87%. Bots are not people, so balance must be checked by playing with a real group.

**Build.** Run `python3 build.py` after editing `js/`. It bundles `traitor-engine.js`, `traitor.js`, and the rest into `js/bundle.js`.


## V2.1 — Task fixes and more tension
**Number sort fixed.** The game used to check taps against the random display order, so tapping smallest-first was rejected. The one correct order is now smallest to largest.

**Sequence layout fixed.** The four symbols get their own tiles, instead of being squeezed into a fixed-size circle.

**Timers.** Memorize takes 5 seconds, then the input has 20 seconds (sequence) or 25 seconds (sort). If time runs out, the attempt resets with a message. The timer stops when you leave the task.

**Feedback.** A correct tap flashes green, a wrong one shakes red. The sequence and sort tiles are bigger and easier to read on a phone.

**Tension.** Alarm sound and banner at emergency meetings. A kill sound. A task-complete chime. Tick sounds during memorize. A red pulse when a body is in your room. A progress bar for the crew's tasks.

**Tests.** Sort order is checked against the smallest-first rule, and timers are checked for expiry, auto-hide, and cleanup. Rule-level tests were updated to match.

**Not yet checked on a real screen.** The layout was verified in a DOM test, not in a browser on a phone. Please confirm the sequence tiles and timers look right.

## V2.2 — Button fixes
- **ELIMINATE (kill) button** used a `button-danger` class that had no style, so it showed as the browser's default white button. It now has a red style.
- **Buttons without a variant** get a dark surface instead of the browser default.
- **+ ADD PLAYER** and the **×** remove buttons now have an explicit border and hover state.


## V2.3 — Team progression
- **Unlocks.** THE TRAITOR is locked until the team earns **400 points from CRIME SCENE**. Locked cards show a lock and progress (for example "🔒 120 / 400"). Tapping one explains what is missing.
- **Levels.** Each card shows its level: CRIME SCENE is LEVEL 1, THE TRAITOR is LEVEL 2.
- **Profile.** Shows team points, the unlocked games, and a per-player table with each player's points per game and total.
- **Points** are the sum of every player's points in that game's matches.
