# TAB Protocol

**Press `TAB` to keep any AI agent going.** At the end of every reply, the agent writes the single best next step. You reply `TAB` and it runs that step.
**回 `TAB`，让任何 AI Agent 接着干。** Agent 每轮回复末尾都写好"最值得做的下一步"，你只要回 `TAB`，它就去执行。

Works with Codex, Claude Code, Gemini CLI, Antigravity, Cursor, Grok, ChatGPT, and any agent that accepts instructions.
适用于 Codex、Claude Code、Gemini CLI、Antigravity、Cursor、Grok、ChatGPT，以及任何能接受指令的 Agent。

[English](#english) · [简体中文](#简体中文)

---

## English

### The problem
Long agent sessions stall on the human side. After every reply you have to work out what to ask next and type it out, often a paragraph of context the agent already has. If you run several agents in parallel, that cost multiplies.

### How it works
1. Every substantive reply ends with **exactly one** next-step instruction, written in *your* voice and specific enough to execute:

   > **`TAB` Next step** (reply `TAB` to run it, or copy and tweak):
   > ```text
   > Run headless Chromium at 1280×800 and 390×844, measure horizontal overflow and computed font sizes, save screenshots, then update the README.
   > ```

2. You reply **`TAB`**, and the agent runs it with no confirmation round-trip.
3. Or reply **`TAB, plan only, no code changes`**, and your adjustment overrides the prediction.

### What makes it more than a shortcut
- **One prediction, not a menu.** The agent has to commit to its best judgment instead of handing the decision back to you.
- **Written in the user's voice.** It can be copied, edited, and reused as a prompt anywhere.
- **Safety redline.** Irreversible actions (deleting data, force-pushing, production releases, payments, credential changes) can only be predicted up to a *pre-check / dry-run*. A single `TAB` can never cross a one-way door.
- **A built-in sync metric.** The share of predictions you accept unchanged measures how well your AI anticipates you. See [real-world usage](examples/real-world.md).
- **v2 (draft): cognitive return.** Each reply also states *one thing you should understand*, asks you to *predict first* before key decisions, and offers a weekly review, so the human gets smarter along with the repository.

### Quick start (30 seconds)
Paste this into your agent's custom instructions or system prompt:
```text
Protocol: end every reply with exactly ONE concrete, executable next-step instruction written in my voice, inside a `text` code block (no menus, no vague filler). If I reply "TAB", run it right away without asking. If I reply "TAB + changes", apply my changes and run it. If there was no prediction, ask me what to do. For deleting, force-pushing, publishing, or paying, the prediction must stop at a pre-check / dry-run.
```
For persistent setup (`AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, the Antigravity plugin, Cursor rules), see **[docs/install.md](docs/install.md)**.

> Type the letters `TAB` and press Enter. Don't press the Tab key; most CLIs use it for autocompletion.

### In the wild
In its first ~2.5 days of real use: **83 TAB commands across 24 conversations, 95% accepted unchanged**, with a peak of **11 parallel conversations advanced within ~70 seconds**. [Details and a full case study →](examples/real-world.md)

---

## 简体中文

### 要解决的问题
和 Agent 的长会话，常常卡在人这一边。每轮回复之后，你都得想下一步该问什么，再把 Agent 早就知道的上下文重新敲一遍。同时开好几个 Agent 的话，这份成本还要翻倍。

### 怎么用
1. Agent 每轮实质性回复的末尾，都附上**唯一一条**下一步指令，用**你的口吻**写成，而且具体到可以直接执行：

   > **`TAB` 预测下一步**（回复 `TAB` 直接执行，或复制后修改）：
   > ```text
   > 用无头 Chromium 在 1280×800 和 390×844 下实测横向溢出和计算字号，保存截图，然后更新 README。
   > ```

2. 你回复 **`TAB`**，Agent 直接执行，不用再来回确认。
3. 也可以回复 **`TAB，先出方案不改代码`**，你的修改优先于原预测。

### 为什么它不只是一个快捷键
- **只给一条，不给选项菜单。** 逼 Agent 给出自己的最佳判断，而不是把决定推回给你。
- **用用户的口吻写。** 可以复制、修改，拿到任何地方当提示词用。
- **安全红线。** 删除数据、强制推送、生产发布、付费、改凭据这类不可逆操作，预测最多只能写到"预检 / dry-run"。回一次 TAB 永远不会跨过单向门。
- **自带同步率指标。** 你原样采纳预测的比例，衡量的是 AI 对你的预判有多准，见[真实使用记录](examples/real-world.md)。
- **v2（草案）：认知回流。** 每轮额外写一句"本轮你该理解的一件事"，关键决策前先让你预测结果，每周回看一次，让人和仓库一起变聪明。

### 30 秒上手
把这段话粘贴到 Agent 的自定义指令或系统提示词里：
```text
协议：每轮回复的末尾，用 text 代码块给出 1 条以用户口吻写的、具体可执行的下一步指令（只给一条，不写空话）。我回复"TAB"就直接执行，不用确认；我回复"TAB+补充"就按补充修改后执行；上一轮没有预测时请我说明任务。涉及删除、强推、发布、付费的步骤，预测只写到预检/dry-run 为止。
```
需要长期生效（`AGENTS.md`、`CLAUDE.md`、`GEMINI.md`、Antigravity 插件、Cursor 规则），见 **[docs/install.md](docs/install.md)**。

> 输入三个字母 `TAB` 再回车，不是按 Tab 键：大多数 CLI 里 Tab 键被自动补全占用了。

### 实战数据
真实使用的头 2.5 天里：**24 个会话共发出 83 次 TAB，其中 95% 原样采纳**；峰值是**约 70 秒内推进了 11 个并行会话**。[详细数据和完整案例 →](examples/real-world.md)

---

## Repository layout · 仓库结构

```text
spec/
  tab-v1.en.md / tab-v1.zh-CN.md    Stable protocol, drop-in text / 稳定版协议，可直接粘贴
  tab-v2.en.md / tab-v2.zh-CN.md    Draft: cognitive-return edition / 草案：认知回流版
  compact.md                        Short versions for limited bots / 给字数受限 Bot 的精简版
  tab-3.zh-CN.md                    Draft: span ladder (TA/TB/TC) + TAB*N burst / 草案：跨度分级 + 连发
docs/install.md                     Per-agent setup / 各 Agent 的安装方法
examples/real-world.md              Usage data and a case study / 使用数据与案例
integrations/antigravity/           Plugin: rule + PreInvocation hook, with tests / 插件：规则 + 钩子，含测试
```

## License · 许可
- Protocol text and docs (`spec/`, `docs/`, `examples/`, this README): **CC BY 4.0**. Free to use and adapt, with attribution.
  协议文本和文档（`spec/`、`docs/`、`examples/` 和本 README）：**CC BY 4.0**，可自由使用和改编，需署名。
- Code (`integrations/`): **MIT**, see [LICENSE](LICENSE).
  代码（`integrations/`）：**MIT**，见 [LICENSE](LICENSE)。

## Cite · 引用
See [CITATION.cff](CITATION.cff). Suggested / 建议格式：*weituo470. TAB Protocol: press TAB to continue any AI agent. 2026.*

Created by **weituo470** · 作者 **weituo470**
