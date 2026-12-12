// Heuristic parser to turn pasted raw resume text into structured master-profile fields.

const KNOWN_SKILLS = [
  'JavaScript', 'TypeScript', 'Python', 'Node.js', 'React', 'Next.js', 'Vue', 'Svelte',
  'HTML/CSS', 'Tailwind CSS', 'PostgreSQL', 'MySQL', 'MongoDB', 'SQLite', 'SQL', 'Redis',
  'GraphQL', 'REST APIs', 'Docker', 'AWS', 'GCP', 'Azure', 'Vercel', 'Supabase', 'Firebase',
  'Git', 'GitHub Actions', 'CI/CD', 'Linux', 'FastAPI', 'Express', 'Prisma', 'Three.js', 'WebGL',
  'OpenAI API', 'Anthropic API', 'LangChain', 'RAG', 'MCP', 'AI Agents', 'Prompt Engineering',
  'LLM Evaluation', 'Fine-tuning', 'Automation', 'n8n', 'Zapier', 'Make',
  'Product Strategy', 'Product Management', 'Agile', 'Scrum', 'Jira', 'Linear', 'Figma',
  'Business Analysis', 'Financial Modeling', 'SQL Analytics', 'Stakeholder Management',
  'Sales Engineering', 'Solutions Architecture', 'Customer Discovery', 'Technical Writing',
  'Go-To-Market', 'CRM', 'Salesforce', 'HubSpot', 'Excel', 'Power BI', 'Tableau', 'C#', 'C++', 'Rust', 'Go',
];

function extractUrls(text) {
  const urls = text.match(/https?:\/\/[^\s)>,]+/gi) || [];
  const github = urls.find((u) => /github\.com/i.test(u)) || '';
  const linkedin = urls.find((u) => /linkedin\.com/i.test(u)) || '';
  const x = urls.find((u) => /(twitter\.com|x\.com)/i.test(u)) || '';
  const portfolio = urls.find((u) => !/(github\.com|linkedin\.com|twitter\.com|x\.com)/i.test(u)) || '';
  return { github, linkedin, portfolio, x };
}

function splitSections(rawText) {
  const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
  const sections = { header: [] };
  let current = 'header';

  const headingMap = [
    { key: 'summary', regex: /^(summary|profile|about|objective|professional summary)\b/i },
    { key: 'experience', regex: /^(experience|work experience|employment|career history|professional experience)\b/i },
    { key: 'projects', regex: /^(projects|selected projects|key projects|personal projects|portfolio|open source)\b/i },
    { key: 'education', regex: /^(education|academic|qualifications|degrees)\b/i },
    { key: 'skills', regex: /^(skills|technical skills|core competencies|technologies|tech stack|tools)\b/i },
  ];

  for (const rawLine of lines) {
    const clean = rawLine.replace(/^[#*\-\s]+/, '').replace(/[:#*\s]+$/, '').trim();
    const isShortHeading = clean.length > 0 && clean.length <= 36 && rawLine.trim().length <= 48;
    let matchedKey = null;
    if (isShortHeading) {
      for (const h of headingMap) {
        if (h.regex.test(clean)) {
          matchedKey = h.key;
          break;
        }
      }
    }
    if (matchedKey) {
      current = matchedKey;
      if (!sections[current]) sections[current] = [];
    } else {
      if (!sections[current]) sections[current] = [];
      sections[current].push(rawLine);
    }
  }
  return sections;
}

function parseBulletBlocks(lines, defaultType = 'experience') {
  const items = [];
  let current = null;

  const flush = () => {
    if (current && (current.title || current.name || current.bullets.length)) {
      items.push(current);
    }
    current = null;
  };

  for (const raw of lines || []) {
    const line = raw.trim();
    if (!line) continue;

    const isBullet = /^[-•*▪‣]\s+/.test(line);
    if (isBullet) {
      if (!current) {
        current = defaultType === 'project'
          ? { name: 'Project', role: 'Builder', url: '', tags: [], summary: '', bullets: [] }
          : { title: 'Role', company: '', location: '', period: '', tags: [], bullets: [] };
      }
      current.bullets.push(line.replace(/^[-•*▪‣]\s+/, '').trim());
      continue;
    }

    // Likely a new entry header
    const periodMatch = line.match(/((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}|\d{4})\s*[-–—to]+\s*((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}|\d{4}|Present|Current|Now)/i);
    const period = periodMatch ? periodMatch[0] : '';
    const withoutPeriod = period ? line.replace(period, '').replace(/[|•—–-]+$/, '').trim() : line;

    // If current exists and has no bullets yet, and this line looks like a subtitle/period/summary
    if (current && current.bullets.length === 0 && !period && defaultType === 'project' && !current.summary) {
      current.summary = line;
      continue;
    }
    if (current && current.bullets.length === 0 && period && !current.period && defaultType === 'experience') {
      current.period = period;
      if (withoutPeriod && !current.company) current.company = withoutPeriod;
      continue;
    }

    flush();
    if (defaultType === 'project') {
      const urlMatch = line.match(/https?:\/\/[^\s)]+/i);
      const nameClean = withoutPeriod.replace(/https?:\/\/[^\s)]+/gi, '').replace(/[()|—–-]+$/, '').trim();
      current = {
        name: nameClean || 'Project',
        role: 'Creator / Full-Stack Builder',
        url: urlMatch ? urlMatch[0] : '',
        tags: [],
        summary: '',
        bullets: [],
      };
    } else {
      // Split "Title — Company" or "Title | Company" or "Title at Company"
      const splitParts = withoutPeriod.split(/\s*(?:\||—|–| - | at )\s*/i).filter(Boolean);
      current = {
        title: splitParts[0] || withoutPeriod || 'Role',
        company: splitParts[1] || '',
        location: splitParts[2] || '',
        period,
        tags: [],
        bullets: [],
      };
    }
  }
  flush();
  return items;
}

