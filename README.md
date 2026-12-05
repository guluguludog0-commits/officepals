# officepals

**See at a glance what every AI coding agent is doing — and which one is waiting on you.**

A cozy 3D office for your Claude Code and Codex sessions. Each session is a little coworker; keep them waiting too long and they go on strike.

Download 0.11.2 / 下载安装包　**[Mac · Apple Silicon](https://github.com/guluguludog0-commits/officepals/releases/download/v0.11.2/officepals-0.11.2-arm64.dmg)** · **[Windows · x64 preview / 预览版](https://github.com/guluguludog0-commits/officepals/releases/download/v0.11.2/officepals-0.11.2-windows-x64-webview2-setup.exe)**

![Three live Codex sessions in OfficePals. Release-check requests approval. A click on the OfficePals Dock icon brings Terminal forward, where a one-time approval lets the command finish.](docs/media/three-sessions.gif)

[English](#english) · [中文](#中文)

---

## English

### Why

One Claude Code or Codex session is easy to follow: its terminal tells you everything. Run three or four at once and you lose track:

- one asked for permission to run a command; you never saw it, and it has been waiting for twenty minutes;
- one finished ten minutes ago, and you think it's still busy;
- one is running your tests, and you don't know whether to wait for it.

With several agents, **the bottleneck is your attention**: they wait for you to approve, answer, or give the next prompt while you're in another window. Finding out means switching to each terminal and reading.

officepals turns that into a glance. A small window in the corner of your screen shows who's working, who's done and who's waiting on you, by where each coworker is and what it's doing. No switching, no reading.

### What it's worth

1. **Agents stop waiting on you unnoticed.** Whoever is waiting walks to your desk and gets more and more impatient, in plain sight, without another chime: Claude's desktop app and Codex already notify you, so officepals only sounds for sessions nothing else tells you about (Claude Code in a terminal or an editor). "Kept waiting today" adds up timed waits; the week page shows which days, hours and projects it piles up on, and every Monday one notification sums up the week before.
2. **You know what kind of work each one is on** — testing, committing, installing, editing — from where it stands, not from reading logs.
3. **Made for running several agents at once**, the way AI coding is heading: Claude Code and Codex, in the terminal and in their apps, side by side in one place. Each app's badge only knows its own sessions; the office shows all of them, and what each one is on.
4. **Private.** It runs on your computer and sees only labels like "which tool, what kind of work". Your code, your commands and your conversations never leave it.
5. **Waiting is less dull.** Slacking off on the phone, a sneaky game at the desk, coffee breaks, chats, strikes: a little office you'll want to keep an eye on, and to show people.

**What it doesn't do:** it doesn't show the exact lines changed or a command's output (your terminal does that), and you approve or answer in your terminal, not on a coworker. officepals tells you *what kind of work* and *whether it needs you*, the moment it does.

### Install on Mac

OfficePals runs on Apple Silicon Macs. The app includes its own Node.js runtime.

1. Download `officepals-<version>-arm64.dmg` from [Releases](https://github.com/guluguludog0-commits/officepals/releases/latest) and drag officepals into Applications.
2. The app isn't signed by Apple yet, so the first time macOS says it can't verify the developer. Open **System Settings → Privacy & Security**, scroll down, and click **Open Anyway** (once).
3. It asks once to add the hooks, then sits in the Dock and the menu bar:
   - a **mini window** floats above your other windows — no title bar; drag it by its top edge, resize it from the corner; double-click it (or ↗) and it grows into the full office; × hides it;
   - the **full office** has a **Mini window** button next to the traffic lights (⌘1), and closing it shrinks it back into the mini window; the two show the very same office;
   - the **Dock icon** counts waiting agents. A speech bubble shows your assistant with a “!” for a wait or a ✓ for an unseen completed turn. Click it to switch to the app of the longest-waiting session, then to a finished job’s app once nobody is waiting. If the host is unknown or there is no alert, it opens the office. Clicking ✓ acknowledges that completion once its host app opens. Other pending completions keep the checkmark visible. When the foreground window uniquely matches a session, it acknowledges that session. If the window can’t be identified, open the coworker’s card or start their next turn to acknowledge it. The bubble is silent and follows the alerts switch;
   - the **menu bar icon** shows that count too; its menu shows or hides the mini window, opens the office, switches the alert level, adds or removes the hooks;
   - alerts come as native notifications, and by default only for sessions no app tells you about (see Alerts below).

**Codex:** Trust the OfficePals hooks once in Settings → Hooks in the Codex app or via `/hooks` in the Codex CLI. To add or remove hooks later, use the OfficePals menu bar menu.

If you used **cozy-agents**, the Mac app carries over its hooks and daily stats.

### Windows preview

Run the x64 WebView2 setup EXE on Windows 10 or 11 with .NET Framework 4.8 or later. Setup installs Microsoft's WebView2 Runtime if needed, which requires an internet connection. Open OfficePals from the Start menu, then choose **Add hooks…** from its notification area menu. The installer includes Node.js for the local service and hooks. Quit via the notification area before installing an update. The installed app can be removed from Windows Settings.

For development, build the setup EXE on macOS or Linux with `bash windows/build.sh`. The script lists its build tools at the top.

### What you'll see

| Your agent… | In the office |
| --- | --- |
| reads files, greps, lists | browses the bookshelf |
| edits code | sits at its desk and types; the screen lights up |
| runs tests | goes to the test bench; the signal tower blinks, then turns green or red |
| uses git | posts a letter at the mailbox; the flag goes up |
| installs packages | carries a box from the pile |
| builds, runs commands | works at the server rack |
| browses, searches the web | at the globe |
| writes a plan | writes it up on the whiteboard; its notes move from *to do* to *done* |
| spawns a sub-agent | a little helper pops up beside it |
| needs your approval or answer | teleports to your desk: raises a hand, then sweats (20 s), steams (1 min), lies down on **strike** (3 min) |
| is between turns | slacks off, mostly: on its phone at its desk, or sneaking a game on its computer (the game is on its screen); now and then a coffee, a chat, its phone on the sofa, a stretch by the window. After 8 minutes it stays at its desk |
| starts or ends a session | walks in or out through the door |

Click a coworker for its card: what it's doing, its to-do progress, this turn's time, how often it has waited on you, and the tools it used this turn.

Not sure what a spot is for? **Click it** — the bookshelf, the whiteboard, the globe, the test bench, a desk, the door, the clock… A bubble says what agents do there and who is there right now.

**Go into a screen.** Double-click a coworker sitting at its computer, or any desk (or the little 🔍 in the corner of its card, or the button in a desk's bubble): the camera flies up to the monitor, and just as you get there the screen tunes in to… this office, live. Go through the glass and you land in the office inside the screen. Down there, one of the monitors is showing yet another office. How deep does it go? Every level has its own surprise; we won't spoil them. Esc goes up one level; **⏏ Back to reality** goes all the way. Someone sneaking a game has no room for you: you can only lean in and watch.

**Turn the floor over.** The office's floor has a second office on its underside, and it isn't quite right: down there everything runs backwards. See for yourself: drag the view all the way up and keep pulling down (it resists a little, so turning the camera won't flip it by accident), and the whole floor turns over and the other office comes up. The little **⚙** by the buttons at the top has a flip too, and the setting for who works down there: whoever finds no seat on the front (the default), or Codex on the back and Claude Code on the front. A red dot on the ⚙ means someone on the other side is waiting on you.

**Step out of the door.** On the front, double-click the office door (or use **🚪 Step outside** in its bubble) and you step out as someone: one of the office's characters, picked at random each time from the ones nobody in the office is wearing right now (your assistant stays at her desk). You only ever see through their eyes, so you don't know who you are until you find a mirror. Out you go into a corridor that never ends, doors on both sides as far as you can see. W/A/S/D or the arrow keys walk you about at a person's pace, hold Shift to break into a run, move the mouse to look around (as in a game: no button to hold, no pointer; ⌘ brings the pointer back). Most doors are locked (walk into one and see what you hear); a few have light under them. Face one and press **E** or left-click to open it. Some are mirrors, though none near your own door (keep going a while and you'll come across one): walk up to one and there you are, sharp as a real mirror, and now you know who you came out as. Face a mirror and press **E** to step through it into the corridor behind the glass: the same corridor the wrong way round (left is right, the door plates in mirror writing, the air a little silvery). From then on you don't need E: walk into any mirror, on either side, and you're through, back and forth as often as you like. Where two mirrors face each other, the glass behind you shows in the mirror as glass, and that's what you'll find on the other side too: keep walking and you keep going through, one corridor after the other. (Walk out of the door while you're in your assistant, and it's her in the mirror: you stay her.) The further you go, the stranger it gets. Esc, or **⬅ Back to the office**, takes you back to the office.

**Step into your assistant.** Your assistant minds your desk for you (you yourself are never in the office). Double-click her at the pink desk (or the little 👻 in its bubble) and you're in her body, right where she was sitting, and the window goes full screen (so the mouse never runs off its edge). The view follows the mouse, as in a game (seated too: turn to look round the room). Look down: her arms, her apron, her skirt. Walk the office (the furniture and your coworkers are in the way; they step aside), sit at a free desk, your own or the sofa (**E**), and out of the front office door (**E**) into the corridor, where a mirror shows her all over. **V** switches to a view from behind her and back. ⌘ or Esc lets go of the mouse (click the view to look round again). Walking, she turns to the way you're going: S turns her round, A/D to the side (nobody walks backwards). Esc again: back to the overview and a window, and she goes back to your desk. You can also step into her on the first eight levels inside the screens. The doors there are locked. Leave possession to return to that level’s overview, then use the screen controls to go up.

**The door on the back.** Press **E** at the door to swing it open. Step onto the landing and the pale panel blocks the way straight ahead. Step off either side to discover the fall. After that first drop, you can step off the open edges of either office. Steer with **W/A/S/D** as you fall. If you miss the floor, the office comes around again. Land to stop falling. After five consecutive misses, your desk brings you back to your seat and restores the overview.

### What each part tells you

| Part | What you see | What it tells you |
| --- | --- | --- |
| **Coworkers** | each session is an anime-style coworker (six looks; a helper it sends out wears its look, smaller), named after its conversation | how many sessions are open, and which task each is |
| **Your assistant** (the pink desk) | minds your desk for you (you yourself are never in the office): at the laptop, now and then on her phone, a sip of coffee, a think; when a coworker comes to ask you something, she stops and turns to look at them. Not a session, not counted. Double-click her to step into her and walk about. Her laptop is a little dashboard: the time, today's turns and work time, a dot per coworker (hopping while it types); when someone waits on you, their names and how long, warming to red; while you're off walking in her, a lock screen. Sit in her chair and it's drawn sharper, so you can read it | whose desk the waiting ones are coming to; how the day's going, at a glance |
| **Where they work** | test bench, mailbox, box pile, bookshelf, globe, their own desk (table above) | what kind of work it's doing, without reading a command |
| **Label over its head** | name, the step it's on, how long this turn has run | how far along it is, and whether it's taking long |
| **Waiting on you** | it pops up at your desk and waves; sweats, steams, then goes on strike after 3 minutes | someone is stuck on you, more visibly the longer it waits |
| **Risk hints** | with an approval: how risky the command looks ("deletes files", "installs packages", "goes online") | whether to approve with an easy mind |
| **Alerts** | the count on the menu bar and Dock icons, and your assistant's face in a bubble on the Dock icon ("!" or ✓); a chime and a notification only for sessions no app alerts you about (unless you ask for every alert); a weekly report on Mondays | you won't miss it, and you don't hear it twice |
| **Whiteboard** | each one's to-do list as sticky notes: *to do*, *doing*, *done* | what it plans to do, and how far it got |
| **Card** (click a coworker) | what it's doing, to-do progress, this turn's time, waits on you today, tools used | the details of one session when you want them |
| **The other side** (pull the view down hard, or the ⚙ menu) | the floor turns over: a backwards office underneath, for the overflow or for Codex | more room, and Claude Code and Codex kept apart if you like |
| **Into the screen** (double-click a coworker at its computer, or a desk) | the camera dives into its monitor, which shows this very office, screens within screens | just for fun: how deep can you go? |
| **The corridor** (double-click the door, or walk out of it in your assistant) | an endless corridor outside, doors on both sides (lit ones, locked ones, mirrors); walk or run about it, and step through the mirrors (E) into the corridor behind them. Through the door from the overview you're a random character (a mirror shows who); in your assistant you stay her | just for fun: where does it end? |
| **Bubbles** (click a place) | what agents do at the bookshelf, whiteboard, globe, test bench, desks…, and who's there now | what the office is telling you, without reading this README |
| **Today's totals** | coworkers in, waiting on you, how long they were kept waiting today | how much of your agents' time went to waiting on you |
| **This week** (click "Kept waiting") | the week's waiting against the week before, day by day, by the hour it began and by project, and what share of their work time it was | when and where you hold your agents up, so you can change it |
| **Office log** | who came in, who sent a helper, who finished | what just happened |
| **Idle life** | mostly on its phone or sneaking a game at its desk; sometimes coffee, a chat, the sofa, a stretch | who's free for a new task |
| **The door** | a new session walks in; a finished one walks out | when sessions start and end |
| **Helpers** | sub-agents run off to do their part | it split the work and runs pieces in parallel |
| **Mini window / Mac app** | a small office above all your windows; double-click for the full one | keep it in the corner of your eye without it getting in the way |

### Made for the corner of your screen

- **Look anywhere** — scroll (or pinch) to zoom in on whatever the pointer is over, right up to the books on the shelf; drag to go all the way round the office (a wall in the way fades so you can see in); right-drag or shift-drag to move about. The keyboard works too: arrows or W/A/S/D slide the view, Q/E turn it, +/- zoom. Press **Esc** (or R) and the view glides back to the whole office. If you've gone somewhere well away from it and stayed there a while, a faint **⤺ Back to the whole office** hint fades in at the top as a reminder (a nudge of the view doesn't bring it up). (Esc closes an open card, bubble or menu first.)
- **⧉ Pop out** — an always-on-top mini window (Chrome / Edge 116+) to keep next to your editor.
- **🔔 Alerts** — three levels on one button. **Only what others miss** (the default): Claude's desktop app and Codex notify you themselves, so the office doesn't chime again for them; it chimes and notifies only for Claude Code in a terminal or an editor. **All**: a chime when someone starts waiting on you, a notification when the page is out of sight, another on strike, and a completion alert when you’re away from the session. On macOS, turns of 30 seconds or more also chime while you’re viewing the session. **Off**. Whatever the level (but off), on Mondays one notification sums up the week before; click it for the week page.
- **Today's totals** — how long your agents were kept waiting today, kept across restarts.
- **📊 This week** — click "Kept waiting": how long your agents waited on you this week and how that compares with last week, each day, the hours you hold them up most, the projects that wait longest, and the numbers as a table.
- **Day and night** — on the office's wall clock (a day in 24 minutes) or your own; nights stay light.
- **English and 中文** — follows your browser; the button by the status badge switches it.
- **Light on your laptop** — it draws less when nothing moves and nothing at all when hidden; works offline.

Approval waits are estimated from the request-to-result interval minus tool execution time when the host reports it. Other approval waits count as duration unknown. The week page shows intervals still open at session or helper closure separately. Parallel agents accumulate time independently. Older totals keep their original timing.

### Privacy

Everything stays on your computer. The hook relay sends a server on `127.0.0.1` only what the office shows:

- session ids, folder names, tool names and short labels (a file's name, a host, the description Claude gives a command), and where Claude Code runs (terminal, editor or desktop app: only so the office knows whether to chime)
- for shell commands, their **kind** (test, build, install, git, look) — never the command itself
- for approvals, a **risk** judged inside the relay ("deletes files") — still never the command
- the question or plan title you're asked about, and each to-do step's title (clipped) and status

The server reads conversation titles locally (Claude Code's session log and list, Codex's session index) and keeps daily totals in `~/.officepals/stats.json` — numbers, plus how long each project folder waited on you (for the week page). Prompts, code and tool output never leave your agents. The hooks run in the background and never slow them down.

### How it works

```
Claude Code / Codex ──hooks──▶ relay (node, async) ──HTTP──▶ local server ──SSE──▶ the office (three.js)
```

No dependencies beyond Node: the relay and server are plain Node.js, the office is one page with three.js bundled in. Tested on macOS.

<details><summary>Build and test from source</summary>

Use Node.js 18+ and the Xcode Command Line Tools.

```bash
git clone https://github.com/guluguludog0-commits/officepals.git
cd officepals
npm test
bash mac/build.sh
```

For local development, run `node bin/officepals.mjs --demo` or add `?time=21` to preview an hour of the day.
</details>

### Roadmap

- [x] Live 3D office from Claude Code hooks: moods, strike, approvals
- [x] What each one is doing: titles, stations by kind of work, to-do whiteboard, turn clock, cards
- [x] Alerts, pop-out, done chimes, risk hints, today's totals
- [x] Room for twenty (ten on each side of the floor), a door, idle life, day and night
- [x] Codex (CLI and app)
- [x] This week's page: how long did your agents wait on you, when, and on which projects?
- [ ] More agents: Gemini CLI, …

See [CHANGELOG.md](CHANGELOG.md) for what changed in each release.

### Credits

- Inspired by [Pixel Agents](https://github.com/pixel-agents-hq/pixel-agents), which first turned coding agents into office characters.
- Built with [three.js](https://threejs.org/) and [three-vrm](https://github.com/pixiv/three-vrm) (MIT, pixiv).
- The coworkers are pixiv's VRoid sample avatars: AvatarSample A, B and K (VRoid Studio presets, free for commercial use and redistribution) and Sendagaya Shino (CC0), plus teoteome / てお's short purple-haired girl ([BOOTH](https://booth.pm/ja/items/2505579)) and long-haired maid in black and white ([BOOTH shop](https://teoteome.booth.pm/)), both CC0. Your assistant at the pink desk is pixiv's AvatarSample M, the blue-and-white maid (same VRoid terms). All shrunk for the office. They are not under this project's MIT license; their terms are in [web/models/LICENSE.md](web/models/LICENSE.md).

---

## 中文

### 为什么用它

一个 Claude Code 或 Codex 会话很好管，终端里写得清清楚楚。麻烦出在同时开三四个的时候：

- 一个弹出了"要不要允许执行这条命令"，你没看到，它就干等了二十分钟；
- 一个其实十分钟前就做完了，你还以为它在忙；
- 一个在跑测试，你不知道是不是该等它。

同时开好几个 Agent 时，**真正的瓶颈是你的注意力**：它们在等你批准、回答、给下一个指令，你却在别的窗口里。想知道它们的状态，只能一个个终端切过去看。

officepals 把这件事变成"扫一眼"：桌面角落一个小窗，谁在忙、谁闲着、谁在等你，看小人在哪、在做什么动作就知道，不用切窗口，也不用读文字。

一句话：**同时开好几个 AI 编程助手时，用一个小办公室告诉你：谁在忙、谁做完了、谁在等你，让 Agent 不再白白等你。**

### 它的价值

1. **不让 Agent 白等你**：等你的同事会走到你的工位旁，越等越着急，一直摆在你眼前，但不会再多响一声：Claude 桌面端和 Codex 自己已经会通知你，officepals 只给没人提醒你的会话（终端、编辑器里跑的 Claude Code）出声。“今日干等”汇总可计时的等待；本周统计页能看出是哪几天、哪个钟点、哪个项目最容易卡在你这里，每周一还会推一条上周小结。
2. **随时知道每个会话在干哪一类活**：跑测试、提交代码、装依赖、改代码，看它站在哪就知道，不用读日志。
3. **为"一个人同时管好几个 Agent"而做**：这是 AI 编程现在的方向；Claude Code 和 Codex、终端里的和应用里的，都汇总在一个地方。每个应用的角标只管自己的会话，办公室能一眼看全所有会话，以及每个都在干什么。
4. **隐私友好**：全在你的电脑上运行，只用"在用什么工具、哪一类活"这样的标签。你的代码、命令内容和对话都不会离开电脑。
5. **等 Agent 不再无聊**：玩手机摸鱼、在工位偷偷打游戏、喝咖啡、闲聊、罢工，像养了一个小办公室，让人愿意一直开着，也愿意截图给别人看。

**它不做什么：** 不显示具体改了哪几行代码、命令输出了什么（那些还是看终端）；批准或回答也还是回终端操作，不能在小人身上点。它负责的是：告诉你**在干哪一类活**、**需不需要你**，并且第一时间告诉你。

### 安装 Mac 版

OfficePals 支持 Apple 芯片 Mac。安装包自带 Node.js。

1. 从 [Releases](https://github.com/guluguludog0-commits/officepals/releases/latest) 下载 `officepals-<版本>-arm64.dmg`，把 officepals 拖进"应用程序"。
2. 这个应用还没有经过苹果签名，第一次打开时 macOS 会提示"无法验证开发者"。打开**系统设置 → 隐私与安全性**，往下翻，点**仍要打开**（只需一次）。
3. 第一次运行会询问是否添加 hooks，之后它会出现在程序坞和菜单栏里：
   - **小窗**浮在其他窗口上方，没有标题栏；拖顶部边缘移动，拖右下角调整大小；双击小窗（或点 ↗）会平滑放大成完整办公室，× 隐藏；
   - **大窗**左上角红黄绿旁边有"缩成小窗"按钮（⌘1），关掉大窗也会平滑缩回小窗；大小窗显示的是同一个办公室；
   - **程序坞图标**显示等待人数。助理头像上的「!」代表有人在等你，✓ 代表有任务完成、还没看过。点图标会切到等待最久的会话所在的应用；没人等待时，会切到一个有完成提醒的应用。应用未知或没有提醒时，点图标就打开办公室。点击 ✓ 并成功切到宿主应用后，本次完成提醒标为已看；还有其他完成提醒时，✓ 会继续显示。前台窗口能唯一匹配到一个会话时，只把该会话的完成提醒标为已看。无法识别窗口时，可以打开对应同事的卡片，或给它发起下一轮任务来标为已看。气泡不发声，关闭提醒时隐藏；
   - **菜单栏图标**也显示这个数字；菜单里可以显示或隐藏小窗、打开办公室、切换提醒档位、添加或卸载 hooks；
   - 提醒以系统原生通知的形式弹出；默认只给没有其他应用提醒你的会话弹（见下面的"提醒"）。

**Codex 用户**需要在「设置 → Hooks」里信任 OfficePals 的 hooks，也可以在 Codex 终端里用 `/hooks`。以后想添加或卸载 hooks，可以打开 OfficePals 的菜单栏菜单。

用过旧版 **cozy-agents** 的用户，打开 Mac 版后会迁移原有 hooks 和每日统计。

### Windows 预览版

在 Windows 10 或 11 上运行 x64 WebView2 安装程序，系统需有 .NET Framework 4.8 或更新版本。如果系统缺少 WebView2，安装器会联网补装。从「开始」菜单打开 OfficePals，再在系统托盘菜单里选「添加 hooks」。安装包自带本地服务和 hooks 所需的 Node.js。升级前请从托盘退出应用，也可以在 Windows「设置」中卸载。

开发者可在 macOS 或 Linux 运行 `bash windows/build.sh` 生成安装包。构建依赖见脚本开头。

### 你会看到什么

| Agent 在… | 办公室里 |
| --- | --- |
| 读文件、搜索、看目录 | 在书架前翻书 |
| 改代码 | 坐在工位上打字，屏幕亮起来 |
| 跑测试 | 去测试台，信号灯闪黄灯，通过变绿、失败变红 |
| 用 git | 去邮筒投信，小旗子竖起来 |
| 装依赖 | 从纸箱堆里抱起一个箱子 |
| 构建、执行命令 | 在服务器机柜前操作 |
| 上网查资料 | 在地球仪旁边 |
| 写计划 | 走到白板前写上，便利贴从"待办"挪到"已完成" |
| 派出子 Agent | 身边冒出一个小助手 |
| 需要你批准或回答 | 瞬移到你的工位旁：举手，20 秒冒汗，1 分钟冒蒸汽，3 分钟躺下**罢工** |
| 一轮结束、等你的下一个指令 | 大多在摸鱼：坐在工位上玩手机，或者偷偷用电脑打游戏（屏幕上是游戏画面）；偶尔去喝咖啡、找同事聊天、窝在沙发上玩手机、在窗边伸懒腰。超过 8 分钟就一直待在工位上 |
| 会话开始或结束 | 从门口走进来或走出去 |

点一下小人，会弹出它的卡片：在干什么、待办进度、这一轮用时、等过你几次、这一轮用过哪些工具。

不知道某个地方是干什么的？**直接点它**：书架、白板、地球仪、测试台、工位、门、墙上的钟……会冒出一个气泡，告诉你 Agent 在这里做什么、现在谁在这里。

**钻进屏幕。** 双击一个正坐在电脑前的小人，或者双击任意一个工位（也可以点小人卡片右下角那个小小的 🔍，或工位气泡里的按钮）：镜头飞到那台显示器前，快贴上去的时候，屏幕里的画面一下变成了……这间办公室。穿过屏幕，你就落进了屏幕里的那间办公室，而那里又有一台显示器在播另一间办公室。能钻多深？每一层都藏着一个彩蛋，这里就不剧透了。按 Esc 浮出一层，点 **⏏ 一键回到现实** 直接回到最外面。正在偷偷打游戏的人钻不进去，只能凑近看看他在玩什么。

**把地板翻过来。** 办公室的地板背面还有一间办公室，而且有点“不对劲”：那里的一切都反着来，翻过去自己看吧：把视角拉到最高后继续用力往下拖（有一点阻力，转视角时不会误翻），整块地板就会翻过来，露出另一间。顶部按钮旁边那个小小的 **⚙** 里也能翻面，还能设置谁在背面办公：正面坐满了才去（默认），或者 Codex 在背面、Claude Code 在正面。⚙ 上出现小红点，就是另一面有人在等你。

**走出门去。** 在正面双击办公室的门（或用门气泡里的 **🚪 推门出去看看**），你会变成某一个人：每次从办公室里此刻没人在用的角色里随机挑一个（助理还坐在她的工位上）。因为只能用第一人称看，你不知道自己是谁，得找到镜子才知道。就这样走进一条没有尽头的走廊，两边全是门，一眼望不到头。W/A/S/D 或方向键自由走动，节奏和真人走路一样，按住 Shift 撒腿跑，移动鼠标看四周（像玩游戏一样，不用按住，也不显示鼠标指针；按 ⌘ 让指针回来）。大多数门是锁着的（撞上去听听里面有什么动静），有几扇门缝下面透着光，对着透光的门按 **E** 或点鼠标左键，就能打开它。还有几扇是镜子，不过你自己的门附近一面都没有，得往前走上一段才会遇到。走近就能清清楚楚地照见自己，这才知道这次出门的你长什么样。对着镜子按 **E**，就能穿过镜子，走进镜子后面的走廊：还是同一条走廊，只是左右反过来（门牌上的字也是反的，空气里有点银色）。之后不用再按 E，撞向任何一面镜子就会直接穿过去，可以在两边一直来回穿梭。如果两面镜子正好面对面，镜子里身后那扇也照得出是一面镜子，穿过去之后也确实还是镜子：一直往前走，就会一条走廊接一条走廊地穿下去。（如果是附身在助理身上从门走出来，镜子里就是她，不会换人。）走得越远越不对劲。按 Esc 或点 **⬅ 回办公室** 回到办公室。

**附身到助理身上。** 粉色工位上坐的是替你守着工位的助理（你自己不会出现在办公室里）。双击她（或者她气泡里那个小小的 👻），你就附身到她身上，她原来坐在哪就从哪起身，窗口会自动全屏（鼠标不会跑出窗口、转不动视角）。镜头跟着鼠标转，像玩游戏一样（坐着也能左右转头看看四周）。低头能看到她的手臂、围裙和裙子。在办公室里随便走（桌椅、家具和同事都会挡路，同事会给你让开），走到空工位、你的工位或沙发边按 **E** 坐下，在正面走到门边按 **E** 推门出去；走廊里的镜子能把她整个人照出来。按 **V** 切到身后视角，再按一次切回来。按 ⌘ 或 Esc 先放开鼠标（点一下画面继续看）。走路时她会转向你走的方向：按 S 会转身往回走，A/D 往两边走，不会倒着走。再按一次 Esc 回到俯视、退出全屏，她会回到你的工位上继续干活。屏幕里的前八层也可以附身助理，门会锁着。退出附身后回到当前层的俯视，再用屏幕的返回按钮浮出上一层。

**背面的门。** 走到门边按 **E** 推开门。门外有一小块地板，正前方的白板会挡住你，从任一侧踏空会触发坠落彩蛋。触发之后，正反两面的开放边缘都能走出去坠落。在空中用 **W/A/S/D** 对准下方的办公室。瞄准地板即可降落。连续错过五次，工位会把你接回座位，恢复俯视。

### 每个部分告诉你什么

| 部分 | 你看到的 | 实际告诉你什么 |
| --- | --- | --- |
| **同事** | 每个会话是办公室里的一位二次元同事（共 6 种形象；它派出去的小助手穿同款、小一号），头顶写着会话名字 | 现在开着几个会话，各是哪个任务 |
| **你的助理**（粉色那张桌子） | 替你守着工位（你自己不会出现在办公室里）：平时对着笔记本打字，偶尔看看手机、喝口咖啡、托腮想事情；同事来找你批准时，她会停下来转头看着 TA。她不是会话，不算进在岗人数。双击她就能附身，在办公室里四处走。她的笔记本屏幕是个小看板：时间、今天跑了几轮、干了多久，每位同事一个小圆点（打字时会跳）；有人等你时变成等待名单，写着谁、等了多久，越久越红；你附身带她走开后，屏幕锁屏。附身坐在她椅子上时，屏幕会画得更清晰，字看得清 | 等你的人是来找谁的；今天进展如何，扫一眼就知道 |
| **走到哪里干活** | 测试台、邮筒、纸箱堆、书架、地球仪、自己的工位（见上表） | 它在干哪一类活，看位置就懂，不用读命令 |
| **头顶标签** | 名字、当前在做的那一步、这一轮干了多久 | 进度到哪了，是不是跑得太久了 |
| **等你** | 需要你批准或回答时，它瞬间出现在你的工位旁挥手；越等越着急，3 分钟后举牌罢工 | 有人卡在你这里了，等得越久越显眼 |
| **风险提示** | 等你批准时标出这条命令看起来危不危险（"会删除文件""装依赖""联网"） | 帮你判断该不该放心点"允许" |
| **提醒** | 菜单栏和程序坞图标上显示等你的人数，程序坞图标里还会弹出助理的头像气泡（「!」或 ✓）；提示音和系统通知默认只给没有其他应用提醒的会话（可以改成全部提醒）；每周一一条周报 | 不会错过，也不会听到两遍 |
| **白板** | 每个人的待办清单贴成便利贴，分"待办 / 进行中 / 已完成" | 它打算做哪几步、做到第几步了 |
| **卡片**（点小人） | 在做什么、待办进度、这一轮用时、今天等了你几次、用过哪些工具 | 想细看某一个会话时用 |
| **另一面**（把视角用力往下拖，或在 ⚙ 菜单里） | 地板翻过来，底下还有一间“反着来”的办公室，放坐不下的人或 Codex | 人多也放得下，Claude Code 和 Codex 还能分开 |
| **钻进屏幕**（双击坐在电脑前的小人，或双击工位） | 镜头钻进它的显示器，屏幕里是这间办公室，屏幕里还有屏幕 | 纯粹好玩：你能钻多深？ |
| **走廊**（双击门，或附身助理后走出门） | 门外是一条无限长的走廊，两边都是门（透光的、锁着的、镜子）；想走就走、想跑就跑，还能穿过镜子（按 E）进到镜子后面的走廊。直接双击门出去，你是随机的某个角色（照镜子才知道是谁）；附身助理后出门，就还是助理 | 纯粹好玩：它到底有没有尽头？ |
| **气泡**（点场景里的物件） | 书架、白板、地球仪、测试台、工位等处是干什么的，现在谁在那里 | 不用看说明，也能看懂办公室在告诉你什么 |
| **今日统计** | 在岗人数、正在等你的人数、今天一共让 Agent 干等了多久 | 你今天让 Agent 白等了多少时间 |
| **本周统计**（点"今日干等"） | 这周一共干等了多久、比上周多还是少，每天的柱状图，哪个钟点、哪个项目等得最久，占它们干活时间的比例 | 你什么时候、在哪个项目上最容易拖住 Agent，好对症改 |
| **办公室动态** | 一条条滚动的记录：谁来上班、谁派了小助手、谁做完了 | 刚才都发生了什么 |
| **空闲生活** | 闲着时大多在工位上玩手机、偷偷打游戏，偶尔喝咖啡、聊天、坐沙发、伸懒腰 | 谁闲着、可以给它派新活了 |
| **门** | 开新会话时有人从门口走进来，会话结束时走出去 | 会话的开始和结束 |
| **小助手** | 会话派出的子 Agent 跑着去干活 | 它把任务拆开并行做了 |
| **小窗 / Mac 小程序** | 浮在所有窗口上的小办公室，双击放大 | 不打扰工作，余光就能看到 |

### 适合放在屏幕角落

- **随便看**：滚动滚轮（或双指捏合）就朝鼠标指着的地方放大，能一直拉近到看清书架上的书；拖动可以绕着办公室转一整圈（挡住视线的墙会自动变透明）；右键拖或按住 shift 拖可以平移。键盘也能操作：方向键或 W/A/S/D 平移，Q/E 转动，+/- 缩放。按 **Esc**（R 也行），镜头会平滑地回到能看见整间办公室的位置。如果你放大、拖远或转开了视角，并且停在那里好一会儿，画面顶部会淡淡地浮出 **⤺ 回到全景** 提醒，点它也行（只是稍微晃一下视角不会出现）。（如果开着卡片、气泡或菜单，Esc 会先把它们关掉。）
- **⧉ 悬浮小窗**：置顶的小窗（Chrome / Edge 116+），放在编辑器旁边。
- **🔔 提醒**：一个按钮，三档切换。**只补漏**（默认）：Claude 桌面端和 Codex 自己会通知你，这里就不再为它们重复出声，只给终端、编辑器里跑的 Claude Code 响提示音、弹通知。**全部**：所有会话都提醒，开始等你时响提示音，页面不在眼前时弹通知，罢工时再提醒一次，离开对应会话时收到完成提醒；在 macOS 上，即使正在看该会话，满 30 秒的任务完成时也会响铃。**关闭**。除了关闭以外，每周一会推一条上周小结，点开就是本周统计页。
- **今日统计**：今天 Agent 一共干等了你多久，重启也不清零。
- **📊 本周统计**：点"今日干等"打开。这周 Agent 一共干等了你多久、和上周比多了还是少了，每天各等了多久，哪个钟点最容易卡住，哪个项目等得最久，还能展开成数据表。
- **昼夜变化**：跟着办公室墙上的钟（24 分钟一整天）或你电脑的时间；夜里也不压抑。
- **中英文界面**：默认跟随浏览器，左上角按钮可以切换。
- **不费电**：画面不动时降低帧率，看不见时完全不画；断网也能用。

宿主提供工具执行耗时时，授权等待按请求到结果的间隔减去执行耗时估算。其余授权等待只计次数，时长未知。周报单列会话或子 Agent 关闭时仍挂起的次数和观察时长。并行 Agent 分别累计，旧版汇总保留原口径。

### 隐私

所有数据只在你的电脑上。hook 中转脚本只把办公室要显示的东西发给本机（`127.0.0.1`）上的服务器：

- 会话 id、文件夹名、工具名和简短标签（文件名、网站域名、Claude 给命令写的说明），以及 Claude Code 在哪里运行（终端、编辑器还是桌面端，只用来判断要不要出声）
- 终端命令只发**类型**（测试、构建、装依赖、git、查看），从不发命令本身
- 需要你批准时，附上中转脚本在本地判断出的**风险**（如"会删除文件"），同样不发命令本身
- 向你提的问题、计划标题，以及每一步待办的标题（截短）和状态

会话标题由服务器在本地读取（Claude Code 的会话记录和会话列表、Codex 的会话索引）。每天的统计只记数字，外加每个项目文件夹等了你多久（给本周统计页用），存在 `~/.officepals/stats.json`。提示词、代码和工具输出从不离开你的 Agent。hooks 在后台运行，不会拖慢它们。

### 工作原理

```
Claude Code / Codex ──hooks──▶ 中转脚本（node，后台运行）──HTTP──▶ 本地服务器 ──SSE──▶ 办公室页面（three.js）
```

除了 Node.js 不依赖任何东西：中转脚本和服务器是纯 Node.js，办公室是一个网页，three.js 已打包在内。目前在 macOS 上测试。

各版本的改动见 [CHANGELOG.md](CHANGELOG.md)。

### 致谢

- 灵感来自 [Pixel Agents](https://github.com/pixel-agents-hq/pixel-agents)，它最早把编程 Agent 变成了办公室里的角色。
- 用 [three.js](https://threejs.org/) 和 [three-vrm](https://github.com/pixiv/three-vrm)（MIT，pixiv）做成。
- 同事们是 pixiv 的 VRoid 官方样板角色：AvatarSample A、B、K（VRoid Studio 预设，可免费商用和再分发）和 Sendagaya Shino（CC0），以及 teoteome / てお 的短紫发女孩（[BOOTH](https://booth.pm/ja/items/2505579)）和黑白长发女仆（[BOOTH 店铺](https://teoteome.booth.pm/)），都是 CC0。粉色工位上的助理是 pixiv 的 AvatarSample M，那位蓝白女仆装的长发女孩（同样是 VRoid 样板条款）。都为办公室做了压缩。它们不适用本项目的 MIT 许可，各自的条款见 [web/models/LICENSE.md](web/models/LICENSE.md)。

## License

[MIT](LICENSE), except the character models in `web/models/` (see [web/models/LICENSE.md](web/models/LICENSE.md)).
