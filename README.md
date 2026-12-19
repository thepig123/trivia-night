# TRIVIA NIGHT — playable MVP

This implements the "thin end-to-end slice" from your design doc's Development
Plan (Phase 1): create a room, join teams, activate a question, buzz,
adjudicate, award points, choose a route, activate the next question — all
server-authoritative, exactly as section 8 specifies.

```
trivia-night/
  server/   Node + TypeScript WebSocket server — the single source of truth
  web/      React app — team controller (phones) + host admin panel (laptop)
  godot-prototype-not-in-use/  Archived Godot 4 TV prototype
```

## Quick start from the repository root

Use Node.js **22.12+** (Node 24 is supported) and npm **10+**.
The server imports question data using JSON import attributes, so older
Node versions are not supported by this setup.

```sh
npm install
npm run start
```

One install sets up the `server` and `web` npm workspaces. Start runs both
development servers together; Ctrl+C stops both. Open
`http://localhost:5173/host` for the host panel and
`http://localhost:5173/join` for teams. The WebSocket server uses port 8080.
The Godot TV client still runs separately (see below).

| Root command | Purpose |
|---|---|
| `npm start` / `npm run start` | Start both apps in development mode |
| `npm run dev` | Same as start, with automatic reload on edits |
| `npm run dev:lan` | Expose the web app for phones on the same network |
| `npm run build` | Compile the server and build the web app |
| `npm test` | Run the server game-engine tests |
| `npm run start:server` | Run the compiled server after building |
| `npm run start:built` | Run the compiled server and preview the built web app on port 4173 |

`start:built` is for local verification; Vite preview is not a production
hosting server. For phone play, run `npm run dev:lan` and open
`http://YOUR-LAPTOP-IP:5173/join` on each phone. By default, the web app
connects to port 8080 on the same hostname you opened in the browser.
If the backend uses a different host or port, set `VITE_WS_URL` in `web/.env`.
Allow ports 5173 and 8080 through the host computer's firewall if needed.
Changing the server's `PORT` also requires updating `VITE_WS_URL`.

Commit the root `package-lock.json`; use `npm ci` for reproducible installs.

## 1. Run the server separately (optional)

```
cd server
npm install
npm run dev
```

Starts a WebSocket server on `ws://localhost:8080`. Practice rooms start fresh on server startup. **Spillkveld** rooms save automatically and recover after a restart, regardless of environment flags. Old practice host/team/TV
sessions are cleared automatically when they reconnect, and the next created
room gets a fresh randomized map and unused question pool from the active pack.
The question bank, uploaded media and evening packs remain saved. A browser
refresh while the server is still running can still reconnect to that game.

Legacy override: set `RESUME_ROOMS=true` to also save/restore practice rooms atomically
in `server/runtime/rooms.json`, including scores, question usage, Final state,
reconnect tokens and Undo history. Recovered games pause until the host resumes.

## 2. Run the web app (team controllers + host panel)

```
cd web
npm install
npm run dev
```

Opens at `http://localhost:5173`.

- `/host` — create a room, run the private admin panel (question text,
  answer, Correct/Wrong, score adjustments, event log).
- `/join` — the team-facing join screen and buzzer, meant to be opened on
  phones. On a real event, put this URL + the room code on a slide or sign.

For phones, use the root `npm run dev:lan` command described above.

## 3. Run the React TV client

Open `http://localhost:5173/tv`, enter the room code shown in the host panel,
and use the browser's fullscreen mode on the shared TV/projector.

The TV route is a pure renderer: it draws whatever `state:public` snapshot
the server sends (scores, route map, active category/tier, buzz status) and
never computes anything itself, per your doc's authoritative-state
principle. Everything is built at runtime from `scripts/Main.gd` — there's
It reuses the same `RouteMap` React component as the team controller, with
TV-specific scaling and a longer lookahead.

The original Godot implementation is preserved under
`godot-prototype-not-in-use/` as a learning reference and possible foundation
for a future 3D doors-and-dungeon edition. It is no longer the supported TV
client for the current game.

The route is an endless procedural climb. The server keeps five connected rows
ahead of the players and extends the map as they advance. Each row contains a
shuffled easy/medium/hard spread for that section of the climb. Encounter nodes
show category and tier sigil; the separate tier table carries point values. Real route lines determine which nodes
can be reached. Phones render a compact window around the current position.
Merely previewing or rejecting a node never consumes a question.

Routes may contain deliberate committed stretches with one available node, but
never for more than one consecutive encounter. Every fourth row has a single
exit; the following row always restores a choice.

