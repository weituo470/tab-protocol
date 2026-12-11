# TAB Next Step (`tab-next-step`)

Global Antigravity plugin implementing the **TAB Next-Step Prediction & Instant Execution** workflow across all projects and conversations.

## What It Provides
- **Always-On Rule (`rules/AGENTS.md`)**: Instructs the agent to append **1 concrete, high-leverage next-step user instruction** inside a fenced `text` block at the end of every substantive reply, while enforcing one-way safety redlines (destructive ops, production deploys, external messages/billing, credential changes always stay at pre-check / Dry-Run).
- **Deterministic `PreInvocation` Hook (`hooks.json` + `scripts/resolve-tab-hook.mjs`)**: Runs on `invocationNum === 0` when the user sends `TAB` or `TAB + 微调`, with transcript-anchored idempotency so retries, server restarts, mid-turn multi-tool narration, and subagent/background wakeups never double-inject or emit false `<TAB_HOOK_NO_PREDICTION>` alerts. Extracts the verbatim trailing `TAB` code block from the immediately preceding final assistant reply in `transcript.jsonl` (falling back to `transcript_full.jsonl` if truncated) and injects `<TAB_HOOK_RESOLVED>`.

## Verification
```bash
node --test ./scripts/resolve-tab-hook.test.mjs
```

## Usage
- Reply `TAB` (case-insensitive) to immediately execute the previous turn's predicted next step.
- Reply `TAB，先出方案不改代码` (or any adjustment) to run the predicted step with your overrides taking top priority.
- Manage or toggle live anytime from Antigravity's **Skills & Customizations → Plugins** panel (no restart required).
