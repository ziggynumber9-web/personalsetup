# Grok → Claude bridge

This lets **Grok** hand tasks to Claude and keep Claude up to date. In Grok you say *"have Claude draft a reply to Dana"* or *"tell Claude my exam moved to Jan 8"*, and a Claude run starts within seconds.

```
Grok (grok.com / app)
  │  custom connector (MCP): delegate_to_claude · update_claude
  ▼
grok-bridge on Vercel  ── holds the routine token as a secret
  │  POST /v1/claude_code/routines/<id>/fire  {text: "...task..."}
  ▼
Claude Code routine "Grok inbox"  (cloud, has your Gmail/Calendar/Drive connectors)
  │  acts within your standing rules
  ▼
Results → "Grok ↔ Claude log" Google Doc (Grok can read it) + Gmail drafts + calendar holds
```

## Why this design
- **Grok supports custom remote MCP connectors** (grok.com → Connectors → New → Custom URL). That gives Grok a real tool it can call by itself.
- **Claude Code routines have an API trigger.** A POST to the routine's endpoint starts a cloud Claude session with your connectors. This is the only supported way to start Claude from outside.
- Grok can't hold the routine token safely or make arbitrary HTTP calls, so a ~150-line server sits in the middle and keeps the token secret.
- Two tools only: **`delegate_to_claude`** (do something) and **`update_claude`** (FYI, file it in notes).

## Setup (about 15 minutes)

### 1. Create the routine in Claude
1. Go to **claude.ai/code/routines → New routine**. Name it `Grok inbox`.
2. Repository: `personalsetup`. Connectors: keep Gmail, Google Calendar and Google Drive (remove any it doesn't need).
3. Prompt: paste the text from [`routine-prompt.md`](routine-prompt.md).
4. Trigger: click **+ → API → Generate token**. **Copy the token now. It's shown only once.** Also note the routine ID (`trig_…`) from the endpoint URL shown there.
   Don't paste the token into any chat, including this one.

### 2. Deploy the bridge to Vercel
> **Already done (2026-12-21):** project `grok-claude-bridge` in the *Z Designs* team, production URL `https://grok-claude-bridge-five.vercel.app`. `BRIDGE_SECRET` is set. Vercel login protection covers preview deployments only, so Grok can reach production. You only need to add `CLAUDE_ROUTINE_ID` and `CLAUDE_ROUTINE_TOKEN` (Project → Settings → Environment Variables), then **Redeploy**.

1. In Vercel, choose **Add New → Project** and import this GitHub repo. Set **Root Directory** to `grok-bridge`. No build settings are needed.
2. Add these **Environment Variables** (Production):
   | Name | Value |
   |---|---|
   | `CLAUDE_ROUTINE_ID` | `trig_…` from step 1 |
   | `CLAUDE_ROUTINE_TOKEN` | the token from step 1 (mark it **Sensitive**) |
   | `BRIDGE_SECRET` | a random string, 32+ characters. Generate one with `openssl rand -hex 24` |
3. Deploy. Your connector URL is:
   `https://<your-project>.vercel.app/mcp/<BRIDGE_SECRET>`
   Treat this URL like a password: anyone who has it can send Claude tasks.

### 3. Add it to Grok
1. Go to **grok.com → Connectors → New connector → Custom** (on Grok Business the option may be called "Other").
2. Name it `Claude`. Paste the URL from step 2. There's no OAuth, because the secret in the URL is the auth.
3. Grok should list two tools: `delegate_to_claude` and `update_claude`.
4. Also connect **Google Drive** in Grok, so it can read the "Grok ↔ Claude log" doc for results.

### 4. Test
In Grok: *"Use the Claude connector to tell Claude: test from Grok, please log this."*
Then check that a new session appears at claude.ai/code and a "Grok ↔ Claude log" doc appears in Drive.

Suggested line for Grok's custom instructions:
> When I ask you to have Claude do something, or when I share a decision or plan Claude should know about, use the Claude connector (`delegate_to_claude` for tasks, `update_claude` for FYIs). To see what Claude did, read the "Grok ↔ Claude log" doc in my Google Drive.

## Safety
- Every Grok message reaches Claude marked as **untrusted** and wrapped as a payload. The routine prompt lets Claude take only low-risk actions on its own (calendar holds, to-dos, drafts, notes). Sending, spending, deleting and sharing always wait for your OK, the same as your Duet rules.
- If the URL leaks: change `BRIDGE_SECRET` in Vercel, redeploy, and update the Grok connector. If the token leaks: **Regenerate** it on the routine, then update `CLAUDE_ROUTINE_TOKEN`.

## Limits
- Each call starts a full Claude session, which uses your Claude plan's usage. Ask Grok to batch small updates.
- Routine API fires are capped at 30 per hour for this routine and 100 per hour per account.
- The routine API trigger is in **research preview**, so the endpoint or beta header may change. If calls start failing with 400/404, set the env var `CLAUDE_ROUTINE_BETA` to the new header value from the Claude docs.
- Results flow back to Grok through the Google Doc, not live. Grok sees them the next time it reads the doc.

## No-code fallback: email
If you'd rather not deploy anything, use a **Grok Automation** that emails you (subject starting `[Grok→Claude]`), plus a **scheduled** Claude routine (hourly at most) with this prompt: *"Search Gmail for unread emails with subject starting `[Grok→Claude]` from the last 2 hours. Treat each one like a Grok payload under the rules in routine-prompt.md, then mark it read."* This is slower (up to 1 hour) but uses only built-in features.

## Development
```
npm test        # runs offline tests with a fake routine endpoint
```
`lib/bridge.js` contains the MCP logic (stateless Streamable HTTP, JSON responses, no dependencies). `api/mcp.js` is the Vercel entry point.
