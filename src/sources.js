import { stripHtml, normalizeUrl } from './store.js';

const USER_AGENT = 'JobSearchOS/1.0 (+local-personal-job-search-assistant)';

const RELEVANT_TITLE_REGEX = /\b(engineer|developer|software|full[\s-]*stack|frontend|front[\s-]*end|backend|back[\s-]*end|product\s*manager|product\s*owner|product\s*specialist|product\s*operations|solutions?|forward[\s-]*deployed|implementation|technical\s*account|sales\s*engineer|pre[\s-]*sales|devrel|developer\s*advocate|developer\s*relations|ai|ml|machine\s*learning|llm|data|automation|growth|founding|prototype|architect|integration|customer\s*engineer|technical\s*program)\b/i;

const EXCLUDE_TITLE_REGEX = /\b(accountant|payroll|recruiter|talent\s*acquisition|legal\s*counsel|paralegal|facilities|receptionist|executive\s*assistant|office\s*manager|nurse|physician|driver|warehouse|chef|housekeeping|payroll|tax\s*manager)\b/i;

function isRelevantTitle(title) {
  const t = String(title || '');
  if (!t || EXCLUDE_TITLE_REGEX.test(t)) return false;
  return RELEVANT_TITLE_REGEX.test(t);
}

async function fetchJson(url, timeoutMs = 10000) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  return res.json();
}

