import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  extractTabBlock,
  parseTabCommand,
  resolveTabHook,
} from "./resolve-tab-hook.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = path.resolve(__dirname, "..");

function makeTempTranscript(entries, fullEntries = null) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tab-hook-test-"));
  const transcriptPath = path.join(dir, "transcript.jsonl");
  const jsonl = entries.map((e) => JSON.stringify(e)).join("\n") + (entries.length ? "\n" : "");
  fs.writeFileSync(transcriptPath, jsonl, "utf8");
  if (fullEntries) {
    const fullPath = path.join(dir, "transcript_full.jsonl");
    const fullJsonl = fullEntries.map((e) => JSON.stringify(e)).join("\n") + "\n";
    fs.writeFileSync(fullPath, fullJsonl, "utf8");
  }
  return { dir, transcriptPath };
}

function cleanupDir(dir) {
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    // ignore cleanup issues
  }
}

function runHookSubprocess(payload) {
  const res = spawnSync(process.execPath, ["./scripts/resolve-tab-hook.mjs"], {
    cwd: PLUGIN_ROOT,
    input: JSON.stringify(payload),
    encoding: "utf8",
  });
  assert.equal(res.status, 0, `hook exited with ${res.status}: ${res.stderr}`);
  return JSON.parse(res.stdout);
}

function getInjectedMessage(result) {
  return result?.injectSteps?.[0]?.systemMessage?.systemMessage ?? null;
}

const SAMPLE_REPLY_WITH_TAB =
  "已完成全部检查。\n\n**`TAB` 预测下一步**（回复 `TAB` 直接执行，或复制微调）：\n```text\n运行 npm run build 验证生产构建并输出包体积报告\n```";

const SAMPLE_REPLY_NEXT_TAB =
  "生产构建通过，首屏 293 kB。\n\n**`TAB` 预测下一步**（回复 `TAB` 直接执行，或复制微调）：\n```text\n整理 Git 里程碑总览与上线前验收清单\n```";

test("parseTabCommand matches pure TAB & TAB+adjustment and rejects ordinary words", () => {
  assert.deepEqual(parseTabCommand("TAB"), { raw: "TAB", adjustment: "" });
  assert.deepEqual(parseTabCommand("tab"), { raw: "tab", adjustment: "" });
  assert.deepEqual(parseTabCommand("<USER_REQUEST>\nTab，先出方案不改代码\n</USER_REQUEST>"), {
    raw: "Tab，先出方案不改代码",
    adjustment: "先出方案不改代码",
  });
  assert.deepEqual(parseTabCommand("TAB: 改用 Python 实现"), {
    raw: "TAB: 改用 Python 实现",
    adjustment: "改用 Python 实现",
  });
  assert.equal(parseTabCommand("table layout bug"), null);
  assert.equal(parseTabCommand("tabs component"), null);
  assert.equal(parseTabCommand("tablet view"), null);
  assert.equal(parseTabCommand("请帮我重构登录模块"), null);
});

test("extractTabBlock handles standard format, blank line before fence, and CRLF", () => {
  assert.equal(
    extractTabBlock(SAMPLE_REPLY_WITH_TAB),
    "运行 npm run build 验证生产构建并输出包体积报告"
  );
  const withBlankLine =
    "完成。\r\n\r\n**`TAB` 预测下一步**（回复 `TAB` 直接执行）：\r\n\r\n```text\r\n执行单元测试并汇总覆盖率\r\n```";
  assert.equal(extractTabBlock(withBlankLine), "执行单元测试并汇总覆盖率");
});