## How a round works end-to-end

1. Host clicks **Reveal first question** (or, after a route choice,
   the server auto-activates the next node).
2. Host clicks **Start reading**, reads the question aloud, then **Open
   buzzers**.
3. Teams tap **BUZZ** on their phones. The server timestamps the first valid
   buzz and locks in adjudication order.
4. Host marks **Correct** or **Wrong** for the team that's up.
   - Correct → points awarded. The host selects the next route in the host panel;
     everyone follows the map on TV. Phones contain buzzers and answer inputs.
   - Wrong → that team is locked out for this question; buzzing reopens for
     everyone else still eligible.
5. The first team to reach the target (10,000 by default) wins the first Final
   seat. The route map freezes. All other teams play five shared playoff
   questions, starting at zero correct answers; one correct answer earns one
   playoff point, regardless of tier or category. Correct answers plus a capped
   main-game head start decide advancement. Main scores are not used again to
   break a tied playoff total. The host may
   adjust the main target in 500-point increments before the playoff starts.

## Teams and Friend Group rounds

One player from each team opens `/join`, enters the room code, team name, and
both player names, then that shared phone represents the team. Rooms accept up
to five teams; the planned format is four teams of two. The host panel receives
each registration automatically and stays focused on monitoring and scoring.

When the host starts reading, the public question prompt appears in a centered
game-show card over the TV map. The card contains only the question in large
type—no category, tier, points, or other metadata. It remains visible while
buzzers are open, stays visible during adjudication, and changes to fasit after a correct answer. Public snapshots include the prompt but never
expose the answer.

The TV is deliberately minimal: the route map owns the full central stage and
an edge-to-edge, fixed-height scoreboard spans the bottom. Each team receives
an equal-width cell, so three to five teams cannot overlap or resize each other.
The current responder is highlighted inside its cell without moving layout.
Tier values are available in the host panel rather than occupying permanent TV space.

Category and interaction are independent. A Gutta question can use text/emoji,
image/audio buzzer, or private multiple choice just like any other category.
Private-choice answers stay hidden until the host reveals; every correct team
scores; the host selects the next route.

## Decisions I made to get to a playable build

Your doc flags several things as open (`Open Questions and Next Decisions`).
I picked defaults so the MVP runs; all are easy to change in one place:

| Decision | Default | Where to change |
|---|---|---|
| Map length | Infinite; five connected rows generated ahead | `server/src/map.ts` → `LOOKAHEAD_ROWS` |
| Tier pacing | Controlled three-tier spread, shuffled per row | `server/src/map.ts` → `tiersForStep` |
| Wrong-answer handling | subtract up to the question value, stop at zero or the configured negative starting floor, lock out team, reopen for eligible teams | `GameEngine.markWrong` in `server/src/gameState.ts` |
| Final format | First to five correct answers, team-photo arena and five markers, extra questions until a unique winner | `GameEngine.startFinal`, `web/src/pages/Host.tsx` → `FinalPanel` |
| Question bank | Private import; 195 reviewed candidates + 55 archived examples after import | `/questions` |
| Team colors | 8-color vibrant palette, auto-assigned on join | `server/src/palette.ts` |
| Elite/wager nodes | not implemented (doc: "should not block the first vertical slice") | — |

## Question bank: `/questions`

Start the app, open `http://localhost:5173/questions`, and enter the editor key
printed in the server terminal. This key protects the full bank, including
answers; it is separate from room codes and is kept only in the browser tab's
session storage. You can also open the bank from the host panel.

The repository starts with an empty bank. Import your private
`Trivia_Night_Reviewed_Bank.json` via **Importer CSV / JSON**, review the
summary, and apply it. This file was converted from
`Trivia_Night_Question_Bank_Reviewed.xlsx` and is deliberately kept out of Git:

195 candidates with original IDs, PICK/MAYBE/UNREVIEWED decisions, notes,
accepted answers, sources, asset briefs and original format descriptions.
All 127 picks are in the imported evening pack; only 91 are initially playable.
Media-dependent and unsupported formats remain drafts/need media. The 55 old
examples are archived and excluded. `questions.json` is now only a legacy
engine-test fixture; live rooms use the bank.

### Prepare an evening

1. Search/filter by category, selection, format or readiness.
2. Create, edit or duplicate questions. Category is free text; use Gutta for
   friend-specific questions. Gutta always gives 500 points, so no difficulty
   selection is needed. Choose the interaction separately.
