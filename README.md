# JobSearchOS

An end-to-end **International & AI Career Command Center** built specifically for landing a job **outside Australia** (targeting **Southeast Asia**, **Global Remote**, and **AI-friendly hubs**) by leveraging the rare **Bachelor of Business + Full-Stack & AI Builder** hybrid profile.

## What It Does

1. **Multi-Source Live Job Discovery (`npm run discover`)**
   - Pulls directly from live company ATS boards (**Greenhouse**, **Ashby**, **Lever**) across AI-native leaders (Anthropic, Vercel, Supabase, PostHog, ElevenLabs, Replit, Linear, Langfuse, n8n, Scale AI, etc.) and Southeast Asia hubs (Agoda/Bangkok, Grab, Cloudflare, Stripe, Datadog, Wise, Airwallex, Deel, Remote).
   - Pulls global remote & startup listings from **Hacker News "Who is Hiring?"**, **Remotive**, **Jobicy**, **RemoteOK**, and **Arbeitnow**.
   - Zero API keys or paid subscriptions required.

2. **Explainable International / SEA / AI Fit Scoring (`src/scorer.js`)**
   - Scores every listing `0–100` with a transparent breakdown across:
     - **Location & Visa Fit:** Prioritizes Southeast Asia (Thailand, Vietnam, Indonesia, Singapore, Malaysia) and Global Remote roles (SEA digital-nomad compatible), deprioritizes Australia-only listings, and flags US/EU-only restrictions.
     - **Role Archetype Fit:** Rewards high-leverage tracks for Business + Full-Stack hybrids (**Solutions / Forward-Deployed Engineer**, **Technical PM / Product Engineer**, **Junior-to-Mid AI / Full-Stack Engineer**, **DevRel**).
     - **Seniority Calibration:** Boosts entry/junior/associate/startup-open roles and penalizes Staff/Director/10+ yr requirements.
     - **AI & Stack Match:** Matches against your structured skills in `profile/master-profile.json`.

3. **1-Click Tailored Application Kits (`applications/<company>-<role>/`)**
   - **`resume.html`** — Print-to-PDF, ATS-clean single-page resume tailored to the role track (strictly truthful — only uses your verified experience & projects, ranked by relevance).
   - **`cover-note.md`** — Crisp 3-paragraph application note.
   - **`outreach.md`** — Cold email to founder/hiring manager, LinkedIn connection note (<300 chars), and 5-day follow-up.
   - **`brief.md`** — Skill gap analysis, visa/relocation angle, and tailored interview questions.

4. **Local Web Dashboard (`npm run dev` → `http://localhost:4173`)**
   - **Command Center** — KPIs, application funnel, and top daily matches.
   - **Discover & Score** — Instant filters for Outside Australia, SEA/Global Remote, AI-Friendly, Track, and Source, plus **+ Add External Job** (paste any LinkedIn/Wellfound/YC listing).
   - **Pipeline Board** — Kanban tracker (`Shortlisted → Kit Ready → Applied → Outreach Sent → Interview → Offer`).
   - **Outreach CRM** — Track direct contacts & 5-day follow-ups.
   - **Profile & Resume** — Paste your raw resume to auto-populate `profile/master-profile.json` and re-score every job immediately.
   - **SEA & Visa Playbook** — Actionable strategy for Thailand DTV, Indonesia E33G, Singapore EP, US E-3, and UK Youth Mobility.

## Quick Start

```powershell
# 1. Run tests
npm test

# 2. Scan live job boards
npm run discover

# 3. Launch the local dashboard (http://localhost:4173)
npm run dev
```

## CLI Helpers

- `npm run discover` — Run a full multi-source discovery scan and update `data/jobs.json`.
- `npm run rescore` — Re-score all tracked jobs after editing `profile/master-profile.json`.
- `npm run kit -- <jobId>` — Generate a tailored Application Kit for a specific job from the terminal.