test("resolves fresh pure TAB and TAB+adjustment turns cleanly (including omitted protojson invocationNum)", () => {
  const { dir, transcriptPath } = makeTempTranscript([
    { step_index: 1, source: "USER_EXPLICIT", type: "USER_INPUT", content: "<USER_REQUEST>\n检查项目\n</USER_REQUEST>" },
    { step_index: 2, source: "MODEL", type: "PLANNER_RESPONSE", tool_calls: [{ name: "run_command" }], content: "正在运行检查..." },
    { step_index: 3, source: "MODEL", type: "PLANNER_RESPONSE", content: SAMPLE_REPLY_WITH_TAB },
    { step_index: 4, source: "USER_EXPLICIT", type: "USER_INPUT", content: "<USER_REQUEST>\nTAB\n</USER_REQUEST>\n<ADDITIONAL_METADATA>\nnow\n</ADDITIONAL_METADATA>" },
  ]);

  try {
    // invocationNum omitted (protojson default 0)
    const resPure = resolveTabHook({
      lastUserInput: "TAB",
      transcriptPath,
    });
    const msgPure = getInjectedMessage(resPure);
    assert.ok(msgPure && msgPure.includes("<TAB_HOOK_RESOLVED>"));
    assert.ok(msgPure.includes("运行 npm run build 验证生产构建并输出包体积报告"));

    // TAB + adjustment
    const { dir: dir2, transcriptPath: tp2 } = makeTempTranscript([
      { step_index: 1, source: "USER_EXPLICIT", type: "USER_INPUT", content: "<USER_REQUEST>\n检查项目\n</USER_REQUEST>" },
      { step_index: 2, source: "MODEL", type: "PLANNER_RESPONSE", content: SAMPLE_REPLY_WITH_TAB },
      { step_index: 3, source: "USER_EXPLICIT", type: "USER_INPUT", content: "<USER_REQUEST>\nTAB，仅做 Dry-Run 不落盘\n</USER_REQUEST>" },
    ]);
    try {
      const resAdj = resolveTabHook({
        invocationNum: 0,
        lastUserInput: "TAB，仅做 Dry-Run 不落盘",
        transcriptPath: tp2,
      });
      const msgAdj = getInjectedMessage(resAdj);
      assert.ok(msgAdj && msgAdj.includes("<TAB_HOOK_RESOLVED>"));
      assert.ok(msgAdj.includes("运行 npm run build 验证生产构建并输出包体积报告"));
      assert.ok(msgAdj.includes("仅做 Dry-Run 不落盘"));
    } finally {
      cleanupDir(dir2);
    }
  } finally {
    cleanupDir(dir);
  }
});

test("skips normal follow-up model invocations within a turn (invocationNum > 0)", () => {
  const { dir, transcriptPath } = makeTempTranscript([
    { step_index: 1, source: "MODEL", type: "PLANNER_RESPONSE", content: SAMPLE_REPLY_WITH_TAB },
    { step_index: 2, source: "USER_EXPLICIT", type: "USER_INPUT", content: "<USER_REQUEST>\nTAB\n</USER_REQUEST>" },
  ]);
  try {
    assert.deepEqual(
      resolveTabHook({ invocationNum: 1, lastUserInput: "TAB", transcriptPath }),
      {}
    );
    assert.deepEqual(
      resolveTabHook({ invocationNum: 4, lastUserInput: "TAB", transcriptPath }),
      {}
    );
  } finally {
    cleanupDir(dir);
  }
});

test("REGRESSION #1: skips duplicate injection on retry/restart after TAB_HOOK_RESOLVED (invocationNum resets to 0)", () => {
  const { dir, transcriptPath } = makeTempTranscript([
    { step_index: 948, source: "MODEL", type: "PLANNER_RESPONSE", content: SAMPLE_REPLY_WITH_TAB },
    { step_index: 949, source: "USER_EXPLICIT", type: "USER_INPUT", content: "<USER_REQUEST>\nTAB\n</USER_REQUEST>" },
    { step_index: 950, source: "SYSTEM_SDK", type: "SYSTEM_MESSAGE", content: "Injected:\n<TAB_HOOK_RESOLVED>\n运行 npm run build\n</TAB_HOOK_RESOLVED>" },
    { step_index: 951, source: "SYSTEM", type: "ERROR_MESSAGE", content: "" },
    { step_index: 952, source: "SYSTEM", type: "ERROR_MESSAGE", content: "" },
    { step_index: 962, source: "SYSTEM", type: "CHECKPOINT", content: "# Resuming from a compaction" },
  ]);
  try {
    assert.deepEqual(
      resolveTabHook({ invocationNum: 0, lastUserInput: "TAB", transcriptPath }),
      {}
    );
  } finally {
    cleanupDir(dir);
  }
});

