# Changelog

## 0.11.8 — 2026-12-08

- Open **Settings → Simulate office** to watch three demo coworkers, even when you have active sessions. Choose **Return to live office** to see your current sessions again.

## 0.11.7 — 2026-12-06

- The Windows mini window now has four rounded corners that match the Mac mini window and adapt when you resize it or move it between displays with different scaling.
- On both Mac and Windows, air streaks make the descent easier to see on the front side of the office. On either side, the office floor reappears about 32 metres below you, giving you more time to steer before landing.

## 0.11.6 — 2026-12-06

- On Windows, the taskbar icon stays visible in mini mode and when minimized. A red exclamation mark shows a waiting session and a green check shows an unseen completion. The full office now has a mini-window button, and the mini window has expand and minimize controls inside the scene.
- The overview camera follows the display refresh rate while drifting. Clicking or resetting the overview pauses the drift for about 15 seconds. A deliberately moved or zoomed view stays in place.
- Both desktop apps can check for a newer GitHub release from Settings, download the installer for the current platform and verify its SHA-256 digest before opening it.

## 0.11.5 — 2026-12-05

- Save an office postcard from the overview or press P in first person, third person or the corridor. PNGs keep poses, status and headcount, hide project and session details, and go into `Pictures/OfficePals图片`.
- The empty office shows the local connection, Claude Code and Codex hook configuration, the last session event since startup and the next step if setup needs attention.
- Choose **Simulate office** to watch three coworkers arrive and work. **Return to live office** brings back current sessions, including ones opened during the demo.

## 0.11.4 — 2026-12-05

- Watch a three-session recording from the empty office while waiting for the first live coworker to arrive.
- Crowded coworkers show shorter labels while waiting coworkers keep their requests visible.
- The light under the corridor’s home door turns pink when a coworker needs a decision. Approach to see who is waiting, then step through to return to the office.
- The README links to a bilingual exploration guide and notes on wait estimates, seat reservations and mirror rendering.

## 0.11.3 — 2026-12-05

- Coworkers no longer share the sofa when the office gets busy. A visitor reserves it on the way over and frees it after walking away. When the sofa is a coworker’s assigned seat, it stays reserved while they work elsewhere.

## 0.11.2 — 2026-12-05

- On Mac, clicking the Dock completion checkmark acknowledges that turn once its host app opens. Other sessions and newer completions keep their own reminders.
- Approval wait estimates exclude tool execution time when the host reports it. Weekly reports list unknown durations and waits still open at closure separately.
- The Windows x64 WebView2 preview installer now ships the same updated office and weekly report.

## 0.11.1 — 2026-12-05

- GitHub Releases is now the download channel for the Mac app. The app bundles Node.js for its local server and hooks.
- The Mac disk image uses LZMA compression to reduce the download size.
- On the ninth screen level, coworkers wave as they turn to look at you.

## 0.11.0 — 2026-12-05

- **Completion reminders per session.** Visiting an identifiable Codex or Claude Code window clears only that session’s completion reminder. Ambiguous window titles leave reminders pending.
- **Third-person zoom and corridor doors.** Scroll to bring the camera closer to your assistant. Face a corridor door and press E or left-click to open it. The view into the office changes as you move past the opening.
- **The back office.** Step into your assistant on either side of the floor. On the back, the door opens onto a small landing with a drop on either side. Steer with W/A/S/D in the air. Discovering the drop unlocks the open edges on both sides, and five consecutive missed landings send you back to your desk.
- **Inside the screens.** Possess your assistant on the first eight levels and look for the locked-door hint. The second level has a bright window and a dark interior. On the third, people float while the cups and furnishings stay put. The ninth level has a new encounter.

## 0.10.1 — 2026-12-04

- In All alerts mode, short turns alert while you are away from the session. Turns of at least 30 seconds still chime while you are viewing the session.
- Clicking an OfficePals Dock alert brings the host app forward even when its windows are hidden. The mini window now defaults to 190 × 135 points in the bottom-right corner.
- The empty office hint is dismissible and mentions both Codex and Claude Code. Seated characters rest their hands in their laps while thinking.
- The moonlit door appears deeper in the corridor. Characters can turn to face a mirror while standing against it.

## 0.10.0 — 2026-12-04

