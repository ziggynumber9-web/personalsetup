# Personal setup: Omi → Claude Duet

This repo holds everything needed to make **Claude Duet** your personal assistant, using the **Omi** wearable as its main source of context about your day.

## How the pieces fit

```
Omi pendant ──BLE──▶ Omi phone app ──▶ Omi cloud (transcripts, memories, action items)
                                              │
                                              ▼  Omi MCP server (custom connector)
Claude account ── memory + standing instructions + connectors (Gmail, Calendar, Drive, Slack…)
                                              │
                                              ▼
                                        Claude Duet
             (checks connectors every few hours, morning brief, acts in the background)
```

Duet doesn't take a live audio stream. It learns about your life from three places:
1. **Your Claude memory and standing instructions.** See `duet-instructions.md`.
2. **Your connected apps.** Omi is added as a custom MCP connector.
3. **A baseline profile**, so Duet is useful before Omi has built up history. See `life-profile.md`.

## Decisions made (2026-12-18)
| Topic | Decision |
|---|---|
| Pipeline | Connect Omi's MCP server directly to Claude as a custom connector |
| Scope | Work/business, personal admin, relationships, health & habits |
| Autonomy | Low-risk actions on its own (calendar holds, to-dos); ask before anything that messages another person, spends money, or deletes |
| Capture | Record broadly, but don't keep or act on explicit medical details or other people's sensitive personal info |

## Checklist for when the Omi arrives
- [ ] **Pair the device.** Install the Omi app, pair the pendant, finish onboarding, and update the firmware.
- [ ] **Set the Omi app's language and speaker profile.** Train "your voice" so transcripts tell you apart from others.
- [ ] **Get an MCP key.** In the Omi app go to Settings → Developer → MCP and create a key (prefix `omi_mcp_`). Treat it like a password. Never paste it into a chat or commit it.
- [ ] **Add the connector in Claude.** Go to claude.ai → Settings → Connectors → *Add custom connector*.
  - Use the server URL from Omi's MCP docs (currently documented as `https://api.omi.me/v1/mcp/sse`, so check docs.omi.me/doc/developer/MCP).
  - If Claude asks for OAuth and Omi only supports an API key header, see "Contingency" below.
- [ ] **Turn the connector on for Duet.** In Duet, make sure Omi, Gmail, Google Calendar and Drive are enabled.
- [ ] **Paste the standing instructions.** Put `duet-instructions.md` into Claude's personal preferences / memory.
- [x] **Duet Ledger sheet created** (2026-12-21) in Google Drive, with the People tab seeded from `life-profile.md`. See `duet-instructions.md`.
- [x] **Baseline profile filled in** (`life-profile.md`, updated 2026-12-23) and copied to the **Duet Life Profile** Google Doc (https://docs.google.com/document/d/1YachLDllieVcS82eaHDRWaiLEigVCkNwUolCno33bs0/edit), which Duet reads at every check-in. The Doc is the source of truth; `life-profile.md` is a backup. `CLAUDE.md` tells every Claude Code session to read and update the Doc and Ledger.
- [x] **Omi connected** (2026-12-21). First check-in done.
- [ ] **Test on day 1.** Wear the Omi for a few hours, then ask Duet: *"What did I commit to today according to Omi?"* Check that it can read conversations and action items.
- [ ] **Review after week 1.** Tune the instructions based on what Duet got wrong. Duet can misjudge urgency.

## Contingency: if the Omi MCP server won't connect directly
claude.ai custom connectors connect from Anthropic's cloud and prefer OAuth. If Omi's hosted MCP server only accepts a raw API key, a small bridge is needed: a hosted MCP server that holds the Omi key as a secret and exposes `search_memories`, `get_conversations` and `get_action_items` to Claude. Build that only if the direct route fails. The Omi docs couldn't be reached from this setup session, so this point is unverified.

## Optional connector: eBay (free)
eBay's official MCP server ([eBay/npm-public-api-mcp](https://github.com/eBay/npm-public-api-mcp)) lets Claude search live eBay listings and look up item details and prices. It's **read-only**: it can't buy, bid or message anyone. It's free to use; you only need a free eBay Developer account.

**Where it works:** it runs on your own computer through `npx`, so add it to **Claude Desktop** (or Claude Code). It can't be added as a claude.ai custom connector, so Duet's background check-ins won't see it unless it's hosted somewhere later.

**Setup**
- [ ] **Install Node.js 22 or newer** from nodejs.org. Check with `node --version`.
- [ ] **Create a free eBay Developer account** at developer.ebay.com.
- [ ] **Create a Production keyset** at developer.ebay.com/my/keys and copy the **Client ID** and **Client Secret**. Treat them like passwords. Never paste them into a chat or commit them.
- [ ] **Add the server to Claude Desktop.** Open Claude Desktop → Settings → Developer → Edit Config. That opens `claude_desktop_config.json` (macOS: `~/Library/Application Support/Claude/`, Windows: `%APPDATA%\Claude\`). Add this, using your own ID and secret:
  ```json
  {
    "mcpServers": {
      "ebay-api": {
        "command": "npx",
        "args": ["-y", "@ebay/npm-public-api-mcp"],
        "env": {
          "EBAY_CLIENT_ID": "your_client_id",
          "EBAY_CLIENT_SECRET": "your_client_secret",
          "EBAY_TOKEN_TYPE": "application",
          "EBAY_API_ENV": "production"
        }
      }
    }
  }
  ```
  If the file already has an `mcpServers` block, add `"ebay-api": {…}` inside it instead of adding a second block.
- [ ] **Restart Claude Desktop** and test: *"Search eBay for used pitching L-screens and show the 5 cheapest."*

**Optional: your own eBay orders.** "Application" mode only sees public listings. To let Claude read your own purchases (e.g. order tracking), switch to `"EBAY_TOKEN_TYPE": "user"` and add `"EBAY_REFRESH_TOKEN"`, which you get through eBay's OAuth flow (developer.ebay.com/api-docs/static/oauth-auth-code-grant-request.html). Skip this unless you need it; Gmail already gets eBay's shipping emails.

**Decided against:** Apify's Facebook Marketplace scraper, because it costs money per run.

## Known limits
- Duet checks connected accounts **every few hours**, so it isn't real-time.
- Background work counts against your Claude plan's usage limits.
- Duet isn't available in the EEA, UK or Switzerland, and works best on work tasks. Personal errands are weaker.
- **Recording consent:** some US states require every party's consent to record a conversation. Know your state's rule and mute Omi when needed.