test("REGRESSION #2: skips mid-turn retry after multi-tool intermediate progress text (no false TAB_HOOK_NO_PREDICTION)", () => {
  const { dir, transcriptPath } = makeTempTranscript([
    { step_index: 948, source: "MODEL", type: "PLANNER_RESPONSE", content: SAMPLE_REPLY_WITH_TAB },
    { step_index: 949, source: "USER_EXPLICIT", type: "USER_INPUT", content: "<USER_REQUEST>\nTAB\n</USER_REQUEST>" },
    { step_index: 950, source: "SYSTEM_SDK", type: "SYSTEM_MESSAGE", content: "<TAB_HOOK_RESOLVED>\n...\n</TAB_HOOK_RESOLVED>" },
    { step_index: 963, source: "MODEL", type: "PLANNER_RESPONSE", tool_calls: [{ name: "update_steps" }, { name: "run_command" }], content: "" },
    { step_index: 974, source: "MODEL", type: "PLANNER_RESPONSE", tool_calls: [{ name: "edit_file" }], content: "已完成预览服务重启；接下来更新三大文档。" },
    { step_index: 980, source: "MODEL", type: "PLANNER_RESPONSE", tool_calls: [{ name: "run_command" }, { name: "manage_task" }], content: "三大核心文档已更新；接下来执行类型校验与提交。" },
    { step_index: 985, source: "SYSTEM", type: "ERROR_MESSAGE", content: "" },
    { step_index: 986, source: "SYSTEM", type: "ERROR_MESSAGE", content: "" },
  ]);
  try {
    assert.deepEqual(
      resolveTabHook({ invocationNum: 0, lastUserInput: "TAB", transcriptPath }),
      {}
    );
  } finally {
    cleanupDir(dir);
  }
});

test("REGRESSION #2b: skips mid-turn retry with tool progress text even if hook did not inject earlier", () => {
  const { dir, transcriptPath } = makeTempTranscript([
    { step_index: 10, source: "MODEL", type: "PLANNER_RESPONSE", content: SAMPLE_REPLY_WITH_TAB },
    { step_index: 11, source: "USER_EXPLICIT", type: "USER_INPUT", content: "<USER_REQUEST>\nTAB\n</USER_REQUEST>" },
    { step_index: 12, source: "MODEL", type: "PLANNER_RESPONSE", tool_calls: [{ name: "run_command" }], content: "正在编译中..." },
    { step_index: 13, source: "SYSTEM", type: "ERROR_MESSAGE", content: "" },
  ]);
  try {
    assert.deepEqual(
      resolveTabHook({ invocationNum: 0, lastUserInput: "TAB", transcriptPath }),
      {}
    );
  } finally {
    cleanupDir(dir);
  }
});