3. For supported formats, fill the prompt, answer, accepted alternatives and
   private host notes. Upload image/audio clues and optional reveal media.
4. Preview TV, phone and host views. Mark PICK + Klar only when ready.
5. Include questions with the pack checkboxes. Create an empty pack or copy
   an existing one for another evening. The active pack supplies new rooms.

Supported now: text/emoji buzzer, image/audio buzzer, private multiple choice,
closest-number guesses and host-controlled progressive image reveals. Sorting,
list challenges, wagers and timer challenges remain draft-only.
Multiple choice needs at least two distinct choices and an exact matching
correct answer. The editor and server both validate ready questions.

Each new room gets a deep copy of its active pack at **room creation**, not
start-reading. Bank edits afterward affect future rooms only. Maps derive
category/tier choices from that room's selected pool. Eligible categories have
equal preview weight, with Gutta boosted to 1.5x and available at every tier
for its fixed 500 points. Questions are drawn randomly only on activation,
matching the selected category and tier (Gutta ignores tier). Unpicked paths
leave all their questions in the pool, and depleted future previews refresh
from remaining questions without consuming any. If an advertised pair
runs out, activation falls back to remaining questions and updates the node's
actual category/tier/points. Creating a room with no playable questions gives
an actionable error.

Confirming a correct answer automatically shows fasit and optional reveal media
on TV. One host button switches between **Vis kart** (clear the question and
answer card so players can scout) and **Vis fasit** (show it again). The same
button reveals fasit after unanswered questions. The next reading restores
normal question display. Private-choice
rounds reveal automatically. Audio pauses on buzz/game pause and resumes after
an incorrect answer without restarting the clip. Browsers may require someone
to press Play on the TV before audio is allowed.

### Persistence, import and backup

Edits save atomically to `server/runtime/question-bank.json`; stale revisions
are rejected instead of overwriting someone else's changes. Uploads live in
`server/runtime/media/`, and the generated editor key is stored alongside them.
This folder is ignored by Git and survives server restarts. Event rooms and reconnect tokens save automatically to `rooms.json`; practice
rooms start fresh unless `RESUME_ROOMS=true` is set. Keep the runtime folder
when moving to another computer.

- Export JSON for the full bank and evening packs. Import previews new,
  updated and unchanged questions by stable ID before applying. Pack IDs are
  also preserved; matching packs update and unrelated packs remain.
- Export CSV to edit in Excel/Sheets, then import CSV back. Original QUESTION
  BANK sheet column names are supported too; save that tab as UTF-8 CSV.
  Quoted commas, Unicode and multiline cells are preserved. XLSX is not a
  direct upload format.
- Imports upsert; they never delete unrelated questions. A CSV import does
  not automatically add new questions to an evening pack.
- JSON/CSV exports do **not** contain media bytes. Back up/copy the whole
  runtime folder to preserve uploads and the key when moving computers.

Override `BANK_DATA_DIR` for a different persistent directory, or
`BANK_ADMIN_KEY` for an explicit editor key. Keep runtime files out of Git.
Image/audio uploads are limited to 15 MB. Accepted uploads: PNG, JPEG, GIF,
WebP, MP3, WAV, OGG and M4A.

Vite development and preview proxy `/api` and `/media` to port 8080. With a
custom backend, set `TRIVIA_BACKEND_URL` for the proxy and `VITE_WS_URL` for
WebSockets. A production reverse proxy must route both HTTP paths and the
WebSocket connection to the backend.

## Visual direction

Palette is defined once per surface and kept in sync by convention:
`server/src/palette.ts`, `web/src/styles/theme.css`, and
`godot/scripts/GameTheme.gd`. The current direction is an original dark-fantasy
roguelike expedition: weathered map surfaces, torch-gold highlights, muted
gem tones, encounter sigils, and tier bounties. It takes inspiration from the
feeling of climbing a dangerous branching map without copying any game assets.

New host rooms require the editor key (remembered from `/questions` in the
same tab). Without it, a player cannot create another host room to inspect the
selected question bank. Existing host/team reconnect tokens still resume
their own rooms without re-entering the editor key.

## Quick local playtesting

Open `/host` on **localhost**, enter the editor key, and click
**Opprett testrom · 4 lag + kontroller**. This creates a new random room using
the active question pack, registers four named test teams and opens a single
controller tab already joined as Testlag 1. Use **Styr testlag** in that tab to
switch between all four teams, so only one controller window is needed.
The other teams remain virtually connected; they do not buzz automatically.

