// Vercel serverless entry point. Grok connects to https://<deployment>/mcp/<BRIDGE_SECRET>.
import { timingSafeEqual } from "node:crypto";
import { handleMessage } from "../lib/bridge.js";

function secretOk(given, expected) {
  if (!expected || expected.length < 24 || typeof given !== "string") return false;
  const a = Buffer.from(given), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export default async function handler(req, res) {
  const env = process.env;
  if (!env.CLAUDE_ROUTINE_ID || !env.CLAUDE_ROUTINE_TOKEN) {
    return res.status(500).json({ error: "Bridge is not configured (missing routine env vars)." });
  }
  if (!secretOk(req.query?.key, env.BRIDGE_SECRET)) {
    return res.status(404).json({ error: "Not found" });
  }
  if (req.method === "GET" || req.method === "DELETE") {
    // Stateless server: no SSE stream and no sessions to end.
    res.setHeader("Allow", "POST");
    return res.status(405).end();
  }
  if (req.method !== "POST") return res.status(405).end();

  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch {
      return res.status(400).json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
    }
  }
  const batch = Array.isArray(body);
  const out = (await Promise.all((batch ? body : [body]).map((m) => handleMessage(m, env)))).filter(Boolean);
  if (out.length === 0) return res.status(202).end(); // only notifications
  return res.status(200).json(batch ? out : out[0]);
}
