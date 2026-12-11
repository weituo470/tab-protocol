# Real-world usage · 真实使用记录

All numbers below come from the author's own local Antigravity conversation logs, measured on 2026-12-12. Local paths and personal data have been removed.
以下数据都来自作者本机的 Antigravity 会话记录，统计时间为 2026-12-12，已去掉本地路径和个人信息。

## By the numbers · 数据

| Metric 指标 | Value 数值 |
|---|---|
| First `TAB` command 第一次使用 TAB | 2026-12-10 |
| Conversations that used TAB 使用过 TAB 的会话 | **24** |
| TAB commands sent 发出的 TAB 口令 | **83** in ~2.5 days / 约 2.5 天内 83 次 |
| Pure `TAB` (prediction accepted as-is) 直接回 TAB（预测原样采纳） | **79 / 83 ≈ 95%** |
| `TAB + adjustments` 带修改的 TAB | 4 |
| Share of all user messages since first use 首次使用后占全部用户消息的比例 | roughly half / 约一半 |
| Parallel peak 并行峰值 | **11 conversations TAB'd within ~70 seconds** / **约 70 秒内对 11 个会话各回了一次 TAB** |

**The pure-TAB rate works as a human–AI sync metric.** When the user accepts the prediction unchanged, the agent correctly anticipated the user's next intent. Every `TAB + adjustment` measures how far off it was.
**直接回 TAB 的比例，可以当作衡量人与 AI 同步率的指标**：用户原样采纳预测，说明 Agent 准确预判了用户的下一步意图；每一次带修改的 TAB，都量出了一次偏差。

## Case: shipping a feature with four TABs · 案例：回四次 TAB 交付一个功能

Project: *Zhijie* (知界), a Node.js cognitive-assessment web app, release v0.23 (a pluggable multi-domain learning-unit architecture).
项目：*知界*，一个 Node.js 认知测评 Web 应用，版本 v0.23（可插拔的多领域学习单元架构）。

| # | User 用户 | What the agent did 智能体做了什么 | Next prediction it offered 给出的下一步预测 |
|---|---|---|---|
| 0 | "Show me the current baseline" / "给我展示当前基线" | Re-verified the environment and ran the full test suite: **782 / 782 passing**. Listed the 7 uncommitted files. 重新核验环境，跑完全量测试：**782 / 782 通过**；列出 7 个未提交的文件 | Implement Step 4: the frontend unit switcher, with font-size and 390 px mobile constraints. 实现 Step 4：前端单元切换器，满足字号和 390px 移动端约束 |
| 1 | `TAB` | Built the switcher and extended the UI tests: **784 / 784 passing**. 实现切换器，补充 UI 测试：**784 / 784 通过** | Bump to 0.23.0 and run real-browser acceptance on desktop and mobile. 版本号升到 0.23.0，在真实浏览器里做桌面和移动端验收 |
| 2 | `TAB` | Bumped the version. The built-in browser was **unavailable**, so it **reported the blocker honestly** and cleaned up its temp server; no fake pass. 升级版本号。内置浏览器**不可用**，于是**如实报告受阻**并清理了临时服务，没有伪造通过 | Fall back to headless Chromium and measure the real layout. 改用无头 Chromium，实测真实布局 |
| 3 | `TAB` | Headless Chromium at 1280×800 and 390×844: **0 console errors, 0 page errors, 0 HTTP 5xx, 0 px horizontal overflow** across 5 mobile views. Saved screenshots and updated the README. 在 1280×800 和 390×844 下用无头 Chromium 实测：5 个移动端视图**控制台报错、页面异常、服务端 5xx 和横向溢出全部为 0**；保存截图，更新 README | Read-only `git status` / `diff --stat` preflight and a commit plan, **without committing or pushing**. 只读运行 `git status` 和 `diff --stat` 做预检，拟定提交方案，**不提交也不推送** |
| 4 | `TAB` | Ran the preflight. The pipeline **stopped at the safety redline** and left the commit decision to the human. 完成预检；流程**停在安全红线上**，把是否提交留给人来决定 | — |

Two things this case shows:
这个案例说明两件事：

1. **TAB does not mean "blindly continue."** When a step was blocked, the next prediction routed around the blocker instead of faking success.
   **TAB 不等于"无脑继续"**：某一步受阻时，下一条预测会绕开阻碍，而不是假装成功。
2. **The redline works.** Four consecutive TABs carried a feature from implementation through verification to release prep, and still never committed or pushed without the human.
   **安全红线起了作用**：连续四次 TAB，把一个功能从实现推进到验收再到发布准备，但始终没有在人不在场的情况下提交或推送。
