import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { scoreJob } from '../src/scorer.js';
import { parseRawResume } from '../src/parser.js';
import { generateApplicationKit } from '../src/generator.js';
import { createServer } from '../src/server.js';

const sampleProfile = {
  candidate: {
    fullName: 'Alex Rivera',
    email: 'alex@example.com',
    links: { github: 'https://github.com/alexrivera' },
    headline: 'Full-Stack AI Builder & Solutions Technologist',
    positioningTracks: {
      solutions: 'Business-educated full-stack builder bridging AI engineering and commercial value.',
      product: 'Technical product builder shipping AI developer tools.',
      engineering: 'Junior full-stack AI engineer with commercial instincts.',
    },
  },
  skills: {
    core: ['TypeScript', 'JavaScript', 'Node.js', 'React', 'REST APIs', 'SQL', 'AI / LLM Workflows', 'Product Strategy'],
    secondary: ['Python', 'MCP / Agents', 'Customer Discovery'],
  },
  education: [{ degree: 'Bachelor of Business', institution: 'State University', period: '2021-2024', highlights: [] }],
  experience: [
    {
      title: 'Business & Operations Analyst',
      company: 'Acme Corp',
      location: 'Melbourne, AU',
      period: '2024-2025',
      bullets: ['Automated internal reporting workflows using TypeScript, Node.js and REST APIs.'],
    },
  ],
  projects: [
    {
      name: 'AgentFlow Studio',
      role: 'Creator',
      url: 'https://github.com/alexrivera/agentflow',
      summary: 'Full-stack AI workflow builder with TypeScript, React, and LLM tool calling.',
      bullets: ['Built end-to-end TypeScript + React orchestration dashboard for AI agents.'],
    },
  ],
};

test('scorer prioritizes SEA Direct & Global Remote AI Solutions roles over Australia-only and Staff US-only roles', () => {
  const seaAiSolutions = scoreJob(
    {
      title: 'Solutions Engineer (AI Platform)',
      company: 'Supabase',
      location: 'Bangkok, Thailand / Global Remote',
      remote: true,
      source: 'ashby',
      companyTags: ['ai-native', 'global-remote'],
      postedAt: new Date().toISOString(),
      description: 'Work with enterprise customers to prototype AI LLM workflows using TypeScript, Node.js, React, SQL, and REST APIs. 1-3 years experience.',
    },
    sampleProfile
  );

  const australiaOnly = scoreJob(
    {
      title: 'Junior Full-Stack Engineer',
      company: 'Local AU Co',
      location: 'Sydney, Australia',
      remote: false,
      source: 'greenhouse',
      postedAt: new Date().toISOString(),
      description: 'On-site in Sydney building React apps.',
    },
    sampleProfile
  );

  const usOnlyStaff = scoreJob(
    {
      title: 'Staff Infrastructure Engineer',
      company: 'Defense Corp',
      location: 'Remote - US Only',
      remote: true,
      source: 'remotive',
      description: 'US citizen required with security clearance. 10+ years experience required.',
    },
    sampleProfile
  );

  assert.equal(seaAiSolutions.outsideAustralia, true);
  assert.equal(seaAiSolutions.seaFriendly, true);
  assert.equal(seaAiSolutions.track, 'solutions_fde');
  assert.ok(seaAiSolutions.fitScore >= 80, `Expected >= 80, got ${seaAiSolutions.fitScore}`);

  assert.equal(australiaOnly.outsideAustralia, false);
  assert.ok(australiaOnly.fitScore < seaAiSolutions.fitScore - 30);

  assert.ok(usOnlyStaff.restrictions.length > 0);
  assert.ok(usOnlyStaff.fitScore < 30, `Expected < 30 for US-only clearance Staff role, got ${usOnlyStaff.fitScore}`);
});

test('parseRawResume extracts contact details, skills, projects, experience, and education', () => {
  const raw = `
Jamie Taylor
jamie.taylor@example.com | https://github.com/jamietaylor | https://linkedin.com/in/jamietaylor

Experience
Technical Operations Specialist — GrowthCo | 2024 - Present
- Built internal React and Node.js dashboards reducing manual reporting by 60%
- Partnered with enterprise clients on API integrations and ROI tracking

Projects
PromptPilot — https://github.com/jamietaylor/promptpilot
- Full-stack TypeScript and LLM evaluation toolkit built with Node.js and PostgreSQL

Education
Bachelor of Business — University of Technology | 2021 - 2024

Skills
TypeScript, JavaScript, React, Node.js, PostgreSQL, REST APIs, AI Agents, Product Strategy
`;

  const parsed = parseRawResume(raw, { preferences: { aiFriendlyBoost: true } });
  assert.equal(parsed.profileComplete, true);
  assert.equal(parsed.candidate.fullName, 'Jamie Taylor');
  assert.equal(parsed.candidate.email, 'jamie.taylor@example.com');
  assert.equal(parsed.candidate.links.github, 'https://github.com/jamietaylor');
  assert.ok(parsed.skills.core.includes('TypeScript'));
  assert.ok(parsed.experience.length >= 1);
  assert.ok(parsed.projects.length >= 1);
  assert.ok(parsed.education.length >= 1);
  assert.equal(parsed.preferences.aiFriendlyBoost, true);
});

test('generateApplicationKit produces tailored HTML resume, cover note, outreach, and prep brief', () => {
  const job = {
    id: 'testjob123456',
    title: 'Forward Deployed Solutions Engineer',
    company: 'TestAI',
    location: 'Worldwide Remote',
    locationLabel: 'Global Remote (SEA-Compatible)',
    url: 'https://example.com/jobs/fde',
    contactEmail: 'founders@testai.dev',
    description: 'Build customer prototypes using TypeScript, Node.js, React, Python, Docker, and LLM APIs.',
    ...scoreJob(
      {
        title: 'Forward Deployed Solutions Engineer',
        company: 'TestAI',
        location: 'Worldwide Remote',
        remote: true,
        companyTags: ['ai-native', 'global-remote'],
        description: 'Build customer prototypes using TypeScript, Node.js, React, Python, Docker, and LLM APIs.',
      },
      sampleProfile
    ),
  };

  const kit = generateApplicationKit(job, sampleProfile);
  try {
    assert.ok(fs.existsSync(kit.files.resumeHtml));
    assert.ok(fs.existsSync(kit.files.coverNote));
    assert.ok(fs.existsSync(kit.files.outreach));
    assert.ok(fs.existsSync(kit.files.brief));
    assert.match(kit.contents.resumeHtml, /Alex Rivera/);
    assert.match(kit.contents.outreachMd, /founders@testai\.dev/);
    assert.ok(kit.gaps.includes('Docker'));
  } finally {
    fs.rmSync(kit.kitDir, { recursive: true, force: true });
  }
});

test('HTTP server responds cleanly on health and state endpoints', async () => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try {
    const healthRes = await fetch(`http://127.0.0.1:${port}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);

    const stateRes = await fetch(`http://127.0.0.1:${port}/api/state`);
    assert.equal(stateRes.status, 200);
    const st = await stateRes.json();
    assert.ok(Array.isArray(st.jobs));
    assert.ok(st.profile);

    const htmlRes = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.match(html, /JobSearchOS/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
