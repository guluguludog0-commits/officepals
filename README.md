# officepals

**See at a glance what every AI coding agent is doing — and which one is waiting on you.**

A cozy 3D office for your Claude Code and Codex sessions. Each session is a little coworker; keep them waiting too long and they go on strike.

[English](#english) · [中文](#中文)

> Formerly **cozy-agents**. Already had it? Just run `npx officepals`: it moves your hooks and stats over. 原名 cozy-agents；之前装过的话，直接运行 `npx officepals`，会自动把 hooks 和统计搬过来。

<!-- A short GIF of the office goes here. -->

---

## English

### Why

Run three or four agents at once and you lose track: one is stuck on a permission prompt you never saw, one finished ten minutes ago, one is quietly running your tests. officepals puts them all in one small window you can keep in the corner of your screen:

- **Who needs you** — whoever is waiting walks to your desk, with what it wants and how risky it looks ("🔴 deletes files", "🟢 runs the tests"), and grows more impatient by the minute.
- **What each one is doing** — reading, editing, testing, committing, installing, browsing, each in its own spot, with its to-do list on the whiteboard and a clock on how long this turn has run.
- **When a long job is done** — a cheer, a chime, a notification.

Everything stays on your machine.

### Quick start

Needs Node.js 18+ and [Claude Code](https://docs.anthropic.com/en/docs/claude-code) and/or Codex.

```bash
npx officepals
```

The first run asks to add officepals' hooks to `~/.claude/settings.json` — and to `~/.codex/hooks.json` if Codex is installed — then opens the office at `http://127.0.0.1:4747`. Your existing settings are kept and backed up. Start a session and your new coworker walks in through the door.

**Codex:** Codex asks you to trust new hooks once. Run `/hooks` in the Codex CLI, or open Settings → Hooks in the Codex app, and trust the officepals entries.

| Command | |
| --- | --- |
| `npx officepals --demo` | scripted demo coworkers, nothing to install |
| `npx officepals status` | are the hooks installed? |
| `npx officepals uninstall` | remove the hooks (nothing else is touched) |
| `npx officepals --help` | all options |

### Mac app

Prefer an app to a terminal? **officepals for Mac** (Apple Silicon) brings its own Node.js, so there's nothing else to install.

1. Download `officepals-<version>-arm64.dmg` from [Releases](https://github.com/guluguludog0-commits/officepals/releases) and drag officepals into Applications.
2. The app isn't signed by Apple yet, so the first time macOS says it can't verify the developer. Open **System Settings → Privacy & Security**, scroll down, and click **Open Anyway** (once).
3. It asks once to add the hooks, then sits in the Dock and the menu bar:
   - a **mini window** floats above your other windows — no title bar; drag it by its top edge, resize it from the corner, ↗ opens the full office, × hides it;
   - the **Dock icon** brings the office back when you click it and shows a badge with how many agents are waiting on you;
   - the **menu bar icon** shows that count too; its menu shows or hides the mini window, opens the office, turns alerts on or off, adds or removes the hooks;
   - alerts come as native notifications.

The app and `npx officepals` share the same hooks; if an office is already running, the app uses it. Build it yourself with `mac/build.sh` (needs the Xcode Command Line Tools).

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
| is between turns | coffee, the sofa, a stretch by the window, a chat; dozes off after 8 minutes |
| starts or ends a session | walks in or out through the door |

Click a coworker for its card: what it's doing, its to-do progress, this turn's time, how often it has waited on you, and the tools it used this turn.

### Made for the corner of your screen

- **⧉ Pop out** — an always-on-top mini window (Chrome / Edge 116+) to keep next to your editor.
- **🔔 Alerts** — a chime when someone starts waiting on you, a notification when the page is out of sight, another on strike, and a "done" chime when a job of a minute or more finishes.
- **Today's totals** — how long your agents were kept waiting today, kept across restarts.
- **Day and night** — on the office's wall clock (a day in 24 minutes) or your own; nights stay light.
- **English and 中文** — follows your browser; the button by the status badge switches it.
- **Light on your laptop** — it draws less when nothing moves and nothing at all when hidden; works offline.

### Privacy

Everything stays on your computer. The hook relay sends a server on `127.0.0.1` only what the office shows:

- session ids, folder names, tool names and short labels (a file's name, a host, the description Claude gives a command)
- for shell commands, their **kind** (test, build, install, git, look) — never the command itself
- for approvals, a **risk** judged inside the relay ("deletes files") — still never the command
- the question or plan title you're asked about, and each to-do step's title (clipped) and status

The server reads conversation titles locally (Claude Code's session log and list, Codex's session index) and keeps daily totals in `~/.officepals/stats.json` — numbers only. Prompts, code and tool output never leave your agents. The hooks run in the background and never slow them down.

### How it works

```
Claude Code / Codex ──hooks──▶ relay (node, async) ──HTTP──▶ local server ──SSE──▶ the office (three.js)
```

No dependencies beyond Node: the relay and server are plain Node.js, the office is one page with three.js bundled in. Tested on macOS.

<details><summary>Run from source</summary>

```bash
git clone https://github.com/guluguludog0-commits/officepals.git
cd officepals
npm test
node bin/officepals.mjs
```

Add `?demo` for demo coworkers or `?time=21` to preview an hour of the day.
</details>

### Roadmap

- [x] Live 3D office from Claude Code hooks: moods, strike, approvals
- [x] What each one is doing: titles, stations by kind of work, to-do whiteboard, turn clock, cards
- [x] Alerts, pop-out, done chimes, risk hints, today's totals
- [x] Room for ten, a door, idle life, day and night
- [x] Codex (CLI and app)
- [ ] Daily stats page: how long did your agents wait on you this week?
- [ ] More agents: Gemini CLI, …

See [CHANGELOG.md](CHANGELOG.md) for what changed in each release.

### Credits

- Inspired by [Pixel Agents](https://github.com/pixel-agents-hq/pixel-agents), which first turned coding agents into office characters.
- Built with [three.js](https://threejs.org/).

---

## 中文

### 为什么用它

同时开三四个 Agent 时，很容易顾不过来：一个卡在你没看到的权限确认上，一个十分钟前就干完了，一个正在默默跑测试。officepals 把它们都放进一个小窗口，你可以把它放在屏幕角落：

- **谁在等你**：等你批准或回答的同事会走到你的工位旁，写着它要干什么、风险高不高（"🔴 会删除文件""🟢 运行项目代码"），等得越久越着急。
- **每个人在干什么**：读文件、改代码、跑测试、提交 git、装依赖、查资料，各有各的地方；白板上贴着它的待办清单，头顶显示这一轮干了多久。
- **长任务什么时候干完**：小人欢呼，响提示音，弹通知。

所有数据只留在你的电脑上。

### 快速开始

需要 Node.js 18+，以及 [Claude Code](https://docs.anthropic.com/en/docs/claude-code) 或 Codex（两个都有更好）。

```bash
npx officepals
```

第一次运行会询问是否把 hooks 加到 `~/.claude/settings.json`（装了 Codex 的话，也加到 `~/.codex/hooks.json`），然后打开 `http://127.0.0.1:4747`。你原有的配置会保留并备份。开一个会话，你的新同事就会从门口走进来。

**Codex：** Codex 要求新 hooks 先经你信任一次。在 Codex 命令行里输入 `/hooks`，或在 Codex 应用的"设置 → Hooks"里，把 officepals 的几条信任上。

| 命令 | |
| --- | --- |
| `npx officepals --demo` | 演示模式，不用装任何东西 |
| `npx officepals status` | 查看 hooks 装好了没有 |
| `npx officepals uninstall` | 卸载 hooks（其他配置不动） |
| `npx officepals --help` | 全部选项 |

### Mac 小程序

不想开终端？**officepals Mac 版**（Apple 芯片）自带 Node.js，不用再装别的。

1. 从 [Releases](https://github.com/guluguludog0-commits/officepals/releases) 下载 `officepals-<版本>-arm64.dmg`，把 officepals 拖进"应用程序"。
2. 这个应用还没有经过苹果签名，第一次打开时 macOS 会提示"无法验证开发者"。打开**系统设置 → 隐私与安全性**，往下翻，点**仍要打开**（只需一次）。
3. 第一次运行会询问是否添加 hooks，之后它会出现在程序坞和菜单栏里：
   - **小窗**浮在其他窗口上方，没有标题栏；拖顶部边缘移动，拖右下角调整大小，↗ 打开完整办公室，× 隐藏；
   - **程序坞图标**：点一下就把办公室叫出来，图标上的角标显示有几个 Agent 在等你；
   - **菜单栏图标**也显示这个数字；菜单里可以显示或隐藏小窗、打开办公室、开关提醒、添加或卸载 hooks；
   - 提醒以系统原生通知的形式弹出。

小程序和 `npx officepals` 用的是同一套 hooks；如果已经有办公室在运行，小程序会直接用它。想自己打包，运行 `mac/build.sh`（需要 Xcode Command Line Tools）。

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
| 一轮结束、等你的下一个指令 | 喝咖啡、坐沙发、在窗边伸懒腰、和同事闲聊；超过 8 分钟回工位打盹 |
| 会话开始或结束 | 从门口走进来或走出去 |

点一下小人，会弹出它的卡片：在干什么、待办进度、这一轮用时、等过你几次、这一轮用过哪些工具。

### 适合放在屏幕角落

- **⧉ 悬浮小窗**：置顶的小窗（Chrome / Edge 116+），放在编辑器旁边。
- **🔔 提醒**：有人开始等你时响提示音，页面不在眼前时弹通知，罢工时再提醒一次；干了一分钟以上的活完成时响"完成"提示音。
- **今日统计**：今天 Agent 一共干等了你多久，重启也不清零。
- **昼夜变化**：跟着办公室墙上的钟（24 分钟一整天）或你电脑的时间；夜里也不压抑。
- **中英文界面**：默认跟随浏览器，左上角按钮可以切换。
- **不费电**：画面不动时降低帧率，看不见时完全不画；断网也能用。

### 隐私

所有数据只在你的电脑上。hook 中转脚本只把办公室要显示的东西发给本机（`127.0.0.1`）上的服务器：

- 会话 id、文件夹名、工具名和简短标签（文件名、网站域名、Claude 给命令写的说明）
- 终端命令只发**类型**（测试、构建、装依赖、git、查看），从不发命令本身
- 需要你批准时，附上中转脚本在本地判断出的**风险**（如"会删除文件"），同样不发命令本身
- 向你提的问题、计划标题，以及每一步待办的标题（截短）和状态

会话标题由服务器在本地读取（Claude Code 的会话记录和会话列表、Codex 的会话索引）。每天的统计只记数字，存在 `~/.officepals/stats.json`。提示词、代码和工具输出从不离开你的 Agent。hooks 在后台运行，不会拖慢它们。

### 工作原理

```
Claude Code / Codex ──hooks──▶ 中转脚本（node，后台运行）──HTTP──▶ 本地服务器 ──SSE──▶ 办公室页面（three.js）
```

除了 Node.js 不依赖任何东西：中转脚本和服务器是纯 Node.js，办公室是一个网页，three.js 已打包在内。目前在 macOS 上测试。

各版本的改动见 [CHANGELOG.md](CHANGELOG.md)。

## License

[MIT](LICENSE)