- **Your assistant in the Dock icon.** When there's something to tell you, a round speech bubble with her face pops out of the icon's empty little room: with a "!" while someone waits on you, with a ✓ when a long job has finished. Click the Dock icon to visit the longest-waiting session’s app, or a finished job’s app once nobody is waiting. A check stays until you visit its host app, open the coworker’s card, start another turn, or the session leaves. An unknown host takes you back to the office. Her portrait is taken live from the office, her usual face. Silent, so it covers every session; off when alerts are off.
- **No second chime.** Claude's desktop app and Codex notify you themselves, so by default officepals no longer chimes or notifies for their sessions: they wait at your desk in plain sight, and the counts on the menu bar and Dock icons stay. Only Claude Code in a terminal or an editor, which nothing else alerts you about, still gets the chime and the notification. The alert button now has three levels: only what others miss (the default), all, off. (The relay tells where Claude Code runs from its CLAUDE_CODE_ENTRYPOINT.)
- **A weekly report.** On Mondays, the first time the office is open, one notification sums up the week before (how long your agents waited on you, how often, against the week before); click it for the week page. Not for a week nobody waited, never twice.
- **Back to the whole office, in plain sight.** Recenter is out of the ⚙ menu: press Esc to glide back, and once you've gone well away from the overview (zoomed, panned or turned) and stayed there a while, a faint "⤺ Back to the whole office · Esc" hint fades in at the top, never for a nudge of the view; click it or press Esc (after Esc has closed whatever card, bubble or menu is open; R still works). Also fixed: the "This week ›" link on the kept-waiting tile couldn't be clicked. The week page's "Show the numbers" is a whole bar you can click anywhere, and the kept-waiting tile no longer shows a stray line of code where its link goes.
- **This week's page.** Click "Kept waiting" and a panel opens over the office: how long your agents waited on you this week against the week before, each day as a column, the hours you hold them up most (by when a wait began), the projects that waited longest, what share of their work time went to waiting, and the same numbers as a table. The stats file now also keeps, for each day, waiting by hour and by project folder (from this version on; older days show totals only).
- **Your assistant's laptop comes alive.** The flat blue screen is now a little pastel dashboard: the time and date, today's turns and work time, a dot per coworker (hopping while it types). When someone waits on you it turns into the waiting list, names and how long, warming to red; step into her and walk off, and it locks. In her chair it's drawn at three times the detail, so it stays sharp up close.
- **Finer details.** Her laptop has real keycaps and a trackpad, and her coffee's handle is on her right. Your desk's lamp has a shade and a stem, the nameplate stands on a foot with the name on both faces. The coworkers' mugs sit with their handles out to the side, the boxes have tape down their sides and a shipping label, and the code on the monitors and the signs are drawn twice as sharp.
- **The bookshelf, the rack, the coffee corner, the whiteboard.** Books with bands and title strips on their spines, one leaning, a bookend in a gap, a succulent on top (and the same shelf every time, no longer shuffled on each load). The server rack has vent slots, labels and handles on each unit, a top vent and feet. The coffee counter has a worktop and a plinth, and bar handles on its doors. The whiteboard has an eraser, a third marker and magnets in its corners.

## 0.9.0 — 2026-12-03

- **Anime-style coworkers.** Everyone in the office, helpers too, now wears one of seven free character models (pixiv's VRoid samples and two CC0 models by teoteome) instead of the little round figures: a real walk, arms that reach the keyboard or the phone, blinks and glances, and they keep their hands and props out of their bodies. A helper dresses like the coworker who sent it, only smaller. The models' own terms are in `web/models/LICENSE.md`.
- **Your assistant, and stepping into her.** The pink desk is your assistant's: she minds it for you (you're never in the office yourself), typing, checking her phone, sipping coffee, looking round at whoever's waiting on you. Double-click her and you're in her body: the window goes full screen, the mouse looks round as in a game (no button to hold, no pointer; ⌘ or Esc lets go), W/A/S/D walk, Shift runs, E sits at a desk or the sofa or opens the door, V looks from behind. She turns the way you walk, never backwards.
- **Out of the door, as someone.** Double-click the office door and you go out as one of the office's characters nobody's wearing right now, through their eyes only. You don't know who until you find a mirror. Go out in your assistant and you stay her.
- **Through the looking glass.** A little way down the corridor there are mirrors, sharp as real ones. Face one and press E: you step into the corridor behind the glass, the same one the wrong way round, plates in mirror writing. From then on any mirror takes you straight through; where two face each other you can keep going, one corridor after the other.
- **Smoother and lighter.** Stepping out no longer freezes for a few seconds (a new character is measured in milliseconds now, and everything for the corridor is readied while the door opens). Mirrors use far less video memory and give it back when you come in. Walking and running in the corridor keep a person's pace, the view stays level, and your arms don't flail across it.
- Mac app: no more beep when you walk with the keys.

