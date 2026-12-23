# AI Landing Agent — Shervin AI

A two-agent pipeline that designs and deploys a complete landing page from one short brief,
in English or Persian (LTR/RTL) — built with Node.js and the Google Gemini API.

🔗 **Live site & gallery:** https://shervinazimi.github.io/ai-landing-agent/

## How it works
1. **Agent 1 — Architect & Copywriter** (`gemini-3.8-flash`): turns the brief into a structured
   JSON blueprint — copy, theme, one of five layout concepts, and photo search terms.
2. **Photos:** real stock images are fetched for the topic (Pexels with `PEXELS_API_KEY`,
   otherwise Openverse) and handed to Agent 2 as exact URLs.
3. **Agent 2 — Frontend Engineer** (`gemini-4-hydrogen`): builds a complete, responsive,
   single-file HTML page from the blueprint. Output is validated before publishing;
   the Shervin AI header/footer is injected by the system, not the model.
4. **Deploy:** each request gets its own folder and URL — `sites/<slug>/` with
   `index.html`, `blueprint.json` and `meta.json`. Public pages join `gallery.json`
   and appear on the fixed homepage; private pages stay out of the gallery.
   A Telegram message reports the exact page link and the models actually used.

Requests arrive via a Telegram bot (`repository_dispatch` with `topic`, optional
`style`, `lang`, `slug`, `visibility`) or manually through GitHub Actions.

## Tech stack
- Node.js (ES modules), `@google/genai` with structured JSON output
- Pexels / Openverse for topic photos
- GitHub Actions + GitHub Pages, Telegram Bot API for notifications

## Run it yourself
```bash
npm install
# .env: GEMINI_API_KEY=...   (optional: PEXELS_API_KEY=..., HTTPS_PROXY=...)
SITE_TOPIC="Smart café management" SITE_LANG=fa node generate_page.mjs
# verify the pipeline without an API key:
npm run dry-run
```

## Why I built it
I come from 21 years in banking and build AI automations for real business workflows.
This is one of my public demos; the same pattern applied to banking lives in
[Banking Request Triage](https://github.com/shervinazimi/banking-request-triage).

## Roadmap
- [x] Fixed homepage + public gallery, per-request URLs
- [x] Real topic photos, five layout concepts
- [ ] Customer photo uploads via the Telegram bot
- [ ] Accounts and subscriptions (branding-free tier)
- [ ] Custom domain
