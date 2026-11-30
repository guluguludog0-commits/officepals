# officepals

**A cozy 3D office for your AI coding agents — they'll go on strike if you keep them waiting.**

[English](#english) · [中文](#中文)

> Formerly **cozy-agents**. Already had it? Just run `npx officepals`: it moves your hooks and stats over. 原名 cozy-agents；之前装过的话，直接运行 `npx officepals`，会自动把 hooks 和统计搬过来。

> 🚧 **Early preview** — it works, and it's still growing. Star the repo to follow along.

---

## English

Every Claude Code session becomes a little coworker in a tiny 3D office. They walk to the bookshelf when they read files, type at their desks when they edit code, run to the server rack when they run commands, and send little helpers off when they spawn sub-agents. Each one is named after its conversation's title (the one Claude Code shows in its session list), and the label over its head shows the to-do step it's on and what it's doing right now. The whiteboard on the wall carries everyone's to-do lists as sticky notes (to do, doing, done), one colour each; a new plan gets written up there first.

And when an agent needs **you** — a permission prompt, a question, a plan to approve — it walks over to your desk and waits. Leave it hanging and it gets impatient:

| Waiting | What you see |
| --- | --- |
| just asked | raises a hand, a patience bar appears |
| 20 s | waves harder, taps a foot, starts to sweat |
| 1 min | red in the face, jumping up and down, steaming |
| 3 min | lies down on the floor next to a **"strike!"** sign |

Approve it and it jumps up, cheers, and gets back to work.

### Made to sit in the corner of your screen

You won't watch it all day — it's there for a glance:

- **🔔 Alerts.** Turn them on and an agent that starts waiting on you plays a chime; if the page is out of sight you also get a system notification, and another one if it goes on strike. The tab title shows how many are waiting. When a job that took a minute or more is done, the agent cheers and you get a "done" chime and notification, so you can switch to something else meanwhile.
- **⧉ Pop out.** Shrink the office into an always-on-top mini window (Chrome / Edge 116+) and keep it next to your editor. Other browsers get a small window you can park in a corner.

### Run it

Requires Node.js 18+ and [Claude Code](https://docs.anthropic.com/en/docs/claude-code).

```bash
npx officepals
```

The first run asks to add officepals' hooks to `~/.claude/settings.json` (your existing settings are kept and backed up), then opens the office at `http://127.0.0.1:4747`. Start a Claude Code session in any terminal and your new coworker walks in.

**Codex works too.** If Codex is installed (CLI or app), the same step adds the hooks to `~/.codex/hooks.json`. Codex asks you to trust new hooks once: run `/hooks` in the Codex CLI, or open Settings → Hooks in the Codex app. Codex coworkers carry a small "Codex" tag.

- `npx officepals --demo` — scripted demo agents, no Claude Code needed
- `npx officepals uninstall` — remove the hooks again
- `npx officepals --help` — all options

The office speaks English and Chinese: it follows your browser's language, and the button next to the status badge switches it (or add `?lang=en` / `?lang=zh` to the URL).

Everything it needs ships in the package (three.js included), so it works offline.

<details><summary>Run from source</summary>

```bash
git clone https://github.com/guluguludog0-commits/officepals.git
cd officepals
node bin/officepals.mjs
```
</details>

### Privacy

Everything stays on your machine. The hook relay forwards only session ids, tool names, a short label (a file's name, a host name, the description Claude gives a command), the kind of a shell command (test, build, install, git or look, never the command itself), for a permission request how risky it looks (judged inside the relay, e.g. "deletes files"), the question or plan title it asks you about, the session's to-do list (each step's title, clipped, and its status) and the path of the session's log to a server that listens on `127.0.0.1` only. The server reads just the conversation's title from that log, locally. It also checks Claude Code's list of running sessions (`~/.claude/sessions`: session ids, folders, names, busy or idle) so that sessions already open show up at once and closed ones leave within seconds. Daily totals (how often and how long agents waited on you, how many turns they finished) are kept in `~/.officepals/stats.json`, numbers only. Prompts, code, command lines and tool output never leave Claude Code. The hooks run in the background, so they never slow it down.

### Roadmap

- [x] 3D office prototype: walking, working, moods, strike, approvals
- [x] Live data from Claude Code hooks (sessions, tools, sub-agents, permission waits)
- [x] One-command start: `npx officepals`
- [x] Six desks in two pods, plus the sofa and the whiteboard; the rest queue for a seat
- [x] What each one is working on: its title, to-do list on the whiteboard, stations by kind of work
- [x] Alerts, a pop-out window, a done chime for long jobs, risk hints on approvals
- [x] Today's totals, kept across restarts
- [ ] Daily stats page: how long did your agents wait on you this week?
- [x] A door to come and go by; day and night on the office clock (or yours)
- [x] Codex (CLI and app)
- [ ] More agents: Gemini CLI, …

### Credits

- Inspired by [Pixel Agents](https://github.com/pixel-agents-hq/pixel-agents), which first turned coding agents into office characters.
- Built with [three.js](https://threejs.org/).

---

## 中文

**给你的 AI 编程助手一间舒适的 3D 小办公室。让它们等太久，它们会罢工。**

每个 Claude Code 会话都是办公室里的一位小同事：读文件时走到书架前，改代码时坐在工位上打字，执行命令时跑去服务器机柜，派出子 Agent 时会变出一个小助手帮忙。

当 Agent 需要**你**（批准权限、回答问题、审批计划）时，它会走到你的工位旁边等着。晾着它不管，它会越来越着急：

| 等了多久 | 你会看到 |
| --- | --- |
| 刚开始 | 举手示意，头顶出现耐心条 |
| 20 秒 | 挥手、跺脚、开始冒汗 |
| 1 分钟 | 脸涨得通红，原地蹦跳，头顶冒蒸汽 |
| 3 分钟 | 躺倒在地，旁边插着「罢工！」牌子 |

点一下「批准」，它会跳起来欢呼，然后回去继续干活。

每个小人用会话标题当名字（就是 Claude Code 会话列表里显示的那个），头顶标签显示它正在做哪一步待办、手上在干什么。左墙的白板上贴着每个人的待办清单（待办 / 进行中 / 已完成），一人一种颜色；接到新计划时，小人会先走到白板前把计划写上去。

它不需要你一直盯着看，而是放在屏幕角落用余光扫一眼：

- **🔔 提醒**：开启后，有 Agent 开始等你时会响提示音；页面不在眼前时还会弹系统通知，等到罢工时再提醒一次。浏览器标签标题也会显示有几位在等你。干了一分钟以上的活完成时，小人会欢呼，同时响「完成」提示音并弹通知，等它的时候你可以放心去做别的事。
- **⧉ 悬浮小窗**：一键把办公室缩成置顶小窗（Chrome / Edge 116+），放在编辑器旁边。其他浏览器会打开一个可以拖到屏幕角落的小窗口。

界面支持中文和英文：默认跟随浏览器语言，也可以点左上角状态旁的按钮切换（或在网址后加 `?lang=zh` / `?lang=en`）。

**一条命令启动：** `npx officepals`（需要 Node.js 18+ 和 Claude Code）。第一次运行会询问是否安装 hooks，你原有的配置会保留并备份；不想用了运行 `npx officepals uninstall` 即可完整卸载。

**也支持 Codex：** 电脑上装了 Codex（命令行或桌面应用）时，会同时把 hooks 加到 `~/.codex/hooks.json`。Codex 要求新 hooks 先经你信任一次：在 Codex 命令行里输入 `/hooks`，或在 Codex 应用的"设置 → Hooks"里确认。Codex 的同事头顶会带一个小小的"Codex"标记。

所有数据只在你的电脑上，不记录提示词、代码和命令内容（终端命令只转发类型，比如"测试""git"；需要你批准时，风险由 hook 脚本在本地判断，只转发"会删除文件"这类结论；提问和审批计划会转发问题本身和计划标题）。待办清单会转发每一步的标题（截短）和状态，用来画白板。每天的统计（等了你几次、多久，完成几轮）只记数字，存在 `~/.officepals/stats.json`。会话标题由本地服务器直接从 Claude Code 的会话记录里读取，只读标题这一项。服务器还会查看 Claude Code 正在运行的会话列表（`~/.claude/sessions` 里的会话 id、文件夹、名字和忙闲状态），这样已经开着的会话一启动就能看到，关掉的会话几秒内就会离开。

## License

[MIT](LICENSE)
