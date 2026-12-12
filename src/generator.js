import fs from 'node:fs';
import path from 'node:path';
import { APPS_DIR, slugify } from './store.js';

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function tokenize(text) {
  return new Set(
    String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9+#.\s-]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3)
  );
}

function overlapScore(text, jobTokens) {
  const tokens = tokenize(text);
  let hits = 0;
  for (const t of tokens) {
    if (jobTokens.has(t)) hits++;
  }
  return hits;
}

function pickTrackMode(job) {
  if (job.track === 'solutions_fde' || job.track === 'devrel_growth') return 'solutions';
  if (job.track === 'product_tpm') return 'product';
  return 'engineering';
}

function extractTopJdRequirements(job) {
  const desc = String(job.description || '');
  const lines = desc
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 25 && l.length < 240);
  const bullets = lines.filter((l) => /^[•\-*]/.test(l) || /\b(experience|build|work with|collaborate|design|implement|customer|api|ai|product|full[\s-]*stack)\b/i.test(l));
  return bullets.slice(0, 6).map((b) => b.replace(/^[•\-*]\s*/, ''));
}

function findSkillGaps(job, profile) {
  const commonTechKeywords = [
    'TypeScript', 'JavaScript', 'Python', 'React', 'Next.js', 'Node.js', 'SQL', 'PostgreSQL',
    'GraphQL', 'Docker', 'Kubernetes', 'AWS', 'GCP', 'Terraform', 'Go', 'Rust', 'Java',
    'LLM', 'RAG', 'MCP', 'Agents', 'Prompt Engineering', 'Sales Engineering', 'Salesforce',
    'HubSpot', 'Figma', 'Product Analytics', 'A/B Testing', 'Enterprise', 'REST APIs',
  ];
  const jdText = `${job.title || ''}\n${job.description || ''}`;
  const profileSkillsLower = new Set(
    [...(profile.skills?.core || []), ...(profile.skills?.secondary || [])].map((s) => s.toLowerCase())
  );

  const inJd = commonTechKeywords.filter((kw) => {
    const esc = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^a-z0-9])${esc}([^a-z0-9]|$)`, 'i').test(jdText);
  });

  const matched = inJd.filter((kw) => profileSkillsLower.has(kw.toLowerCase()));
  const gaps = inJd.filter((kw) => !profileSkillsLower.has(kw.toLowerCase()));
  return { matched, gaps };
}

export function generateApplicationKit(job, profile) {
  const mode = pickTrackMode(job);
  const jobTokens = tokenize(`${job.title} ${job.company} ${job.description} ${(job.tags || []).join(' ')}`);

  const candidate = profile.candidate || {};
  const fullName = candidate.fullName || 'Your Name';
  const positioningSummary =
    candidate.positioningTracks?.[mode] ||
    candidate.rawSummary ||
    candidate.headline ||
    'Business-educated full-stack & AI builder bridging product thinking and hands-on technical execution.';

  // Order skills so JD-matched skills surface first
  const allSkills = Array.from(new Set([...(profile.skills?.core || []), ...(profile.skills?.secondary || [])]));
  const rankedSkills = [...allSkills].sort((a, b) => {
    const aHit = overlapScore(a, jobTokens) > 0 || (job.matchedSkills || []).includes(a) ? 1 : 0;
    const bHit = overlapScore(b, jobTokens) > 0 || (job.matchedSkills || []).includes(b) ? 1 : 0;
    return bHit - aHit;
  });

  // Rank projects by overlap with the job description
  const rankedProjects = [...(profile.projects || [])]
    .map((p) => ({
      ...p,
      _score: overlapScore(`${p.name} ${p.summary} ${(p.tags || []).join(' ')} ${(p.bullets || []).join(' ')}`, jobTokens),
    }))
    .sort((a, b) => b._score - a._score)
    .slice(0, 4);

  // Rank experience bullets inside each role
  const tailoredExperience = (profile.experience || []).map((exp) => {
    const rankedBullets = [...(exp.bullets || [])]
      .map((b) => ({ text: b, score: overlapScore(b, jobTokens) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 4)
      .map((b) => b.text);
    return { ...exp, bullets: rankedBullets };
  });

  const education = profile.education || [];
  const { matched, gaps } = findSkillGaps(job, profile);
  const topReqs = extractTopJdRequirements(job);

  const trackTitle =
    mode === 'solutions'
      ? 'Solutions & AI Implementation Builder'
      : mode === 'product'
      ? 'Technical Product Builder (Business + Full-Stack AI)'
      : 'Full-Stack & AI Product Engineer';

  const contactItems = [
    candidate.email,
    candidate.phone,
    candidate.links?.github ? `<a href="${escapeHtml(candidate.links.github)}">${escapeHtml(candidate.links.github.replace(/^https?:\/\//, ''))}</a>` : '',
    candidate.links?.linkedin ? `<a href="${escapeHtml(candidate.links.linkedin)}">${escapeHtml(candidate.links.linkedin.replace(/^https?:\/\//, ''))}</a>` : '',
    candidate.links?.portfolio ? `<a href="${escapeHtml(candidate.links.portfolio)}">${escapeHtml(candidate.links.portfolio.replace(/^https?:\/\//, ''))}</a>` : '',
  ].filter(Boolean);

  const resumeHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(fullName)} — Resume (${escapeHtml(job.company)} — ${escapeHtml(job.title)})</title>
  <style>
    @page { size: A4; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, Helvetica, Arial, sans-serif;
      color: #111827;
      background: #f3f4f6;
      margin: 0;
      padding: 24px;
      line-height: 1.42;
      font-size: 10.5pt;
    }
    .toolbar {
      max-width: 820px;
      margin: 0 auto 14px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: #111827;
      color: #f9fafb;
      padding: 10px 16px;
      border-radius: 8px;
      font-size: 13px;
    }
    .toolbar button {
      background: #2563eb;
      color: #fff;
      border: 0;
      border-radius: 6px;
      padding: 7px 14px;
      font-weight: 600;
      cursor: pointer;
    }
    .page {
      max-width: 820px;
      margin: 0 auto;
      background: #fff;
      padding: 32px 38px;
      box-shadow: 0 8px 30px rgba(0, 0, 0, 0.08);
      border-radius: 6px;
    }
    header {
      border-bottom: 2px solid #111827;
      padding-bottom: 10px;
      margin-bottom: 14px;
    }
    h1 {
      margin: 0 0 3px;
      font-size: 20pt;
      letter-spacing: -0.02em;
    }
    .subtitle {
      font-size: 10.5pt;
      color: #374151;
      font-weight: 600;
      margin-bottom: 6px;
    }
    .contact {
      font-size: 9.2pt;
      color: #4b5563;
      display: flex;
      flex-wrap: wrap;
      gap: 6px 14px;
    }
    .contact a { color: #1d4ed8; text-decoration: none; }
    section { margin-bottom: 13px; }
    h2 {
      font-size: 10pt;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #111827;
      border-bottom: 1px solid #d1d5db;
      padding-bottom: 3px;
      margin: 0 0 8px;
    }
    .summary { margin: 0; color: #1f2937; }
    .skills-line { margin: 0; color: #1f2937; font-size: 9.8pt; }
    .entry { margin-bottom: 9px; }
    .entry-head {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 12px;
    }
    .entry-title { font-weight: 700; color: #111827; }
    .entry-org { color: #374151; font-weight: 500; }
    .entry-meta { font-size: 9.2pt; color: #6b7280; white-space: nowrap; }
    ul { margin: 4px 0 0 18px; padding: 0; }
    li { margin-bottom: 3px; color: #1f2937; }
    .tag-row { font-size: 9pt; color: #4b5563; margin-top: 2px; }
    @media print {
      body { background: #fff; padding: 0; }
      .toolbar { display: none; }
      .page { box-shadow: none; border-radius: 0; padding: 0; max-width: none; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span>Tailored for <strong>${escapeHtml(job.company)} — ${escapeHtml(job.title)}</strong> (${escapeHtml(job.trackLabel || trackTitle)})</span>
    <button onclick="window.print()">Print / Save as PDF</button>
  </div>
  <main class="page">
    <header>
      <h1>${escapeHtml(fullName)}</h1>
      <div class="subtitle">${escapeHtml(trackTitle)} · International Remote / Relocation Ready</div>
      <div class="contact">
        ${contactItems.map((c) => `<span>${c}</span>`).join('')}
        <span>Open to International Remote &amp; Relocation (SEA / Global)</span>
      </div>
    </header>

    <section>
      <h2>Profile</h2>
      <p class="summary">${escapeHtml(positioningSummary)}</p>
    </section>

    <section>
      <h2>Core Skills</h2>
      <p class="skills-line">${escapeHtml(rankedSkills.slice(0, 18).join(' · '))}</p>
    </section>

    ${rankedProjects.length ? `<section>
      <h2>Selected Technical &amp; AI Projects</h2>
      ${rankedProjects.map((p) => `
      <div class="entry">
        <div class="entry-head">
          <div><span class="entry-title">${escapeHtml(p.name)}</span>${p.role ? ` <span class="entry-org">— ${escapeHtml(p.role)}</span>` : ''}</div>
          ${p.url ? `<div class="entry-meta">${escapeHtml(p.url.replace(/^https?:\/\//, ''))}</div>` : ''}
        </div>
        ${p.summary ? `<div class="tag-row">${escapeHtml(p.summary)}</div>` : ''}
        ${(p.bullets || []).length ? `<ul>${p.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>` : ''}
      </div>`).join('')}
    </section>` : ''}

    ${tailoredExperience.length ? `<section>
      <h2>Experience</h2>
      ${tailoredExperience.map((e) => `
      <div class="entry">
        <div class="entry-head">
          <div><span class="entry-title">${escapeHtml(e.title)}</span>${e.company ? ` <span class="entry-org">— ${escapeHtml(e.company)}</span>` : ''}</div>
          <div class="entry-meta">${escapeHtml([e.location, e.period].filter(Boolean).join(' · '))}</div>
        </div>
        ${(e.bullets || []).length ? `<ul>${e.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>` : ''}
      </div>`).join('')}
    </section>` : ''}

    ${education.length ? `<section>
      <h2>Education</h2>
      ${education.map((ed) => `
      <div class="entry">
        <div class="entry-head">
          <div><span class="entry-title">${escapeHtml(ed.degree)}</span>${ed.institution ? ` <span class="entry-org">— ${escapeHtml(ed.institution)}</span>` : ''}</div>
          <div class="entry-meta">${escapeHtml(ed.period || '')}</div>
        </div>
        ${(ed.highlights || []).length ? `<ul>${ed.highlights.map((h) => `<li>${escapeHtml(h)}</li>`).join('')}</ul>` : ''}
      </div>`).join('')}
    </section>` : ''}
  </main>
</body>
</html>
`;

  const topMatchedSkillsStr = (matched.length ? matched : (job.matchedSkills || rankedSkills)).slice(0, 6).join(', ');
  const bestProject = rankedProjects[0];

  const coverNoteMd = `# Application Note — ${job.company} (${job.title})

Hi ${job.company} team,

I'm applying for the **${job.title}** role. I bring an unusual combination for an early-career technical hire: a **Bachelor of Business** paired with hands-on **full-stack and AI developer-tool engineering** (${topMatchedSkillsStr || 'TypeScript, React, Node.js, AI workflows'}). That lets me move smoothly between shipping working code, scoping customer/product problems, and communicating trade-offs in commercial terms.

${bestProject && !bestProject.name.startsWith('Add your')
  ? `A quick proof-of-work example: I built **${bestProject.name}**${bestProject.url ? ` (${bestProject.url})` : ''} — ${bestProject.summary || (bestProject.bullets || [])[0] || 'an end-to-end full-stack project'}.`
  : `I build and ship full-stack and AI-powered applications end to end, and I'd love to share a tailored walkthrough or quick prototype relevant to ${job.company}'s product.`}

${job.seaFriendly
  ? `Location-wise, I'm targeting international remote or Southeast Asia-based work (${job.locationLabel || job.location}) and can collaborate smoothly across APAC and global async timezones.`
  : `Location-wise, I'm actively looking to relocate internationally or work remotely outside Australia (${job.visaHint || 'flexible on relocation/remote'}).`}

Would love to chat if this mix of business fluency and hands-on technical execution is useful for the team.

Best,  
${fullName}  
${[candidate.email, candidate.links?.github, candidate.links?.linkedin].filter(Boolean).join(' | ')}
`;

  const contactTarget = job.contactEmail ? `To: ${job.contactEmail}` : `Target: Hiring Manager / Founder / Head of ${mode === 'solutions' ? 'Solutions' : mode === 'product' ? 'Product' : 'Engineering'} at ${job.company}`;

  const outreachMd = `# Direct Outreach Templates — ${job.company} (${job.title})

> Why outreach matters: For international & junior-to-mid hires, cold ATS applications have ~2–5% reply rates. Direct, proof-of-work outreach to a hiring manager or founder often 5–10x's your interview rate.

## 1. Short Cold Email / Direct Message
${contactTarget}
**Subject:** ${job.title} — Business + full-stack AI builder

Hi [First Name],

Saw ${job.company} is hiring for **${job.title}** (${job.location || 'Remote/International'}).

I have a Bachelor of Business alongside hands-on full-stack & AI engineering skills (${topMatchedSkillsStr || 'JS/TS, Node, React, AI workflows'}). Rather than just sending a resume into the queue, I wanted to reach out directly because ${job.company}'s work in ${job.aiFriendly ? 'AI & developer workflows' : 'this space'} is right where I've been building.

${bestProject && !bestProject.name.startsWith('Add your')
  ? `Quick proof of work: ${bestProject.name}${bestProject.url ? ` (${bestProject.url})` : ''}.`
  : `[Insert 1-line link to your sharpest shipped app or a 60-sec Loom demo using ${job.company}'s product!]`}

Open to a quick 15-min chat if you're still reviewing candidates?

Best,  
${fullName}

---

## 2. LinkedIn Connection Note (< 300 chars)
Hi [First Name] — saw ${job.company} is hiring for ${job.title}. I combine a Business degree with full-stack & AI building (${(matched[0] || 'TypeScript')}/${(matched[1] || 'AI')}) and am looking to join an international team. Just applied and would love to connect!

---

## 3. 5-Day Follow-Up (Keep it ultra-short)
Hi [First Name],

Bumping this briefly in case it got buried — still very keen on the **${job.title}** role at ${job.company}. Happy to build a quick mini-demo or share a short teardown of [specific product workflow] if helpful.

Best,  
${fullName}
`;

  const briefMd = `# Application & Interview Prep Brief — ${job.company}

- **Role:** ${job.title}
- **Company:** ${job.company}
- **Location:** ${job.location} (${job.locationLabel || 'Check listing'})
- **Fit Score:** ${job.fitScore}/100 (${job.trackLabel || trackTitle})
- **Direct Link:** ${job.url}
${job.salary ? `- **Listed Compensation:** ${job.salary}` : ''}
${job.contactEmail ? `- **Direct Email Found:** ${job.contactEmail}` : ''}

## 1. Visa & Relocation Strategy
${job.visaHint || 'Confirm remote/EOR or visa sponsorship details early.'}
${(job.restrictions || []).length ? `\n> **Watch-out:** ${job.restrictions.join('; ')}` : ''}

## 2. Your Unfair Advantage for This Role
- **Positioning Track:** \`${mode}\` (${trackTitle})
- **Why your background stands out:** Most junior engineers lack commercial/customer instincts; most business grads cannot build real full-stack/AI prototypes. Lean hard into **speed of execution + translating tech into business value**.
- **Matched Skills:** ${matched.length ? matched.join(', ') : (job.matchedSkills || []).join(', ') || 'Update master-profile.json with your resume to calculate exact matches'}

## 3. Honest Gaps to Address Proactively
${gaps.length
  ? gaps.slice(0, 8).map((g) => `- **${g}** — Mentioned in the JD but not yet listed in your profile. Either add it if you know it, build a small proof-of-work snippet with it, or be ready to explain how quickly you ramp on adjacent tools.`).join('\n')
  : '- No major obvious keyword gaps detected against the common tech checklist — focus on shipping a 2-minute custom Loom or mini-demo using their product!'}

## 4. Key Requirements Spotted in JD
${topReqs.length ? topReqs.map((r) => `- ${r}`).join('\n') : '- Review the full job description link above and highlight 2–3 exact pain points.'}

## 5. High-Signal Questions to Ask in the Interview
1. "What does success in the first 90 days look like for someone stepping into this ${job.title} role?"
2. "How closely does this role interact with customers, product decisions, and engineering trade-offs?"
3. "How is the team currently using AI tools or agents in your day-to-day workflow, and where are the biggest leverage opportunities?"
4. "For international/distributed team members, how do you handle async collaboration and timezone overlap?"
5. "What's the biggest bottleneck the team is trying to unblock this quarter that this hire will help solve?"
`;

  const folderName = `${slugify(job.company)}-${slugify(job.title)}-${job.id.slice(0, 6)}`;
  const kitDir = path.join(APPS_DIR, folderName);
  fs.mkdirSync(kitDir, { recursive: true });

  fs.writeFileSync(path.join(kitDir, 'resume.html'), resumeHtml, 'utf8');
  fs.writeFileSync(path.join(kitDir, 'cover-note.md'), coverNoteMd, 'utf8');
  fs.writeFileSync(path.join(kitDir, 'outreach.md'), outreachMd, 'utf8');
  fs.writeFileSync(path.join(kitDir, 'brief.md'), briefMd, 'utf8');

  return {
    folderName,
    kitDir,
    files: {
      resumeHtml: path.join(kitDir, 'resume.html'),
      coverNote: path.join(kitDir, 'cover-note.md'),
      outreach: path.join(kitDir, 'outreach.md'),
      brief: path.join(kitDir, 'brief.md'),
    },
    contents: {
      resumeHtml,
      coverNoteMd,
      outreachMd,
      briefMd,
    },
    matched,
    gaps,
  };
}
