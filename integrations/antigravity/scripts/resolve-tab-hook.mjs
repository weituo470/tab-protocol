import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Antigravity PreInvocation Hook for the `tab-next-step` global plugin (v1.1.0).
 *
 * Deterministically resolves `TAB` and `TAB + adjustment` commands from the
 * immediately preceding assistant turn in `transcript.jsonl` (falling back to
 * `transcript_full.jsonl` when `content` is truncated), while staying strictly
 * idempotent across:
 *   1. Normal follow-up invocations within a turn (`invocationNum > 0`)
 *   2. Transient error retries / server restarts where `invocationNum` resets to 0
 *      after `<TAB_HOOK_RESOLVED>` / `<TAB_HOOK_NO_PREDICTION>` was already injected
 *   3. Multi-tool long turns with intermediate progress narration (`tool_calls.length > 0`)
 *   4. Subagent / background task / timer wakeups where `lastUserInput` is still
 *      a previous `TAB` message
 */

function readStdin() {
  return new Promise((resolve) => {
    const chunks = [];
    process.stdin.on("data", (chunk) => chunks.push(chunk));
    process.stdin.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    process.stdin.on("error", () => resolve(""));
  });
}

export function unwrapUserRequest(raw) {
  if (typeof raw !== "string") return "";
  const m = raw.match(/<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/i);
  return (m ? m[1] : raw).trim();
}

function normalizeText(raw) {
  return unwrapUserRequest(raw).replace(/\r\n/g, "\n").trim();
}

/**
 * Matches pure `TAB` or `TAB` + adjustment while never matching ordinary words
 * like `table`, `tablet`, `tabs`, or `tabulate`.
 */
export function parseTabCommand(rawInput) {
  const clean = normalizeText(rawInput);
  if (!clean) return null;
  const match = clean.match(/^tab(?=$|[\s,，:：;；!！.。、+＋\-—])([\s\S]*)$/i);
  if (!match) return null;
  const adjustment = match[1].replace(/^[\s,，:：;；!！.。、+＋\-—]+/, "").trim();
  return { raw: clean, adjustment };
}

export function extractTabBlock(markdown) {
  if (typeof markdown !== "string" || !markdown) return null;

  // Primary: match the protocol heading (`TAB` 预测下一步 ... ```text ... ```),
  // allowing an optional blank line between heading and fenced block.
  const headedRegex =
    /(?:\*\*`?TAB`?\s*预测下一步\*\*|`TAB`\s*预测下一步|TAB\s*预测下一步)[^\n]*(?:[ \t]*\r?\n){1,2}```(?:text|txt)?[ \t]*\r?\n([\s\S]*?)\r?\n```/gi;
  let lastMatch = null;
  let m;
  while ((m = headedRegex.exec(markdown)) !== null) {
    lastMatch = m[1].trim();
  }
  if (lastMatch) return lastMatch;

  // Secondary fallback: trailing fenced ```text block if the reply mentions TAB near the end
  const tailWindow = markdown.slice(-2400);
  if (/\bTAB\b/i.test(tailWindow)) {
    const fencedRegex = /```(?:text|txt)[ \t]*\r?\n([\s\S]*?)\r?\n```/gi;
    while ((m = fencedRegex.exec(tailWindow)) !== null) {
      lastMatch = m[1].trim();
    }
    if (lastMatch) return lastMatch;
  }

  return null;
}

function parseJsonlEntries(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return [];
  const raw = fs.readFileSync(filePath, "utf8");
  const lines = raw.split(/\r?\n/);
  const entries = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    try {
      entries.push(JSON.parse(line));
    } catch {
      // skip malformed/in-progress trailing line
    }
  }
  return entries;
}

function lookupFullContent(transcriptPath, targetStepIndex) {
  if (targetStepIndex === undefined || targetStepIndex === null) return null;
  try {
    const fullPath = path.join(path.dirname(transcriptPath), "transcript_full.jsonl");
    if (!fs.existsSync(fullPath)) return null;
    const entries = parseJsonlEntries(fullPath);
    for (let i = entries.length - 1; i >= 0; i--) {
      const e = entries[i];
      if (e && e.step_index === targetStepIndex && typeof e.content === "string") {
        return e.content;
      }
    }
  } catch {
    // ignore fallback errors
  }
  return null;
}