test("REGRESSION #3: skips subagent / background task wakeup after a TAB turn yielded", () => {
  const { dir, transcriptPath } = makeTempTranscript([
    { step_index: 667, source: "MODEL", type: "PLANNER_RESPONSE", content: SAMPLE_REPLY_WITH_TAB },
    { step_index: 669, source: "USER_EXPLICIT", type: "USER_INPUT", content: "<USER_REQUEST>\nTAB\n</USER_REQUEST>" },
    { step_index: 670, source: "SYSTEM_SDK", type: "SYSTEM_MESSAGE", content: "<TAB_HOOK_RESOLVED>\n...\n</TAB_HOOK_RESOLVED>" },
    { step_index: 671, source: "MODEL", type: "PLANNER_RESPONSE", tool_calls: [{ name: "invoke_subagent" }], content: "" },
    { step_index: 676, source: "MODEL", type: "PLANNER_RESPONSE", content: "已派发子代理执行，完成后会立即汇报。" },
    { step_index: 677, source: "SYSTEM", type: "SYSTEM_MESSAGE", content: "Subagent finished with result..." },
  ]);
  try {
    assert.deepEqual(
      resolveTabHook({ invocationNum: 0, lastUserInput: "TAB", transcriptPath }),
      {}
    );
  } finally {
    cleanupDir(dir);
  }
});

test("consecutive TAB turns resolve Turn 1's final reply and ignore Turn 1's intermediate tool narration", () => {
  const { dir, transcriptPath } = makeTempTranscript([
    { step_index: 948, source: "MODEL", type: "PLANNER_RESPONSE", content: SAMPLE_REPLY_WITH_TAB },
    { step_index: 949, source: "USER_EXPLICIT", type: "USER_INPUT", content: "<USER_REQUEST>\nTAB\n</USER_REQUEST>" },
    { step_index: 950, source: "SYSTEM_SDK", type: "SYSTEM_MESSAGE", content: "<TAB_HOOK_RESOLVED>\n...\n</TAB_HOOK_RESOLVED>" },
    { step_index: 980, source: "MODEL", type: "PLANNER_RESPONSE", tool_calls: [{ name: "run_command" }], content: "正在构建..." },
    { step_index: 1003, source: "MODEL", type: "PLANNER_RESPONSE", content: SAMPLE_REPLY_NEXT_TAB },
    { step_index: 1004, source: "USER_EXPLICIT", type: "USER_INPUT", content: "<USER_REQUEST>\nTAB\n</USER_REQUEST>" },
  ]);
  try {
    const res = resolveTabHook({ invocationNum: 0, lastUserInput: "TAB", transcriptPath });
    const msg = getInjectedMessage(res);
    assert.ok(msg && msg.includes("<TAB_HOOK_RESOLVED>"));
    assert.ok(msg.includes("整理 Git 里程碑总览与上线前验收清单"));
    assert.ok(!msg.includes("npm run build"));
  } finally {
    cleanupDir(dir);
  }
});

test("emits TAB_HOOK_NO_PREDICTION when previous turn omitted TAB block (never leaks stale earlier turn)", () => {
  const { dir, transcriptPath } = makeTempTranscript([
    { step_index: 1, source: "MODEL", type: "PLANNER_RESPONSE", content: SAMPLE_REPLY_WITH_TAB },
    { step_index: 2, source: "USER_EXPLICIT", type: "USER_INPUT", content: "<USER_REQUEST>\n帮我选架构\n</USER_REQUEST>" },
    { step_index: 3, source: "MODEL", type: "PLANNER_RESPONSE", content: "这里有两个互斥方向，请你先确认选择 A 还是 B？" },
    { step_index: 4, source: "USER_EXPLICIT", type: "USER_INPUT", content: "<USER_REQUEST>\nTAB\n</USER_REQUEST>" },
  ]);
  try {
    const res = resolveTabHook({ invocationNum: 0, lastUserInput: "TAB", transcriptPath });
    const msg = getInjectedMessage(res);
    assert.ok(msg && msg.includes("<TAB_HOOK_NO_PREDICTION>"));
    assert.ok(!msg.includes("npm run build"));
  } finally {
    cleanupDir(dir);
  }
});