If the browser blocks the popup, click **Åpne testkontroller** in the host
sidebar. The test-room option is separate from ordinary room creation and is
accepted by the server only for loopback connections outside production.
Editor authentication is still required. No test teams are added to normal
rooms, and the question bank is not changed by creating a test room.

## Host recovery controls and timing

- At least two teams must join before the first question starts. The host can
  correct names/player names and remove teams while still in the lobby.
- Only the host selects routes. Phones never display a map or send route choices.
  Skipped questions also return to host route selection.
- Presence is counted across all connections for a team; closing one tab does
  not disconnect another. Socket heartbeats detect stale connections. When the
  last host connection closes, the game pauses until the host resumes it.
- **Angre** restores up to five scoring/route/question actions and pauses the
  game for inspection. Current connection status and team photos are preserved.
  Both host and phones show a pause notice near the top. The host clicks
  **Fortsett spillet** to re-enable controls; a restored route picker stays
  visible during pause and becomes clickable after resume. Correct answers
  clear the old responder highlight before route selection.
- **Bytt aktivt spørsmål** swaps in an unused question, clears buzzes/private
  answers and returns to reading preparation. The old question stays used.
- Ordinary questions have a 15-second server clock (closest-number rounds are untimed), with a subtle TV countdown bar that shrinks from both sides toward its centre
  while buzzers are open, turning amber in the final five seconds. It freezes on
  pause and is hidden during reading/adjudication, disconnection and untimed
  closest-number questions. Phones and the host have no visible countdown. The question card stays over the map during reading,
  buzzing, spoken answers and the wait for host reveal. Audio pauses on buzz.
- A buzz freezes the question clock. After seven seconds, the TV plays one
  warning chime. It does **not** deduct points, lock out the team or release its
  turn. The host judges the answer with Correct/Wrong whenever appropriate;
  no “has started answering” click is required. Sound is enabled by the TV
  connect click, or the small **Aktiver lydsignal** button after an auto-rejoin.
- After a wrong answer, remaining teams get at least five seconds. With no
  eligible teams, or when question time runs out, the host reveals/skips.
  Private-choice questions reveal automatically on timeout.
- Pause and restart recovery freeze clocks. Undo grants at least five seconds
  on a restored running clock. Incoming commands are validated at runtime;
  malformed fields cannot turn scores into strings/NaN or bypass role checks.

## Final rules

The grand finale, sudden death and question replacements use **T1/T2 only**.
The **Finale** checkboxes are optional: the room reserves five eligible questions
plus up to two tiebreakers automatically, keeping them out of the route and
qualification rounds. It leaves at least nine questions outside that reserve
when selecting automatically. Explicit T1/T2 selections get priority, with
random T1/T2 questions filling the reserve. Older selections below T2 are
ignored as finale reservations and remain in the ordinary pool. Event creation
requires five reserved T1/T2 questions; the bank overview shows available counts.
New finales are a **race to five correct answers**. Both finalists start with
five empty markers; main scores remain separate. Every correct answer fills one
marker, regardless of question value or category. Wrong buzzer answers keep the
existing markers and lock that team out for the current question. Private
formats award one correct answer to every correct finalist (or equally nearest
team). Both teams are scored before deciding the winner. If both reach five
together, questions continue until one team leads. The winner is announced
immediately when a completed question produces a unique leader at five or more.

The initial five-question queue expands with unused T1/T2 questions as needed.
If none remain, the host is prompted to ask oral questions and use the lagpanelet
+1 control for each correct answer; exhaustion never creates an automatic win.
Manual +1/−1 adjustments work only between questions and only for finalists.
TV shows team photos, five animated markers, match point and remaining correct
answers. Phones show their own markers. Host reading, timers, pause, replacement,
Undo and recovery remain available. Saved legacy finales without a target retain
their previous points rules; category practice retains its fixed question queue.

A tie for the second seat after the five-question playoff draws extra
questions for tied leaders only. A tie for first place in the main game
(for example on simultaneous private answers) uses an explicit host-adjudicated
oral tiebreak to choose the first qualifier before the playoff. If the playoff
tiebreak bank runs out, the host decides an oral tiebreak between the tied
leaders; the first qualifier keeps its seat.

## Remaining development

- Implement sorting, list challenges, wagers and precision minigames currently available only as drafts.
- Run a visual/mobile/LAN playtest on the actual TV and phones.
- Recheck and supply media for the selected question bank before the event.


## Event preparation and host flow

