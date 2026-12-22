# AI Landing Agent

A two-agent pipeline that designs and generates a complete landing page — built with Node.js and the Google Gemini API.

🔗 **Live demo:** https://shervinazimi.github.io/ai-landing-agent/landing.html

## How it works
1. **Agent 1 — Architect & Copywriter:** turns a brief into a structured JSON blueprint (brand, theme, hero, features, workflow, FAQ) using Gemini structured output, saved as `blueprint.json`.
2. **Agent 2 — Frontend Engineer:** turns the blueprint into a complete, responsive, single-file HTML landing page with animations, saved as `index.html` (plus a timestamped copy in `archive/`).
3. Model calls go through a retry helper with fallback models, so a single model error does not kill the run.

## Tech stack
- Node.js (ES modules)
- Google Gemini API (`@google/genai`) with structured JSON output
- dotenv for configuration
- GitHub Actions + GitHub Pages for publishing

## Run it yourself
```bash
npm install
# create a .env file with your Gemini API key:
# GEMINI_API_KEY=your_key_here
# optional: set SITE_PROMPT to describe the page you want
node generate_page.mjs
```

## Why I built it
I come from 21 years in banking and I build AI automations for real business workflows. This project is part of building in public: tested tools, automations and practical workflows.

## Roadmap
- [ ] Multiple design themes from one blueprint
- [ ] Automatic A/B variants
- [ ] One-click deploy
````
