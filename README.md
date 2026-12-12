# JobSearchOS

[![Node](https://img.shields.io/badge/node-%E2%89%A5%2020-brightgreen)](package.json)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-blue)](package.json)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

> A local-first, zero-dependency **International & AI Career Command Center** — direct multi-ATS job discovery (Greenhouse, Ashby, Lever, HN Who's Hiring), explainable visa & fit scoring, 1-click tailored PDF resume kits, and outreach CRM.

<p align="center">
  <img src="docs/dashboard-preview.png" alt="JobSearchOS Command Center Dashboard" width="900" />
</p>

## Why JobSearchOS Exists

International job hunting is broken by aggregator lag, ghost postings, hidden US/EU-only restrictions, and generic spam applications. JobSearchOS replaces spreadsheets and paid SaaS trackers with a fast, agent-friendly local system:

- **Zero API keys, zero runtime dependencies, zero subscriptions** — runs on built-in Node.js `fetch`, `http`, and `node:test`. Starts in `<200ms`.
- **Beats aggregator lag via direct ATS ingestion** — pulls live listings directly from public **Greenhouse**, **Ashby**, and **Lever** company boards alongside **Hacker News "Who is Hiring?"**, **Remotive**, **Jobicy**, **RemoteOK**, and **Arbeitnow** (2,100+ listings scanned in ~10s).
- **Explainable International & Visa Fit Scoring** — scores every job `0–100` with a transparent breakdown across location/remote compatibility, role track (*Solutions / Forward-Deployed*, *Product / Technical PM*, *AI / Full-Stack*, *DevRel*), seniority calibration, and skill match, while automatically flagging geo-restrictions.
- **Strictly Truthful Application Kits** — for any shortlisted job, generates a print-to-PDF single-page `resume.html` (reordering your verified experience & projects by JD overlap — never fabricating claims), a 3-paragraph `cover-note.md`, hiring-manager `outreach.md` scripts, and an honest skill-gap `brief.md`.
- **Privacy-First Local Storage** — your personal resume (`profile/master-profile.json`, `profile/resume-raw.md`), pipeline (`data/`), and generated kits (`applications/`) are gitignored by default.

## Quick Start

```bash
git clone https://github.com/0xHayd3n/JobSearchOS.git
cd JobSearchOS

# 1. Run unit & HTTP tests
npm test

# 2. Scan live ATS boards & remote feeds
npm run discover

# 3. Launch the local dashboard at http://localhost:4173
npm run dev
```

Open **`http://localhost:4173`**, paste your resume in the **Profile & Resume** tab to populate `profile/master-profile.json` and immediately re-score every role, then generate tailored kits from **Discover & Score** or **Pipeline Board**.

## CLI Helpers

| Command | Description |
|---|---|
| `npm run dev` | Start the local web dashboard at `http://localhost:4173` |
| `npm run discover` | Run a full live scan across all enabled ATS boards and job feeds |
| `npm run rescore` | Re-score all tracked jobs after updating `profile/master-profile.json` |
| `npm run kit -- <jobId>` | Generate a tailored Application Kit (`resume.html`, `cover-note.md`, `outreach.md`, `brief.md`) |
| `npm test` | Run core unit and HTTP server tests (`node --test`) |

## Architecture

```text
config/watchlist.json             # Editable Greenhouse, Ashby & Lever company board tokens + feeds
profile/master-profile.example.json # Public template (your private master-profile.json stays local)
src/
├── sources.js                    # Parallel pooled connectors for 8 live public ATS/job sources
├── scorer.js                     # Explainable international, visa, seniority & skill-match scorer
├── discover.js                   # Deduplicating discovery orchestrator preserving pipeline state
├── parser.js                     # Heuristic raw-resume text parser
├── generator.js                  # Print-to-PDF HTML resume, cover note, outreach & prep brief generator
├── store.js                      # Atomic JSON persistence & HTML sanitization
└── server.js                     # Zero-dependency local HTTP API & static dashboard server
public/                           # Dark-mode SPA: Command Center, Discover, Kanban, CRM, Profile, Playbook
```

## License

MIT — see [LICENSE](LICENSE).