Before starting, each team in the host lobby has **Startpoeng** and **Sett startpoeng**.
Enter a signed integer such as `-1000` to give a starting handicap. The lobby's
+/− buttons also adjust starting points. Negative starts survive pause, Undo,
reconnect and event recovery, and correct answers work off the deficit normally.
The main-round lower score bound is `min(0, startingScore)`, so penalties cannot
reset a negative team to zero or take it below its starting handicap. Standard
teams still have the zero floor; qualification/duel and grand-final tallies
start separately as before. Starting points lock when play begins.

For a short category walkthrough, choose **Test 1–2 per kategori** in the bank
or host panel (`/host?practice=1`). Pick one or two questions per category. This
opens an independent, temporary room with four test teams, a controller that
can switch between them, and an **Åpne test-TV** link. It copies only playable
PICK + Klar questions from the active pack, including its reserved questions;
with two it prefers different formats. Categories with fewer questions use
what is available. The queue ends after the sample without a playoff or tiebreak.
Main-game scores, statistics, used questions, bank revision and reconnect
sessions stay untouched. Category-test rooms are never persisted, even with
`RESUME_ROOMS=true`. The older localhost test shortcut still exercises the map.

Audio clues use **Spill lyd / igjen** and **Stopp lyd**, with no visible track
metadata. If the browser blocks autoplay, press Play on the TV. The reviewed
bank's seven short MP3s live in `web/public/question-packs/audio-clues`; import
the updated private bank JSON after deploying/restarting. Sources, recording
credits and individual rights are listed alongside the clips.

On `/host`, choose **Opprett nytt øvingsrom** for ordinary practice, the four-team
local test shortcut, or **Start spillkveld · automatisk lagring** for the evening.
Saved events retain scores, question usage, answers already submitted, media
reveal stage, Final state and Undo history. Server recovery freezes the game.
From a fresh browser, enter the editor key, click **Finn lagrede spillkvelder**,
and select **Gjenopprett i pause**. Existing phones keep their team tokens and
reconnect to the same room. Click **Fortsett spillet** when ready. Practice rooms
remain separate and disappear on restart by default. Back up the runtime folder
before the evening; automatic saves are local to that computer.

The host's **Neste handling** panel presents the current action: read, open
answers, judge Correct/Wrong, reveal private answers or advance the Final.
Main controls are grouped at the top. Route selection appears directly below
them when the host needs to choose a path. The private host panel shows elapsed wall-clock
minutes, completed questions and observed average seconds per question, including
pauses. It does not change the target score automatically.

The bank's **Kveldssjekk** overview counts only the active pack's playable
PICK + Klar questions, separates reserved finale questions, shows category/tier/
format coverage and lists excluded questions. Fewer than three ready questions
is flagged as a thin pool, not blocked. Missing-media warnings detect absent
references; they do not guarantee an external URL is reachable or an uploaded
file will play on your TV. Existing JSON imports without finale selections work
as before; full-bank JSON exports and copied packs retain finale selections.

## New formats

**Nærmest · tallgjetting:** write a numeric fasit using a decimal comma or point.
Every eligible team can submit one private locked guess from its phone, with
no automatic deadline. The host ends submissions with **Avslør svar** when the
teams are ready. Pause, Undo and recovery do not introduce a time limit. All teams equally nearest to the answer get
the full question value (Gutta stays 500); other teams lose nothing. Teams that
do not submit cannot win. Ties use the existing trailing-winner route-control
rule. Submitted guesses survive a temporary disconnect. Answers and distances
appear on TV only when revealed. This format also works in the finale and
sudden death. Supported range is −10^15 through 10^15, without exponent notation.

**Progressivt bilde:** upload an image, mark PICK + Klar, and start it normally.
The TV starts blurred. **Avslør mer av bildet** in the host panel advances through
four blur levels, ending fully sharp. Stages are manual; the ordinary 15-second
answer clock still starts when answers open. Reveal more during reading if you
want a longer introduction before opening buzzers. Pause blocks stage changes;
Undo restores the previous stage and pauses. Fasit shows the clear image or the
question's separate reveal media. Points do not decrease with reveal stages.

## TV feedback and sound

The TV briefly announces correct/wrong answers, actual points gained/lost,
qualification and the finale. The winner screen includes final scores. Sound
signals require the TV connect click or **Aktiver lydsignal**. The TV header has
a saved volume slider; zero mutes game signals, including the seven-second
answer warning. This slider controls game cues, not uploaded music/audio clips.
Signals older than four seconds are not replayed on reconnect, and Undo clears
score feedback. Test the volume and music clips on the actual TV before guests
arrive. Reduced-motion preferences disable the announcement entrance animation.


