// Grok → Claude bridge: a minimal, dependency-free MCP server (Streamable HTTP,
// stateless, JSON responses). Grok calls its tools; each call fires a Claude
// Code routine through the routine's API trigger.

const SUPPORTED_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"];
const DEFAULT_VERSION = "2025-06-18";
const MAX_TEXT = 20000;

const TOOLS = [
  {
    name: "delegate_to_claude",
    description:
      "Hand a task to Claude, the user's personal assistant. Claude runs it in the " +
      "background with access to the user's Gmail, Google Calendar, Drive and other " +
      "connected apps. Claude follows the user's standing rules: it may add calendar " +
      "holds, to-dos and email drafts, but will not send messages, spend money or " +
      "delete anything without the user's approval. Write the task so it stands on its " +
      "own: who, what, when and any links or details Claude needs.",
    inputSchema: {
      type: "object",
      properties: {
        task: { type: "string", description: "What Claude should do, in full." },
        context: {
          type: "string",
          description: "Optional background: what was said, links, prior decisions.",
        },
        priority: {
          type: "string",
          enum: ["low", "normal", "urgent"],
          description: "How soon it matters. Defaults to normal.",
        },
        due: {
          type: "string",
          description: "Optional deadline, e.g. 2026-12-23 or 'Friday 5pm PT'.",
        },
      },
      required: ["task"],
    },
  },
  {
    name: "update_claude",
    description:
      "Tell Claude something it should know, without asking it to act: a decision, a " +
      "plan change, a new fact about a person or project, something the user mentioned. " +
      "Claude files it in its notes for future tasks. Batch several small updates into " +
      "one call when you can, since each call starts a Claude run.",
    inputSchema: {
      type: "object",
      properties: {
        update: { type: "string", description: "The information to pass on." },
        topic: {
          type: "string",
          description: "Optional short label, e.g. 'school', 'job search', 'Dana'.",
        },
      },
      required: ["update"],
    },
  },
];

function clip(s) {
  s = String(s ?? "").trim();
  return s.length > MAX_TEXT ? s.slice(0, MAX_TEXT) + "\n[truncated]" : s;
}

export function buildPayload(kind, args, now = new Date()) {
  const lines = ["SOURCE: Grok (via grok-bridge)", `KIND: ${kind}`, `SENT: ${now.toISOString()}`];
  if (kind === "task") {
    lines.push(`PRIORITY: ${["low", "normal", "urgent"].includes(args.priority) ? args.priority : "normal"}`);
    if (args.due) lines.push(`DUE: ${clip(args.due).slice(0, 200)}`);
    lines.push("---", "TASK:", clip(args.task));
    if (args.context) lines.push("", "CONTEXT:", clip(args.context));
  } else {
    if (args.topic) lines.push(`TOPIC: ${clip(args.topic).slice(0, 200)}`);
    lines.push("---", "UPDATE:", clip(args.update));
  }
  return lines.join("\n");
}

async function fireRoutine(text, env, fetchImpl) {
  if (!env.CLAUDE_ROUTINE_ID || !env.CLAUDE_ROUTINE_TOKEN) {
    throw new Error("the bridge has no Claude routine configured yet (CLAUDE_ROUTINE_ID / CLAUDE_ROUTINE_TOKEN).");
  }
  const res = await fetchImpl(
    `https://api.anthropic.com/v1/claude_code/routines/${encodeURIComponent(env.CLAUDE_ROUTINE_ID)}/fire`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.CLAUDE_ROUTINE_TOKEN}`,
        "anthropic-beta": env.CLAUDE_ROUTINE_BETA || "experimental-cc-routine-2026-04-01",
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ text }),
    },
  );
  const body = await res.text();
  let json = null;
  try { json = JSON.parse(body); } catch {}
  if (!res.ok) {
    const msg = json?.error?.message || body.slice(0, 300) || res.statusText;
    throw new Error(`Claude routine returned HTTP ${res.status}: ${msg}`);
  }
  return json || {};
}

function toolResult(text, isError = false) {
  return { content: [{ type: "text", text }], isError };
}

async function callTool(name, args, env, fetchImpl) {
  args = args || {};
  let kind;
  if (name === "delegate_to_claude") {
    if (!String(args.task ?? "").trim()) return toolResult("`task` is required.", true);
    kind = "task";
  } else if (name === "update_claude") {
    if (!String(args.update ?? "").trim()) return toolResult("`update` is required.", true);
    kind = "update";
  } else {
    return null;
  }
  try {
    const out = await fireRoutine(buildPayload(kind, args), env, fetchImpl);
    const url = out.claude_code_session_url;
    return toolResult(
      kind === "task"
        ? `Claude received the task and started working on it.${url ? ` Session: ${url}` : ""}`
        : `Claude received the update.${url ? ` Session: ${url}` : ""}`,
    );
  } catch (e) {
    return toolResult(`Could not reach Claude: ${e.message}`, true);
  }
}

// Handle one JSON-RPC message. Returns a response object, or null for notifications.
export async function handleMessage(msg, env, fetchImpl = fetch) {
  const isRequest = msg && typeof msg === "object" && "id" in msg && msg.id !== null;
  const reply = (result) => ({ jsonrpc: "2.0", id: msg.id, result });
  const fail = (code, message) => ({ jsonrpc: "2.0", id: isRequest ? msg.id : null, error: { code, message } });

  if (!msg || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
    return fail(-32600, "Invalid Request");
  }
  if (!isRequest) return null; // notifications (e.g. notifications/initialized)

  switch (msg.method) {
    case "initialize": {
      const asked = msg.params?.protocolVersion;
      return reply({
        protocolVersion: SUPPORTED_VERSIONS.includes(asked) ? asked : DEFAULT_VERSION,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "grok-claude-bridge", version: "1.0.0" },
        instructions:
          "Use delegate_to_claude to hand the user's tasks to Claude, and update_claude to " +
          "keep Claude informed. Claude works in the background; results appear in the " +
          "user's Gmail drafts, calendar and the 'Grok ↔ Claude log' Google Doc.",
      });
    }
    case "ping":
      return reply({});
    case "tools/list":
      return reply({ tools: TOOLS });
    case "tools/call": {
      const r = await callTool(msg.params?.name, msg.params?.arguments, env, fetchImpl);
      return r ? reply(r) : fail(-32602, `Unknown tool: ${msg.params?.name}`);
    }
    default:
      return fail(-32601, `Method not found: ${msg.method}`);
  }
}

export { TOOLS };