## 0.8.0 — 2026-12-02

- **Zoom where you point.** The wheel (or a pinch) only zooms now, towards whatever the pointer is over, close enough to see the books on the shelf. It no longer flips the floor; drag the view up and keep pulling for that.
- **Move the view about freely, and put it back.** Arrows or W/A/S/D slide the view, Q/E turn it, +/- zoom; R glides back to the usual view.
- **Less on show, more to find.** The flip, who works round the back and recentering live in a small ⚙ by the buttons at the top (a red dot on it when someone on the other side is waiting on you). A coworker's card has two faint little icons in its corner instead of two big buttons.
- **Details.** Real mugs with water, coffee or tea in them; a smooth, painted globe; a quiet light on the back of each monitor (it lights up while its owner types) and a foot under each stand; a coffee machine with a water tank and a button. The buttons along the top line up exactly in the Mac app too.

## 0.7.0 — 2026-12-02

- **Turn the floor over.** The office's floor has a second office on its underside, and it isn't quite right: down there everything runs backwards. Scroll, click "Flip to the back", or drag the view all the way up and keep pulling: the whole floor turns over. Who works down there is a setting: whoever finds no seat on the front (the default), or Codex on the back and Claude Code on the front. The button shows how many are on the other side, in red when one of them is waiting on you. (Pinch, or ctrl + scroll, zooms.)
- **Step out of the door.** Double-click the office door and you walk out, through your own eyes, into a corridor that never ends, doors on both sides. W/A/S/D or the arrows walk you about (the wheel too), Shift runs, drag looks around. Most doors are locked; a few have light under them, and walking into one of those swings it open onto… have a look. The further you go, the stranger it gets. Or click a coworker and possess them: you go out in their body. Esc takes you home.
- **Look anywhere.** Drag all the way round the office (a wall in the way fades so you can see in), move about, zoom right up to a screen.
- Room for twenty: ten on each side of the floor.

## 0.6.0 — 2026-12-02

- **Into the screen.** Double-click a coworker sitting at its computer, or any desk: the camera flies up to the monitor, the screen tunes in to… this office, and you go through the glass into the office inside the screen. And then? How deep it goes, and what's down there, is for you to find out. Esc comes back up a level; "Back to reality" all the way. Someone sneaking a game has no room for you: you can only lean in and watch.
- Mac app: a clearer "Mini window" button in the title bar.

## 0.5.1 — 2026-12-01

- Mac app: switching the language in the full office no longer brings it back in the mini window's layout.

## 0.5.0 — 2026-12-01

- **Click a place to learn what it's for.** The bookshelf, the whiteboard, the globe, the test bench, the server rack, the mailbox, the box pile, a desk, your desk, the coffee corner, the sofa, the window, the door, the clock: a bubble says what agents do there and who's there right now.
- **Idle life like a real office.** Between turns, coworkers mostly slack off at their desks: on their phones, or sneaking a game on the computer (you can see the game on the screen). Now and then a coffee, the phone on the sofa, a stretch, a chat. No more dozing, and nobody sits there doing nothing.
- **Mac app: smooth switching.** The mini window grows into the full office and shrinks back in one smooth move; closing the office shrinks it back too.
- Coffee goes to the mouth (it used to be poured at an ear). Coworkers with no desk of their own write on the whiteboard or read instead of typing on thin air. A little more room between people at the stations.
- No more flickering edges (the sofa, the bookshelf, the rugs, the walls).

## 0.4.2 — 2026-12-01

- **Mac app**
  - In the Dock, with a new, plain icon (a little office with a light on). Click it for the office; right-click for the mini window or the full office; a badge shows how many agents are waiting on you. Its own menus: Mini window ⌘1, Full office ⌘2, Copy, Quit.
  - The mini window and the full office are one page now, so they always show the same thing.
  - The full office's **Mini window** button sits next to the traffic lights. The mini window opens at its smallest; double-click it for the full office.