## Five-question elimination and three-question duel

The first target-score qualifier wins the main game and sits out. The three
remaining teams play five questions, starting with zero correct answers and
a frozen **0–2 point head start** based on main-game performance. Every question
is worth one point, regardless of category, difficulty or format. Shared correct
answers can each earn one; wrong answers never subtract. Main scores are frozen.
Use the normal read/open/judge/reveal flow and **Neste / avgjør kvalifiseringen**
to advance. All five questions are played, even when a team has a large lead.

The top two totals (correct answers plus head start) advance to a **three-question
1v1 duel**. Both start on zero: no main-game bonuses carry over. All three
questions are played. The team with most correct answers joins the main winner
in the grand Final, where both finalists again start on zero Final points.

A tie across the elimination cutoff is settled only between the tied teams;
a team already safely through sits out and keeps its place. If all three tie,
the first team to earn a safe spot then sits out while the others compete for
the last spot. A tied duel continues one question at a time until one team leads.
Only unused questions outside the grand-final reserve are used. Elimination
tiebreaks also protect the three reserved duel questions. If there are no spare
questions, the host runs an oral tiebreak and selects the advancing teams;
secured places cannot be removed. The host cannot award manual points during
qualification; use Undo to correct a judgment.

With only two remaining contenders, play the three-question duel directly,
without head starts. With just one contender, that team qualifies directly.
Rooms with more than three contenders still send only the top two to the duel.

On `/questions`, **Kvalifisering (5)** reserves up to five elimination questions,
separate from the grand-final pool. The game supplements a partial selection
and automatically reserves five when enough questions exist. Three additional
duel questions are automatically held away from the main route and elimination
round. Event rooms require at least nine questions outside the Final reserve:
five elimination, three duel and one main question. Prepare many more main and
tiebreak questions for a full evening. Fourteen playable questions is a bare
minimum with a five-question grand Final. Small practice banks explicitly warn
about shortages. Skips count as unanswered slots; use **Bytt aktivt spørsmål**
when a question cannot be used.

Host, TV and phones show the current stage, progress, correct answers and
head starts separately. Safe teams awaiting a cutoff tiebreak are identified;
eliminated teams and the first finalist cannot answer. The duel retains an
expandable elimination result. Scores, question lists, stage, safe places and
statistics survive event recovery and Undo. Undo pauses for inspection, including
across the transition into the duel. The host can end the main route early to
start this flow; tied main leaders first need an oral first-place tiebreak.


## Main-game head starts

When the playoff starts, each remaining team's main score is compared with the
lowest remaining team's score. Its head start is:

`min(2, floor((main score - lowest remaining score) / (main target / 4)))`

At the usual 10,000 target, one bonus is awarded per 2,500 points of advantage,
up to two. For example, scores of 9,000 / 6,500 / 4,000 give +2 / +1 / +0.
The first qualifier is excluded from this calculation. The same proportional
rule works with a lower or higher main target. The bonuses are locked when the
playoff starts and survive Undo/recovery; older already-running playoffs without
bonuses retain zero. Correct answers are recorded separately, so bonuses never
inflate statistics. All five elimination questions are still played. Bonuses
apply only to that elimination set: the duel and grand Final both start at zero.

## Welcome lobby, joining and music

The TV lobby now welcomes teams with **quiz med gutta**, the room code, joining
instructions and a live team roster. Open **Velkomstskjerm og QR** in the host
panel before starting to change the title, participant URL or optional music URL.
The settings save with the event. A root URL such as `https://your-app.vercel.app`
is converted to `/join?room=ABCDE`; a full joining path is also accepted. The QR
code is generated locally with `qrcode`, without a third-party QR service or
session tokens. Scanning prefills the room code; the team still enters its own
name and two players. A visible link is provided as a fallback.

If no URL is configured, the QR uses the TV page's origin. A localhost URL is not
shown as a phone QR because it would point at each phone itself. Use your actual
Vercel URL or a reachable LAN address instead. Setting the QR destination does
not deploy the app or configure its backend: the participant frontend must also
have a reachable game server via `VITE_WS_URL` (use WSS when serving the frontend
over HTTPS). `/api` and `/media` routing must reach that same backend when used.

**Spill lobby-musikk** on the TV starts an original soft ambient loop, or the
optional audio URL configured by the host. Music requires an explicit click,
has its own saved volume, stops when play starts and pauses with the game.
A custom file may be an HTTP(S) audio URL or an existing `/media/...` upload.
The game-cue volume slider remains separate from music volume.

