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
- [ ] **Fill in the baseline profile.** Complete `life-profile.md` and give it to Claude ("remember this").
- [ ] **Test on day 1.** Wear the Omi for a few hours, then ask Duet: *"What did I commit to today according to Omi?"* Check that it can read conversations and action items.
- [ ] **Review after week 1.** Tune the instructions based on what Duet got wrong. Duet can misjudge urgency.

## Contingency: if the Omi MCP server won't connect directly
claude.ai custom connectors connect from Anthropic's cloud and prefer OAuth. If Omi's hosted MCP server only accepts a raw API key, a small bridge is needed: a hosted MCP server that holds the Omi key as a secret and exposes `search_memories`, `get_conversations` and `get_action_items` to Claude. Build that only if the direct route fails. The Omi docs couldn't be reached from this setup session, so this point is unverified.

## Known limits
- Duet checks connected accounts **every few hours**, so it isn't real-time.
- Background work counts against your Claude plan's usage limits.
- Duet isn't available in the EEA, UK or Switzerland, and works best on work tasks. Personal errands are weaker.
- **Recording consent:** some US states require every party's consent to record a conversation. Know your state's rule and mute Omi when needed.

## Grok → Claude bridge
To let Grok delegate tasks to Claude and send it updates, see [`grok-bridge/`](grok-bridge/README.md). It's a small MCP connector that you add to Grok, which starts a Claude Code routine with your connectors. Setup takes about 15 minutes: create the routine, deploy to Vercel, then add the connector in Grok.