test("recovers verbatim TAB block from transcript_full.jsonl when content is truncated", () => {
  const { dir, transcriptPath } = makeTempTranscript(
    [
      { step_index: 10, source: "USER_EXPLICIT", type: "USER_INPUT", content: "<USER_REQUEST>\n长任务\n</USER_REQUEST>" },
      {
        step_index: 11,
        source: "MODEL",
        type: "PLANNER_RESPONSE",
        truncated_fields: ["content"],
        content: "超长报告前缀...[truncated]",
      },
      { step_index: 12, source: "USER_EXPLICIT", type: "USER_INPUT", content: "<USER_REQUEST>\nTAB\n</USER_REQUEST>" },
    ],
    [
      {
        step_index: 11,
        source: "MODEL",
        type: "PLANNER_RESPONSE",
        content: "超长报告全文...\n\n**`TAB` 预测下一步**（回复 `TAB` 直接执行）：\n```text\n从 transcript_full 精确还原的下一步指令\n```",
      },
    ]
  );
  try {
    const res = resolveTabHook({ invocationNum: 0, lastUserInput: "TAB", transcriptPath });
    const msg = getInjectedMessage(res);
    assert.ok(msg && msg.includes("<TAB_HOOK_RESOLVED>"));
    assert.ok(msg.includes("从 transcript_full 精确还原的下一步指令"));
  } finally {
    cleanupDir(dir);
  }
});

test("handles unflushed USER_INPUT fallback cleanly and remains idempotent on retry", () => {
  const { dir, transcriptPath } = makeTempTranscript([
    { step_index: 1, source: "USER_EXPLICIT", type: "USER_INPUT", content: "<USER_REQUEST>\n帮我写代码\n</USER_REQUEST>" },
    { step_index: 2, source: "MODEL", type: "PLANNER_RESPONSE", content: SAMPLE_REPLY_WITH_TAB },
  ]);
  try {
    const res1 = resolveTabHook({ invocationNum: 0, lastUserInput: "TAB", transcriptPath });
    const msg1 = getInjectedMessage(res1);
    assert.ok(msg1 && msg1.includes("运行 npm run build 验证生产构建并输出包体积报告"));

    // Simulate Antigravity appending the injected SYSTEM_MESSAGE then retrying with invocationNum: 0
    fs.appendFileSync(
      transcriptPath,
      JSON.stringify({
        step_index: 3,
        source: "SYSTEM_SDK",
        type: "SYSTEM_MESSAGE",
        content: msg1,
      }) + "\n",
      "utf8"
    );
    const res2 = resolveTabHook({ invocationNum: 0, lastUserInput: "TAB", transcriptPath });
    assert.deepEqual(res2, {});
  } finally {
    cleanupDir(dir);
  }
});

test("end-to-end subprocess test via exact hooks.json command on fresh turn and mid-turn retry", () => {
  const { dir, transcriptPath } = makeTempTranscript([
    { step_index: 1, source: "USER_EXPLICIT", type: "USER_INPUT", content: "<USER_REQUEST>\n初始化\n</USER_REQUEST>" },
    { step_index: 2, source: "MODEL", type: "PLANNER_RESPONSE", content: SAMPLE_REPLY_WITH_TAB },
    { step_index: 3, source: "USER_EXPLICIT", type: "USER_INPUT", content: "<USER_REQUEST>\nTAB\n</USER_REQUEST>" },
  ]);
  try {
    const freshOut = runHookSubprocess({
      invocationNum: 0,
      lastUserInput: "TAB",
      transcriptPath,
    });
    assert.ok(getInjectedMessage(freshOut)?.includes("运行 npm run build 验证生产构建并输出包体积报告"));

    // Append mid-turn progress with tool_calls and retry
    fs.appendFileSync(
      transcriptPath,
      JSON.stringify({
        step_index: 4,
        source: "MODEL",
        type: "PLANNER_RESPONSE",
        tool_calls: [{ name: "run_command" }],
        content: "正在执行构建...",
      }) + "\n",
      "utf8"
    );
    const retryOut = runHookSubprocess({
      invocationNum: 0,
      lastUserInput: "TAB",
      transcriptPath,
    });
    assert.deepEqual(retryOut, {});
  } finally {
    cleanupDir(dir);
  }
});