## Pause screen

The host's primary panel has a **Pause** button in addition to the sidebar.
TV and joined phones display a full-screen **PAUSE** modal while the game is
paused. Questions, answer clocks, route choices and image-stage controls stay
frozen. TV clue/reveal audio is paused; previously playing media resumes when
appropriate. Only the host resumes with **Fortsett spillet**. Pausing does not
advance the question or reset scoring.

## Evening statistics

After the game, **Vis statistikk på TV** opens a dedicated statistics page;
**Vis vinner på TV** returns to the winner screen. The host also has a detailed
summary with CSV export, and phones show their team's summary.
Full public statistics are sent only after the game ends.

Tracked per team: valid buzz count, first (non-rebound) buzz count, average /
fastest / slowest buzz, correct and incorrect judgments, accuracy, available
resolved questions, correct counts per round, and category breakdowns. Category
rankings use the highest and lowest accuracy among categories with at least
three judged attempts; smaller samples remain visible but unranked. Closest-number
winners count as successful answers under that format's rules. Unsubmitted
private answers do not count as incorrect judgments or invented buzz samples.

Buzz time is measured on the server from when answers open. Active buzzer-window
time accumulates across rebounds; host adjudication and global pauses are
excluded. Network latency remains part of this server-observed measure. Invalid,
premature, duplicate and spectator buzzes are excluded. No-sample metrics show a
dash, not a fabricated zero.

The question history saves with event state. Undo restores it along with scores;
replacing an unusable question voids its stats, and skipped questions are counted
separately. Saved accumulated buzzer-window time survives recovery, with paused
or offline recovery time excluded. Existing events without a history begin
tracking from this version; old reactions cannot be reconstructed. Head-start
bonuses and manual score changes are not recorded as correct answers.


## Preparing custom questions

In the question editor, **Inkluder i aktiv kveldspakke** defaults on for new
questions and duplicates. Existing questions retain their membership when
opened. Removing a question from the pack also clears its qualification/finale
reservation in that pack. Drafts can stay in a pack while you prepare them;
only **PICK + Klar** questions enter a new game.

For a questions-only CSV/JSON import, the review panel offers to include newly
added IDs in the current pack. Existing questions keep their pack membership.
Full-bank imports retain their existing pack-import behavior. Import review
still lists added and changed IDs before saving. Keep photos and private Gutta
content in the private bank and uploaded media rather than the public repository.

For fast row-by-row review, use **PICK** or **REJECT** beside **Rediger** and
**Dupliser**. Each choice saves immediately. PICK also includes the question in
the active evening pack; REJECT excludes it from new games without deleting it.
Neither action changes readiness: unfinished questions still need **Klar**.
Expand **Vis fasit og notater** to review the answer without opening the editor.


## Gjett filmen — ten progressive movie frames

In `/questions`, **＋ Gjett filmen · 10 bilder** opens the usual import review.
Include the questions in the active evening pack, save, then PICK the frames
you want. All ten start UNREVIEWED; existing questions are retained. The frames
are bundled under `web/public/question-packs/gjett-filmen`, so they do not rely
on third-party image hotlinks. The authenticated bank endpoint supplies the
answers. Film/source credits are kept with every question and in SOURCES.md.

The category is eligible at every route tier. Its reward is **1000 → 800 → 600
→ 400**, determined by the current reveal stage. The TV renders actual pixel
blocks at 16, 32 and 64 pixels across; stage four and the answer reveal show
the original frame. The host controls each reveal. A wrong guess locks a team
out for that stage and deducts the current reveal value. Other teams can still try at
the same reward. Revealing the next stage lowers the reward, clears stage
lockouts and gives a fresh question timer. If everyone misses, or a stage times
out, the host reveals the next stage; the last stage resolves normally. The
normal playoff rule still awards one correct answer per question.

Pause, Undo and event recovery retain the image stage, score and lockouts.
Gutta remains fixed at 500 points. Existing progressive blur questions in other
categories keep their fixed reward and existing behavior. Preview all stages
in the question editor before using the pack on the TV.


## Visuell & rebus — twenty additional questions

The question-bank button **＋ Visuell & rebus · 20 spørsmål** opens import
review for six Norwegian picture rebuses, six film/game emoji clues and eight
visual puzzles. The latter include shape counting, mixed flags, a gear-loop
puzzle, a maze, a pattern, four differences and matching a silhouette.

