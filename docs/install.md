# Install · 安装

> **Type the three letters `TAB` and press Enter. Do not press the Tab key**, which most CLIs use for autocompletion.
> **输入三个字母 `TAB` 再回车，不是按 Tab 键**：大多数 CLI 里 Tab 键被自动补全占用了。

Always **append** the protocol to an existing instruction file. Never overwrite it.
写入时一律**追加到已有指令文件的末尾**，不要覆盖原有内容。

Pick a language and version / 选择语言和版本：
- `spec/tab-v1.en.md` · `spec/tab-v1.zh-CN.md` (stable / 稳定版)
- `spec/tab-v2.en.md` · `spec/tab-v2.zh-CN.md` (draft / 草案)
- `spec/compact.md` (for character-limited bots / 字数受限时)

The examples below use v1 in English. Swap in the file you want.
下面的示例以 v1 英文版为例，换成你需要的文件即可。

---

## Codex CLI

| Scope 范围 | File 文件 |
|---|---|
| Global 全局 | `~/.codex/AGENTS.md` (Windows: `%USERPROFILE%\.codex\AGENTS.md`) |
| Project 项目 | `AGENTS.md` at the repo root / 仓库根目录 |

```bash
cat spec/tab-v1.en.md >> ~/.codex/AGENTS.md
```
```powershell
Get-Content spec\tab-v1.en.md | Add-Content "$HOME\.codex\AGENTS.md"
```

## Claude Code

| Scope 范围 | File 文件 |
|---|---|
| Global 全局 | `~/.claude/CLAUDE.md` |
| Project 项目 | `CLAUDE.md` at the repo root / 仓库根目录 |

Append the text, or reference the file with an import line so updates propagate automatically:
追加全文，或者用一行导入语句引用文件，这样协议更新后会自动生效：

```markdown
@~/tab-protocol/spec/tab-v1.en.md
```

## Gemini CLI

| Scope 范围 | File 文件 |
|---|---|
| Global 全局 | `~/.gemini/GEMINI.md` |
| Project 项目 | `GEMINI.md` at the repo root / 仓库根目录 |

```bash
cat spec/tab-v1.en.md >> ~/.gemini/GEMINI.md
```

## Antigravity

**Recommended: install the plugin.** It includes the rule plus a `PreInvocation` hook that reads the previous reply's TAB block straight from the conversation transcript and injects it verbatim. TAB therefore keeps resolving correctly after context compaction, retries, and long multi-tool turns.
**推荐：安装插件。** 插件包含规则和一个 `PreInvocation` 钩子。钩子直接从会话记录里读取上一轮的 TAB 代码块，原样注入本轮。即使上下文被压缩、请求重试或经历多工具长回合，TAB 也能准确执行。

```powershell
Copy-Item -Recurse integrations\antigravity "$HOME\.gemini\config\plugins\tab-next-step"
```
Then enable **TAB Next Step** under **Plugins**. Verify the hook with:
然后在 **Plugins** 面板中启用 **TAB Next Step**。用下面的命令验证钩子：
```bash
node --test integrations/antigravity/scripts/resolve-tab-hook.test.mjs
```

**Rules only (per project):** append the spec to the workspace `AGENTS.md` / `GEMINI.md`, or save it as `.agents/rules/tab.md`.
**只用规则（单个项目）：** 把协议追加到工作区的 `AGENTS.md` / `GEMINI.md`，或者另存为 `.agents/rules/tab.md`。

## Grok / ChatGPT / web chat bots · 网页聊天机器人

Paste the compact version from `spec/compact.md` into the bot's **custom instructions** (Grok: *Customize*; ChatGPT: *Personalization → Custom instructions*). For private bots, put it in the **system prompt**. Menu names change over time; look for "custom instructions" or "system prompt".
把 `spec/compact.md` 里的精简版粘贴到**自定义指令**里（Grok：*Customize*；ChatGPT：*个性化 → 自定义指令*）。私有 Bot 就放进**系统提示词**。各家菜单名称会变，找"自定义指令"或"系统提示词"即可。

## Cursor

Save the spec as `.cursor/rules/tab.mdc` with front matter `alwaysApply: true`.
把协议另存为 `.cursor/rules/tab.mdc`，并在文件头写 `alwaysApply: true`。

## Anything else · 其他工具

Paste the spec into the system prompt, or send it as the first message of a conversation. A rule that only lives in a chat message can be lost when the context is compacted, so prefer a config file whenever the tool supports one.
放进系统提示词，或者作为会话的第一条消息发送。只存在于聊天消息里的规则，可能在上下文压缩后丢失；工具支持配置文件时，优先写进配置文件。
