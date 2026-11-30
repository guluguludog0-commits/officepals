# cozy-agents

**A cozy 3D office for your AI coding agents — they'll go on strike if you keep them waiting.**

[English](#english) · [中文](#中文)

> 🚧 **Work in progress.** The 3D office runs on demo data today; live Claude Code support is being built. Star the repo to follow along.

---

## English

Every Claude Code session becomes a little coworker in a tiny 3D office. They walk to the bookshelf when they read files, type at their desks when they edit code, run to the server rack when they run commands, and send little helpers off when they spawn sub-agents.

And when an agent needs **you** — a permission prompt, a question, a plan to approve — it walks over to your desk and waits. Leave it hanging and it gets impatient:

| Waiting | What you see |
| --- | --- |
| just asked | raises a hand, a patience bar appears |
| 20 s | waves harder, taps a foot, starts to sweat |
| 1 min | red in the face, jumping up and down, steaming |
| 3 min | lies down on the floor next to a **"strike!"** sign |

Approve it and it jumps up, cheers, and gets back to work.

### Try the prototype

The current prototype is a single HTML file with scripted demo agents:

```bash
npx serve prototype
```

Then open the printed URL. Drag to rotate, scroll to zoom, and click **Approve** in the corner when someone is waiting for you.

### Roadmap

- [x] 3D office prototype: walking, working, moods, strike, approvals
- [ ] Live data from Claude Code hooks (sessions, tools, sub-agents, permission waits)
- [ ] One-command start: `npx cozy-agents`
- [ ] How long did your agents wait on you? Daily stats
- [ ] More agents: Codex, Gemini CLI, …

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

> 🚧 项目开发中：目前的 3D 办公室运行的是演示数据，接入真实 Claude Code 的功能正在开发。

## License

[MIT](LICENSE)