All questions include answers, accepted variants and private judging notes.
They start **UNREVIEWED + Klar**, so importing alone does not put them in play;
PICK the ones you want. Existing questions and packs are preserved. Fourteen
original SVG diagrams are bundled with the frontend, so no uploads or image
hotlinks are needed. Only bundled question-pack URLs accept SVG; the media
upload endpoint continues to accept its existing raster/audio formats.

The category uses normal tier scoring. Tier ratings are suggestions, and the
host should preview the visuals on the actual TV. Counts and maze reachability
were checked during construction; the four-difference question requires all
four differences, as described in its judging note.

### Questions reserved for the after-game bonus

In the question bank, select **Kun etterspill** in the table or question editor.
Selected, ready questions in the active pack are copied into a separate bonus
pool when creating a new room. They cannot appear on the map, in qualification,
in the duel, in the finale or in category practice, and do not count toward the
minimum questions required for those rounds. Any existing qualification or
finale reservation for a marked question is cleared when saving the bank.

After the game, **Start Gutta-bonus** includes these questions alongside unused
ordinary Gutta questions. The bonus awards no points and leaves the night's
results and statistics unchanged. The `afterGameOnly` boolean is preserved in
JSON/CSV exports and event recovery. Changes to the bank apply to new rooms;
already created rooms retain their snapshots.

### Guaranteed Gutta route offers

Gutta keeps its 1.5× random category weight. In addition, at least one reachable
Gutta path is offered within every five main-route steps while unused,
main-round-eligible Gutta questions remain. The opening encounter counts as a
step. The interval resets when Gutta was offered, even if the host selects a
different category. Inaccessible nodes in future rows do not count as offers.
The counter survives event recovery and undo. A forced offer changes only one
reachable category preview; it preserves the map's branches and difficulty tiers.

Route previews never reserve or consume questions. A specific question is drawn
and marked used only when its chosen node is activated. Questions behind unpicked
categories therefore remain eligible for later draws. Questions reserved for other
rounds or marked **Kun etterspill** remain outside the main-round pool.

### Before the event

Export the full question bank as a backup before the final deployment, then
check the revision and question count shown in the bank header. Create the real
room with **Start spillkveld · automatisk lagring**, not a practice room. Event
recovery survives restarts only while the server runtime files are retained;
use a Railway volume at `BANK_DATA_DIR` for persistence across deployments.

On supported browsers, **Hold skjermen våken** on the host, team phones and TV
requests a screen wake lock and reacquires it when returning to the tab. Browser
and power-saving restrictions can still release or deny the request. The TV also
has a **Fullskjerm** button. Ending the main round asks for confirmation so an
accidental tap cannot advance the event to qualification.

Rehearse with the actual TV audio and at least two team phones: buzz, wrong/right,
pause/resume, refresh one phone, and test an image and an audio question. Use the
separate category-test room for this. Export a fresh bank backup after any final
question edits and finish deployments before creating the real event room.

### Sortering

The sorting pack has exactly ten sourced Norwegian questions, two per tier.
Use **＋ Sortering · 10 spørsmål** in the question bank to review/import them.
All eligible teams tap the four items in order on their phones, undo/reset if
needed, and submit once. A shared 30-second server timer starts as the host shows the question;
the host may reveal earlier. Answers stay private until reveal. Each complete
correct order earns the question value; incorrect/missing answers earn zero.
The TV shows the correct order and every eligible team's result. Pause freezes
the timer; reconnects retain submitted status and a local draft where supported.
Existing sorting questions derive their phone items and correct order from the
A.–D. prompt lines and first answer line, so the live bank needs no reimport.
Create a new room after deploying to use the new mechanic.

The host’s **Les neste spørsmål** / **Start første spørsmål** action displays
the question and opens answers in one server update. Timed questions start their
countdown immediately (15 seconds normally, 30 for sorting); closest-number
questions retain their untimed rule. TV score feedback sits beside the question
card and above it in the stacking order.

Older four-item “Sorter …: item, item, item, item” questions with a clear arrow-separated
answer are upgraded automatically on bank load/import, preserving IDs, categories and
answer meanings. The displayed items are shuffled so the prompt does not give away
the answer. Existing rooms retain their frozen pool; create a new room after updating.

Team signup offers a draggable 8:3 photo crop with zoom and horizontal/vertical
position sliders. Only the final compressed crop is sent to the server. Team and
player names are limited to 24 characters on both client and server; counters and
overflow handling keep names inside their cards.