function parseEducation(lines) {
  const nonEmpty = (lines || []).map((l) => l.trim()).filter(Boolean);
  if (!nonEmpty.length) return [];
  const entries = [];
  let current = null;

  for (const line of nonEmpty) {
    if (/^[-•*]\s+/.test(line) && current) {
      current.highlights.push(line.replace(/^[-•*]\s+/, '').trim());
      continue;
    }
    const periodMatch = line.match(/\b(19|20)\d{2}\s*[-–—to]+\s*((19|20)\d{2}|Present)\b/i) || line.match(/\b(19|20)\d{2}\b/);
    const period = periodMatch ? periodMatch[0] : '';
    if (/bachelor|master|diploma|degree|certificate|university|institute|college/i.test(line) || !current) {
      if (current) entries.push(current);
      const parts = line.replace(period, '').split(/\s*[|—–,-]\s*/).filter(Boolean);
      current = {
        degree: parts[0] || line,
        institution: parts[1] || '',
        period,
        highlights: [],
      };
    } else if (!current.institution) {
      current.institution = line.replace(period, '').trim();
      if (period && !current.period) current.period = period;
    } else {
      current.highlights.push(line);
    }
  }
  if (current) entries.push(current);
  return entries;
}

export function parseRawResume(rawText, existingProfile = {}) {
  const text = String(rawText || '').trim();
  const sections = splitSections(text);
  const headerLines = (sections.header || []).map((l) => l.trim()).filter(Boolean);

  const email = (text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/) || [])[0] || existingProfile.candidate?.email || '';
  const phone = (text.match(/(?:\+?\d[\d\s\-()]{7,18}\d)/) || [])[0]?.trim() || existingProfile.candidate?.phone || '';
  const urls = extractUrls(text);

  // First non-contact line in header is typically the candidate's name
  const guessedName = headerLines.find(
    (l) => !/@/.test(l) && !/https?:\/\//i.test(l) && !/^\+?\d/.test(l) && l.length <= 50 && !/^#/.test(l)
  )?.replace(/^#+\s*/, '') || headerLines[0]?.replace(/^#+\s*/, '') || existingProfile.candidate?.fullName || '';

  // Detect skills from dictionary + explicit skills section
  const detectedSkills = new Set();
  for (const skill of KNOWN_SKILLS) {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i').test(text)) {
      detectedSkills.add(skill);
    }
  }

  for (const line of sections.skills || []) {
    const cleaned = line.replace(/^[-•*]\s*/, '').replace(/^[^:]+:\s*/, '');
    for (const token of cleaned.split(/[,|•/]+/).map((s) => s.trim()).filter((s) => s.length >= 2 && s.length <= 36)) {
      detectedSkills.add(token);
    }
  }

  const allSkills = Array.from(detectedSkills);
  const experience = parseBulletBlocks(sections.experience, 'experience');
  const projects = parseBulletBlocks(sections.projects, 'project');
  const education = parseEducation(sections.education);

  const summaryText = (sections.summary || []).map((l) => l.trim()).filter(Boolean).join(' ');

  return {
    ...existingProfile,
    profileComplete: Boolean(guessedName && (experience.length || projects.length || allSkills.length >= 4)),
    candidate: {
      ...(existingProfile.candidate || {}),
      fullName: guessedName || existingProfile.candidate?.fullName || '',
      email,
      phone,
      links: {
        github: urls.github || existingProfile.candidate?.links?.github || '',
        linkedin: urls.linkedin || existingProfile.candidate?.links?.linkedin || '',
        portfolio: urls.portfolio || existingProfile.candidate?.links?.portfolio || '',
        x: urls.x || existingProfile.candidate?.links?.x || '',
      },
      headline: existingProfile.candidate?.headline || 'Full-Stack AI Builder & Business-Minded Solutions / Product Technologist',
      rawSummary: summaryText || existingProfile.candidate?.rawSummary || '',
    },
    skills: {
      core: allSkills.length ? allSkills.slice(0, 16) : (existingProfile.skills?.core || []),
      secondary: allSkills.length > 16 ? allSkills.slice(16, 32) : (existingProfile.skills?.secondary || []),
    },
    experience: experience.length ? experience : (existingProfile.experience || []),
    projects: projects.length ? projects : (existingProfile.projects || []),
    education: education.length ? education : (existingProfile.education || []),
  };
}
