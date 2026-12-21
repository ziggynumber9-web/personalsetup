import { test } from "node:test";
import assert from "node:assert/strict";
import { handleMessage, buildPayload } from "../lib/bridge.js";
import handler from "../api/mcp.js";

const env = { CLAUDE_ROUTINE_ID: "trig_TEST", CLAUDE_ROUTINE_TOKEN: "tok", BRIDGE_SECRET: "s".repeat(32) };

function fakeFetch(status = 200, body = { type: "routine_fire", claude_code_session_url: "https://claude.ai/code/session_X" }) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init });
    return { ok: status < 300, status, statusText: "x", text: async () => JSON.stringify(body) };
  };
  fn.calls = calls;
  return fn;
}

test("initialize negotiates version", async () => {
  const r = await handleMessage({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26" } }, env);
  assert.equal(r.result.protocolVersion, "2025-03-26");
  const r2 = await handleMessage({ jsonrpc: "2.0", id: 2, method: "initialize", params: { protocolVersion: "1999" } }, env);
  assert.equal(r2.result.protocolVersion, "2025-06-18");
});

test("notifications get no reply; tools/list lists two tools", async () => {
  assert.equal(await handleMessage({ jsonrpc: "2.0", method: "notifications/initialized" }, env), null);
  const r = await handleMessage({ jsonrpc: "2.0", id: 3, method: "tools/list" }, env);
  assert.deepEqual(r.result.tools.map((t) => t.name), ["delegate_to_claude", "update_claude"]);
});

test("delegate_to_claude fires the routine with the right request", async () => {
  const f = fakeFetch();
  const r = await handleMessage({ jsonrpc: "2.0", id: 4, method: "tools/call",
    params: { name: "delegate_to_claude", arguments: { task: "Draft a reply to Dana", priority: "urgent", due: "Friday" } } }, env, f);
  assert.equal(r.result.isError, false);
  assert.match(r.result.content[0].text, /session_X/);
  const { url, init } = f.calls[0];
  assert.equal(url, "https://api.anthropic.com/v1/claude_code/routines/trig_TEST/fire");
  assert.equal(init.headers.Authorization, "Bearer tok");
  assert.equal(init.headers["anthropic-beta"], "experimental-cc-routine-2026-04-01");
  const text = JSON.parse(init.body).text;
  assert.match(text, /KIND: task/); assert.match(text, /PRIORITY: urgent/); assert.match(text, /Draft a reply to Dana/);
});

test("update_claude and errors", async () => {
  const ok = await handleMessage({ jsonrpc: "2.0", id: 5, method: "tools/call",
    params: { name: "update_claude", arguments: { update: "Exam moved to Jan 8", topic: "school" } } }, env, fakeFetch());
  assert.equal(ok.result.isError, false);
  const missing = await handleMessage({ jsonrpc: "2.0", id: 6, method: "tools/call", params: { name: "update_claude", arguments: {} } }, env, fakeFetch());
  assert.equal(missing.result.isError, true);
  const http = await handleMessage({ jsonrpc: "2.0", id: 7, method: "tools/call",
    params: { name: "delegate_to_claude", arguments: { task: "x" } } }, env, fakeFetch(429, { error: { message: "rate limited" } }));
  assert.equal(http.result.isError, true); assert.match(http.result.content[0].text, /429.*rate limited/);
  const unknown = await handleMessage({ jsonrpc: "2.0", id: 8, method: "tools/call", params: { name: "nope" } }, env);
  assert.equal(unknown.error.code, -32602);
});

test("tool call without routine config returns a clear error", async () => {
  const r = await handleMessage({ jsonrpc: "2.0", id: 9, method: "tools/call",
    params: { name: "update_claude", arguments: { update: "x" } } }, { BRIDGE_SECRET: env.BRIDGE_SECRET }, fakeFetch());
  assert.equal(r.result.isError, true); assert.match(r.result.content[0].text, /no Claude routine configured/);
});

test("payload truncates long text", () => {
  const p = buildPayload("update", { update: "a".repeat(30000) });
  assert.ok(p.length < 20200 && p.endsWith("[truncated]"));
});

function mockRes() {
  const r = { code: 0, body: undefined, headers: {} };
  r.status = (c) => { r.code = c; return r; };
  r.json = (b) => { r.body = b; return r; };
  r.end = () => r;
  r.setHeader = (k, v) => { r.headers[k] = v; };
  return r;
}

test("HTTP handler checks the secret and handles notifications", async () => {
  Object.assign(process.env, env);
  let res = mockRes();
  await handler({ method: "POST", query: { key: "wrong" }, body: {} }, res);
  assert.equal(res.code, 404);
  res = mockRes();
  await handler({ method: "POST", query: { key: env.BRIDGE_SECRET }, body: { jsonrpc: "2.0", method: "notifications/initialized" } }, res);
  assert.equal(res.code, 202);
  res = mockRes();
  await handler({ method: "POST", query: { key: env.BRIDGE_SECRET }, body: { jsonrpc: "2.0", id: 1, method: "ping" } }, res);
  assert.equal(res.code, 200); assert.deepEqual(res.body.result, {});
  res = mockRes();
  await handler({ method: "GET", query: { key: env.BRIDGE_SECRET } }, res);
  assert.equal(res.code, 405);
});
