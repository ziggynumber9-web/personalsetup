# Working notes for Claude Code in this repo

This repo holds the setup for Claude Duet, Isaac's personal assistant (Omi + connected apps). Claude Code and Duet share no memory, so they stay in sync through two Google files. Keep both current in every session.

## Shared files (source of truth)
- **Duet Life Profile** (Google Doc): lasting facts about Isaac: people, projects, plans, dates, preferences.
  https://docs.google.com/document/d/1YachLDllieVcS82eaHDRWaiLEigVCkNwUolCno33bs0/edit
- **Duet Ledger** (Google Sheet): open and finished items, questions for Isaac, people, ideas, corrections, and the Omi `Last checked` cursor.
  https://docs.google.com/spreadsheets/d/1NkdltzibFW0apY64dghbQHBXa8fCB0zMhr8RzkQFFg0/edit

The Google Doc is the source of truth for the profile. `life-profile.md` here is a backup snapshot of it.

## Every session
1. **Start:** read the Duet Life Profile Doc and the Ledger's open items, Questions for Isaac, and Corrections tabs before doing personal-assistant work. Duet may have changed them since the last session.
2. **During:** when a lasting fact changes (a new person, plan, date, purchase decision, preference, or something finished), update the Doc in place with the Google Docs connector. Edit the matching section. Don't create a new file.
3. **Log it:** add or update a Ledger row for each task done or item created (Items tab), and update the Doc's "Last synced" date.
4. **End:** copy the Doc's current content into `life-profile.md`, commit, and push to the working branch, so the backup matches.

## Rules
- Follow `duet-instructions.md` for what may be done without asking and the privacy rules. Never store medical details or other people's sensitive info in either file.
- If `duet-instructions.md` changes, tell Isaac to paste the new version into Claude Settings → General → personal preferences, and give the full text to paste.
- If the Doc and `life-profile.md` disagree, the Doc wins unless Isaac says otherwise.