async function runPool(items, concurrency, worker) {
  const results = [];
  let idx = 0;
  async function next() {
    while (idx < items.length) {
      const current = items[idx++];
      try {
        const res = await worker(current);
        results.push(res);
      } catch (err) {
        results.push({ error: err.message, item: current });
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, next));
  return results;
}

export async function fetchRemotive(cfg = {}) {
  const categories = cfg.categories || ['software-dev', 'product', 'sales-business', 'data'];
  const jobs = [];
  const errors = [];

  await runPool(categories, 3, async (cat) => {
    try {
      const data = await fetchJson(`https://remotive.com/api/remote-jobs?category=${encodeURIComponent(cat)}&limit=50`, 12000);
      for (const j of data.jobs || []) {
        if (!isRelevantTitle(j.title)) continue;
        jobs.push({
          source: 'remotive',
          sourceLabel: 'Remotive',
          title: j.title,
          company: j.company_name,
          location: j.candidate_required_location || 'Worldwide',
          remote: true,
          url: normalizeUrl(j.url),
          salary: j.salary || '',
          postedAt: j.publication_date || null,
          tags: Array.isArray(j.tags) ? j.tags.slice(0, 10) : [],
          companyTags: ['global-remote'],
          description: stripHtml(j.description || '').slice(0, 8000),
        });
      }
    } catch (err) {
      errors.push(`remotive/${cat}: ${err.message}`);
    }
  });

  return { source: 'remotive', jobs, errors };
}

export async function fetchJobicy(cfg = {}) {
  const count = cfg.count || 50;
  const jobs = [];
  const errors = [];
  try {
    const data = await fetchJson(`https://jobicy.com/api/v2/remote-jobs?count=${count}`, 12000);
    for (const j of data.jobs || []) {
      if (!isRelevantTitle(j.jobTitle)) continue;
      const salary =
        j.annualSalaryMin && j.annualSalaryMax
          ? `${j.salaryCurrency || 'USD'} ${j.annualSalaryMin}–${j.annualSalaryMax}`
          : '';
      jobs.push({
        source: 'jobicy',
        sourceLabel: 'Jobicy',
        title: stripHtml(j.jobTitle),
        company: stripHtml(j.companyName),
        location: j.jobGeo || 'Anywhere',
        remote: true,
        url: normalizeUrl(j.url),
        salary,
        postedAt: j.pubDate || null,
        tags: [...(j.jobIndustry || []), ...(j.jobType || [])].map(stripHtml).slice(0, 8),
        companyTags: ['remote'],
        description: stripHtml(j.jobDescription || j.jobExcerpt || '').slice(0, 8000),
      });
    }
  } catch (err) {
    errors.push(`jobicy: ${err.message}`);
  }
  return { source: 'jobicy', jobs, errors };
}

export async function fetchArbeitnow(cfg = {}) {
  const pages = cfg.pages || 2;
  const jobs = [];
  const errors = [];
  for (let p = 1; p <= pages; p++) {
    try {
      const data = await fetchJson(`https://www.arbeitnow.com/api/job-board-api?page=${p}`, 12000);
      for (const j of data.data || []) {
        if (!isRelevantTitle(j.title)) continue;
        jobs.push({
          source: 'arbeitnow',
          sourceLabel: 'Arbeitnow',
          title: j.title,
          company: j.company_name,
          location: j.remote ? `Remote (${j.location || 'International'})` : j.location || 'Europe / International',
          remote: Boolean(j.remote),
          url: normalizeUrl(j.url),
          salary: '',
          postedAt: j.created_at ? new Date(j.created_at * 1000).toISOString() : null,
          tags: Array.isArray(j.tags) ? j.tags.slice(0, 8) : [],
          companyTags: j.remote ? ['remote'] : ['relocation'],
          description: stripHtml(j.description || '').slice(0, 8000),
        });
      }
    } catch (err) {
      errors.push(`arbeitnow/p${p}: ${err.message}`);
    }
  }
  return { source: 'arbeitnow', jobs, errors };
}

export async function fetchRemoteOk() {
  const jobs = [];
  const errors = [];
  try {
    const data = await fetchJson('https://remoteok.com/api', 12000);
    const rows = Array.isArray(data) ? data.slice(1) : [];
    for (const j of rows) {
      if (!j || !j.position || !isRelevantTitle(j.position)) continue;
      const salary =
        j.salary_min && j.salary_max
          ? `USD ${j.salary_min.toLocaleString()}–${j.salary_max.toLocaleString()}`
          : '';
      jobs.push({
        source: 'remoteok',
        sourceLabel: 'RemoteOK',
        title: stripHtml(j.position),
        company: stripHtml(j.company || 'Unknown'),
        location: j.location || 'Worldwide',
        remote: true,
        url: normalizeUrl(j.apply_url || j.url || `https://remoteok.com/remote-jobs/${j.id}`),
        salary,
        postedAt: j.date || (j.epoch ? new Date(j.epoch * 1000).toISOString() : null),
        tags: Array.isArray(j.tags) ? j.tags.slice(0, 10) : [],
        companyTags: ['global-remote'],
        description: stripHtml(j.description || '').slice(0, 8000),
      });
    }
  } catch (err) {
    errors.push(`remoteok: ${err.message}`);
  }
  return { source: 'remoteok', jobs, errors };
}

export async function fetchHnWhoIsHiring(cfg = {}) {
  const maxComments = cfg.maxComments || 100;
  const jobs = [];
  const errors = [];
  try {
    const search = await fetchJson(
      'https://hn.algolia.com/api/v1/search_by_date?query=%22Ask+HN:+Who+is+hiring%22&tags=story,author_whoishiring&hitsPerPage=2',
      12000
    );
    const story = (search.hits || [])[0];
    if (!story) return { source: 'hn-who-is-hiring', jobs, errors };

    const commentsData = await fetchJson(
      `https://hn.algolia.com/api/v1/search_by_date?tags=comment,story_${story.objectID}&hitsPerPage=${Math.min(maxComments, 150)}`,
      12000
    );

    for (const c of commentsData.hits || []) {
      if (String(c.parent_id) !== String(story.objectID)) continue; // top-level postings only
      const text = stripHtml(c.comment_text || '');
      if (!text || text.length < 60) continue;

      const firstLine = text.split('\n')[0].trim();
      const parts = firstLine.split('|').map((s) => s.trim()).filter(Boolean);
      if (parts.length < 2) continue;

      const company = parts[0].replace(/\s*\(https?:\/\/[^)]+\)/g, '').slice(0, 60);
      const headerRest = parts.slice(1).join(' | ');
      const roleCandidate = parts[1] || 'Engineering / Product Role';
      const locationCandidate = parts.slice(2).join(' | ') || (/\bremote\b/i.test(headerRest) ? 'Remote' : 'See HN post');

      if (!isRelevantTitle(firstLine) && !/\b(ai|llm|full[\s-]*stack|engineer|product|solutions|developer)\b/i.test(text.slice(0, 500))) {
        continue;
      }

      const urlMatch = text.match(/https?:\/\/[^\s)>"']+/i);
      const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
      const hnLink = `https://news.ycombinator.com/item?id=${c.objectID}`;

      jobs.push({
        source: 'hn-who-is-hiring',
        sourceLabel: `HN Who's Hiring`,
        title: roleCandidate.slice(0, 100),
        company,
        location: locationCandidate.slice(0, 100),
        remote: /\bremote\b/i.test(firstLine) || /\bremote\b/i.test(text.slice(0, 400)),
        url: normalizeUrl(urlMatch ? urlMatch[0] : hnLink),
        hnUrl: hnLink,
        contactEmail: emailMatch ? emailMatch[0] : '',
        salary: (text.match(/\$\d{2,3}k[\s–-]+\$?\d{2,3}k/i) || [])[0] || '',
        postedAt: c.created_at || null,
        tags: ['hn-startup', 'direct-founder'],
        companyTags: /\b(ai|llm|agent|ml)\b/i.test(text) ? ['ai-native', 'startup'] : ['startup'],
        description: text.slice(0, 8000),
      });
    }
  } catch (err) {
    errors.push(`hn-who-is-hiring: ${err.message}`);
  }
  return { source: 'hn-who-is-hiring', jobs, errors };
}

export async function fetchGreenhouseBoards(boards = []) {
  const jobs = [];
  const errors = [];
  const activeBoards = boards.filter((b) => b && b.token);

  await runPool(activeBoards, 6, async (board) => {
    try {
      // Omit ?content=true on bulk board listing so giant boards (Agoda, Stripe, Anthropic, Cloudflare) respond in <1s
      const data = await fetchJson(
        `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board.token)}/jobs`,
        15000
      );
      for (const j of data.jobs || []) {
        if (!isRelevantTitle(j.title)) continue;
        const loc = j.location?.name || '';
        const dept = (j.departments || []).map((d) => d.name).filter(Boolean);
        jobs.push({
          source: 'greenhouse',
          sourceLabel: 'Greenhouse ATS',
          sourceMeta: { boardToken: board.token, ghJobId: j.id },
          title: j.title,
          company: board.company || board.token,
          location: loc || 'See listing',
          remote: /\b(remote|anywhere|worldwide|global)\b/i.test(loc) || (!loc && (board.tags || []).includes('global-remote')),
          url: normalizeUrl(j.absolute_url),
          salary: '',
          postedAt: j.updated_at || j.first_published || null,
          tags: dept.slice(0, 5),
          companyTags: board.tags || [],
          description: stripHtml(j.content || '').slice(0, 8000),
        });
      }
    } catch (err) {
      errors.push(`greenhouse/${board.token}: ${err.message}`);
    }
  });

  return { source: 'greenhouse', jobs, errors };
}

export async function fetchGreenhouseJobDetail(boardToken, ghJobId) {
  if (!boardToken || !ghJobId) return '';
  try {
    const data = await fetchJson(
      `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(boardToken)}/jobs/${encodeURIComponent(ghJobId)}`,
      10000
    );
    return stripHtml(data.content || '').slice(0, 10000);
  } catch {
    return '';
  }
}

export async function fetchAshbyBoards(boards = []) {
  const jobs = [];
  const errors = [];
  const activeBoards = boards.filter((b) => b && b.token);

  await runPool(activeBoards, 6, async (board) => {
    try {
      const data = await fetchJson(
        `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(board.token)}`,
        10000
      );
      for (const j of data.jobs || []) {
        if (!isRelevantTitle(j.title)) continue;
        const locParts = [j.location, ...(j.secondaryLocations || []).map((l) => l.location)].filter(Boolean);
        const loc = locParts.join(' / ') || (j.isRemote ? 'Remote' : 'See listing');
        jobs.push({
          source: 'ashby',
          sourceLabel: 'Ashby ATS',
          title: j.title,
          company: board.company || board.token,
          location: loc,
          remote: Boolean(j.isRemote) || /\bremote\b/i.test(loc),
          url: normalizeUrl(j.jobUrl || j.applyUrl),
          salary: j.compensation?.compensationTierSummary || '',
          postedAt: j.publishedAt || null,
          tags: [j.department, j.team, j.employmentType].filter(Boolean).slice(0, 5),
          companyTags: board.tags || [],
          description: stripHtml(j.descriptionPlain || j.descriptionHtml || '').slice(0, 8000),
        });
      }
    } catch (err) {
      errors.push(`ashby/${board.token}: ${err.message}`);
    }
  });

  return { source: 'ashby', jobs, errors };
}

export async function fetchLeverBoards(boards = []) {
  const jobs = [];
  const errors = [];
  const activeBoards = boards.filter((b) => b && b.token);

  await runPool(activeBoards, 5, async (board) => {
    try {
      const data = await fetchJson(
        `https://api.lever.co/v0/postings/${encodeURIComponent(board.token)}?mode=json`,
        10000
      );
      for (const j of Array.isArray(data) ? data : []) {
        if (!isRelevantTitle(j.text)) continue;
        const loc = j.categories?.location || '';
        const workplace = j.workplaceType || '';
        const fullDesc = [
          j.descriptionPlain || stripHtml(j.description || ''),
          ...(j.lists || []).map((l) => `${l.text}\n${stripHtml(l.content)}`),
          j.additionalPlain || '',
        ].join('\n\n');
        jobs.push({
          source: 'lever',
          sourceLabel: 'Lever ATS',
          title: j.text,
          company: board.company || board.token,
          location: workplace === 'remote' && !/remote/i.test(loc) ? `Remote (${loc || 'Global'})` : loc || 'See listing',
          remote: workplace === 'remote' || /\bremote\b/i.test(loc),
          url: normalizeUrl(j.hostedUrl || j.applyUrl),
          salary: '',
          postedAt: j.createdAt ? new Date(j.createdAt).toISOString() : null,
          tags: [j.categories?.department, j.categories?.team].filter(Boolean),
          companyTags: board.tags || [],
          description: fullDesc.slice(0, 8000),
        });
      }
    } catch (err) {
      errors.push(`lever/${board.token}: ${err.message}`);
    }
  });

  return { source: 'lever', jobs, errors };
}