function getEntryContent(entry, transcriptPath) {
  if (!entry || typeof entry.content !== "string") return "";
  if (
    Array.isArray(entry.truncated_fields) &&
    entry.truncated_fields.includes("content") &&
    transcriptPath
  ) {
    const full = lookupFullContent(transcriptPath, entry.step_index);
    if (full) return full;
  }
  return entry.content;
}

function isTabHookSystemMessage(entry) {
  return Boolean(
    entry &&
      entry.type === "SYSTEM_MESSAGE" &&
      typeof entry.content === "string" &&
      (entry.content.includes("<TAB_HOOK_RESOLVED>") ||
        entry.content.includes("<TAB_HOOK_NO_PREDICTION>"))
  );
}

function isModelPlannerResponse(entry) {
  return Boolean(entry && entry.source === "MODEL" && entry.type === "PLANNER_RESPONSE");
}

function hasToolCalls(entry) {
  return Boolean(entry && Array.isArray(entry.tool_calls) && entry.tool_calls.length > 0);
}

function hasNonEmptyContent(entry) {
  return Boolean(entry && typeof entry.content === "string" && entry.content.trim().length > 0);
}

function isFinalAssistantReply(entry) {
  return isModelPlannerResponse(entry) && !hasToolCalls(entry) && hasNonEmptyContent(entry);
}

/**
 * Extracts the TAB prediction from the immediately preceding assistant turn
 * bounded by `[startIdx .. endIdx]`, stopping at any earlier `USER_INPUT`.
 *
 * Prefers the latest final (tool-less) visible assistant reply so intermediate
 * progress narration emitted alongside tool calls is never misread as the final
 * answer. Falls back to the latest visible `PLANNER_RESPONSE` only if the
 * preceding turn ended without a tool-less response.
 */
function extractPredictionFromTurn(entries, endIdx, transcriptPath) {
  let fallbackVisibleEntry = null;

  for (let i = endIdx; i >= 0; i--) {
    const e = entries[i];
    if (!e) continue;
    if (e.type === "USER_INPUT") {
      break;
    }
    if (isFinalAssistantReply(e)) {
      const content = getEntryContent(e, transcriptPath);
      return extractTabBlock(content);
    }
    if (!fallbackVisibleEntry && isModelPlannerResponse(e) && hasNonEmptyContent(e)) {
      fallbackVisibleEntry = e;
    }
  }

  if (fallbackVisibleEntry) {
    const content = getEntryContent(fallbackVisibleEntry, transcriptPath);
    return extractTabBlock(content);
  }

  return null;
}

/**
 * Analyzes `transcript.jsonl` to determine whether the hook should skip (already
 * handled / mid-turn retry / background wakeup) or resolve the preceding turn's
 * TAB prediction.
 *
 * Returns:
 *   - `{ action: "skip", reason: string }`
 *   - `{ action: "resolve", prediction: string | null }`
 */
export function inspectTranscriptForTab(transcriptPath, currentUserText) {
  const entries = parseJsonlEntries(transcriptPath);
  if (entries.length === 0) {
    return { action: "resolve", prediction: null };
  }

  let newestUserIdx = -1;
  for (let i = entries.length - 1; i >= 0; i--) {
    if (entries[i] && entries[i].type === "USER_INPUT") {
      newestUserIdx = i;
      break;
    }
  }

  if (newestUserIdx === -1) {
    // No USER_INPUT recorded yet; skip if we already injected a TAB hook message.
    for (let i = entries.length - 1; i >= 0; i--) {
      if (isTabHookSystemMessage(entries[i])) {
        return { action: "skip", reason: "already_injected_no_user" };
      }
      if (isModelPlannerResponse(entries[i])) {
        return { action: "skip", reason: "turn_active_no_user" };
      }
    }
    return { action: "resolve", prediction: null };
  }

  const newestUser = entries[newestUserIdx];
  const newestUserContent = getEntryContent(newestUser, transcriptPath);
  const newestUserNormalized = normalizeText(newestUserContent);
  const currentNormalized = normalizeText(currentUserText);
  const matchesCurrentInput = newestUserNormalized === currentNormalized;

  const tail = entries.slice(newestUserIdx + 1);

  if (matchesCurrentInput) {
    // Standard Antigravity flow: the newest USER_INPUT in transcript.jsonl IS this turn.
    // If our hook already injected a TAB resolution OR the model has already produced
    // any PLANNER_RESPONSE (tool calls, intermediate progress narration, or a yielded
    // turn waiting on subagents/background tasks), we MUST NOT fire again.
    let hasTabHookInTail = false;
    let hasModelActivityInTail = false;
    for (let i = 0; i < tail.length; i++) {
      if (isTabHookSystemMessage(tail[i])) {
        hasTabHookInTail = true;
        break;
      }
      if (isModelPlannerResponse(tail[i])) {
        hasModelActivityInTail = true;
      }
    }

    if (hasTabHookInTail) {
      return { action: "skip", reason: "already_injected" };
    }
    if (hasModelActivityInTail) {
      return { action: "skip", reason: "turn_already_active_or_completed" };
    }

    // Fresh TAB turn: inspect the immediately preceding assistant turn before newestUserIdx.
    const prediction = extractPredictionFromTurn(entries, newestUserIdx - 1, transcriptPath);
    return { action: "resolve", prediction };
  }

  // Fallback path: newest USER_INPUT in transcript.jsonl is an earlier, different user
  // prompt (e.g. unflushed new TAB message or synthetic test where USER_INPUT wasn't
  // appended before PreInvocation). Prevent duplicate injection if a TAB hook message
  // already sits after the latest model response.
  for (let i = tail.length - 1; i >= 0; i--) {
    if (isTabHookSystemMessage(tail[i])) {
      return { action: "skip", reason: "already_injected_unflushed" };
    }
    if (isModelPlannerResponse(tail[i])) {
      break;
    }
  }

  const prediction = extractPredictionFromTurn(entries, entries.length - 1, transcriptPath);
  return { action: "resolve", prediction };
}