- **The office**
  - Someone idle for a long time is dozing as soon as you open the office (the server remembers when each session went idle), and a reconnect doesn't reset what anyone is doing.
  - A hidden office keeps going, so it's up to date when you look again.
  - Chats take two, at a comfortable distance; nobody talks to thin air. One person on the sofa at a time; no two people squeezed together in the coffee corner or at the whiteboard.
  - The mini window's chip and the waiting panel say who's actually working, instead of always "everyone is working".

## 0.4.1 — 2026-12-01

- Mac app: the mini window and the full office take turns instead of piling up. Expanding the mini window puts it away; the office's **Mini window** button, or closing the office, brings it back. The menu offers Mini window / Full office / Hide.
- The office window no longer puts its traffic lights over the page's title.
- A coworker who has waited three minutes goes on strike, with its alert, even while the office is hidden or in a background tab.

## 0.4.0 — 2026-12-01

- **officepals for Mac** (Apple Silicon): a menu-bar app with its own Node.js. A borderless mini window that floats above your work, the full office in its own window, the number of agents waiting on you in the menu bar, native notifications. Not signed by Apple yet: the first open needs System Settings → Privacy & Security → Open Anyway. Built by `mac/build.sh`.
- Hooks now run a small launcher (`~/.officepals/hooks/run-relay`) that finds Node by itself (the one the office last ran with, else `node` on PATH), so agents without `node` on their PATH still reach the office, and the hook command no longer changes between the app and the CLI. Earlier entries are replaced automatically; Codex asks you to trust the hooks once more.

## 0.3.2 — 2026-11-30

- A README that leads with why you'd use it, with a table of what each kind of work looks like in the office (English and Chinese).
- This changelog ships with the package.

## 0.3.1 — 2026-11-30

- Renaming a session in Claude Code or Codex updates the name over its head right away (the server watches where the names live instead of waiting for the session's next event).
- The pop-out and small windows render at full pixel density: no more blur on Retina screens.

## 0.3.0 — 2026-11-30

**cozy-agents became officepals.** It migrates hooks for Claude Code and Codex and copies over daily stats.

- **Codex** (CLI and app): its sessions join the office with their titles, plans on the whiteboard and a small "Codex" tag. `install`, `uninstall` and `status` cover `~/.codex/hooks.json`; Codex asks you to trust the hooks once.
- The installed relay is now `~/.officepals/hooks/relay.mjs`.

## 0.2.1 — 2026-11-30 (cozy-agents)

- A door: coworkers walk in when a session starts and out when it ends.
- Day and night, on the office's wall clock (a day in 24 minutes) or your computer's; nights stay light.

## 0.2.0 — 2026-11-30 (cozy-agents)

- **What each one is doing:** named after the conversation, the to-do list on a real whiteboard, stations by kind of work (tests at a bench with a signal tower, git at a mailbox, installs at a box pile, MCP tools by purpose), a turn clock, a card on click.
- **Waiting on you:** what for, and how risky it looks (judged in the hook relay; the command never leaves it). Today's totals kept across restarts.
- **A livelier office:** sitting at desks, room for ten (sofa, whiteboard), five places at every station, no walking through each other, labels that keep clear, idle coffee / sofa / stretches / chats, dozing.
- **Under the hood:** works offline (three.js in the package), draws less when calm, finds sessions that were already open and sees closed ones off in seconds.

## 0.1.2 — 2026-11-30 (cozy-agents)

- Coworkers are named after their conversation and show the to-do step in progress.
- A job of a minute or more ends with a cheer, a chime and a notification.
- Livelier pacing: thinking between tool calls, a teleport to your desk when they need you, quiet on routine errors.

## 0.1.1 — 2026-11-30 (cozy-agents)

- Alerts: a chime when an agent starts waiting on you, a notification when the page is out of sight, another on strike.
- Pop out: an always-on-top mini window (Chrome / Edge 116+).

## 0.1.0 — 2026-11-30 (cozy-agents)

- The first release of cozy-agents, a 3D office that fills with your Claude Code sessions, live from hooks. Coworkers walk to the bookshelf, desks and server rack, get impatient when they wait on you, and go on strike after three minutes. English and Chinese.