export function resolveTabHook(payload) {
  if (!payload || typeof payload !== "object") {
    return {};
  }

  // Fast path: skip normal follow-up model invocations within the same turn.
  // Note: protojson may omit default 0 as undefined, so only skip strictly > 0.
  if (typeof payload.invocationNum === "number" && payload.invocationNum > 0) {
    return {};
  }

  const parsed = parseTabCommand(payload.lastUserInput);
  if (!parsed) {
    return {};
  }

  const transcriptPath = typeof payload.transcriptPath === "string" ? payload.transcriptPath : "";
  const inspection = transcriptPath
    ? inspectTranscriptForTab(transcriptPath, parsed.raw)
    : { action: "resolve", prediction: null };

  if (inspection.action === "skip") {
    return {};
  }

  const prediction = inspection.prediction;
  let systemText;
  if (prediction) {
    if (parsed.adjustment) {
      systemText =
        `<TAB_HOOK_RESOLVED>\n` +
        `The user issued a TAB-with-adjustment command. Execute the following resolved instruction immediately (user adjustment takes highest priority; do not ask for re-confirmation unless a one-way safety redline applies):\n\n` +
        `[Previous Turn TAB Prediction]\n${prediction}\n\n` +
        `[User Adjustment (Highest Priority)]\n${parsed.adjustment}\n` +
        `</TAB_HOOK_RESOLVED>`;
    } else {
      systemText =
        `<TAB_HOOK_RESOLVED>\n` +
        `The user issued a pure TAB command. Execute the following verbatim prediction from the immediately preceding turn immediately without asking for re-confirmation (unless a one-way safety redline applies):\n\n` +
        `${prediction}\n` +
        `</TAB_HOOK_RESOLVED>`;
    }
  } else {
    systemText =
      `<TAB_HOOK_NO_PREDICTION>\n` +
      `The user issued a TAB command, but the immediately preceding assistant turn contained no TAB prediction block. Reply concisely with: "上一轮无待执行的 TAB 预测，请告诉我具体任务" and do not guess or execute an unrelated task.\n` +
      `</TAB_HOOK_NO_PREDICTION>`;
  }

  return {
    injectSteps: [
      {
        systemMessage: {
          systemMessage: systemText,
        },
      },
    ],
  };
}

async function main() {
  const rawStdin = await readStdin();
  if (!rawStdin.trim()) {
    process.stdout.write("{}");
    return;
  }

  let payload;
  try {
    payload = JSON.parse(rawStdin);
  } catch {
    process.stdout.write("{}");
    return;
  }

  const result = resolveTabHook(payload);
  process.stdout.write(JSON.stringify(result));
}

function isExecutedDirectly() {
  if (!process.argv[1]) return false;
  const entry = path.resolve(process.argv[1]);
  const self = path.resolve(fileURLToPath(import.meta.url));
  if (process.platform === "win32") {
    return entry.toLowerCase() === self.toLowerCase();
  }
  return entry === self;
}

if (isExecutedDirectly()) {
  main().catch(() => {
    process.stdout.write("{}");
  });
}
