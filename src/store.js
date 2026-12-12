import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ROOT_DIR = path.resolve(__dirname, '..');
export const DATA_DIR = path.join(ROOT_DIR, 'data');
export const PROFILE_DIR = path.join(ROOT_DIR, 'profile');
export const CONFIG_DIR = path.join(ROOT_DIR, 'config');
export const APPS_DIR = path.join(ROOT_DIR, 'applications');

export const PATHS = {
  profile: path.join(PROFILE_DIR, 'master-profile.json'),
  profileExample: path.join(PROFILE_DIR, 'master-profile.example.json'),
  rawResume: path.join(PROFILE_DIR, 'resume-raw.md'),
  watchlist: path.join(CONFIG_DIR, 'watchlist.json'),
  jobs: path.join(DATA_DIR, 'jobs.json'),
  outreach: path.join(DATA_DIR, 'outreach.json'),
  runs: path.join(DATA_DIR, 'runs.json'),
};

export function ensureDirs() {
  for (const dir of [DATA_DIR, PROFILE_DIR, CONFIG_DIR, APPS_DIR]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function readJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    console.warn(`[store] Failed to parse ${filePath}: ${err.message}`);
    return fallback;
  }
}

export function writeJsonAtomic(filePath, data) {
  ensureDirs();
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2) + '\n', 'utf8');
  fs.renameSync(tmpPath, filePath);
}

export function readProfile() {
  const defaultProfile = {
    profileComplete: false,
    candidate: { fullName: '', headline: '', links: {}, positioningTracks: {} },
    preferences: {},
    skills: { core: [], secondary: [] },
    education: [],
    experience: [],
    projects: [],
    visaContext: { australianCitizen: true, notes: [] },
  };
  if (fs.existsSync(PATHS.profile)) {
    return readJson(PATHS.profile, defaultProfile);
  }
  return readJson(PATHS.profileExample, defaultProfile);
}

export function saveProfile(profile) {
  writeJsonAtomic(PATHS.profile, profile);
  return profile;
}

export function readRawResume() {
  try {
    if (!fs.existsSync(PATHS.rawResume)) return '';
    return fs.readFileSync(PATHS.rawResume, 'utf8');
  } catch {
    return '';
  }
}

export function saveRawResume(text) {
  ensureDirs();
  fs.writeFileSync(PATHS.rawResume, text, 'utf8');
}

export function readWatchlist() {
  return readJson(PATHS.watchlist, { feeds: {}, atsBoards: { greenhouse: [], ashby: [], lever: [] } });
}

export function saveWatchlist(watchlist) {
  writeJsonAtomic(PATHS.watchlist, watchlist);
  return watchlist;
}

export function readJobs() {
  return readJson(PATHS.jobs, []);
}

export function saveJobs(jobs) {
  writeJsonAtomic(PATHS.jobs, jobs);
  return jobs;
}

export function readOutreach() {
  return readJson(PATHS.outreach, []);
}

export function saveOutreach(items) {
  writeJsonAtomic(PATHS.outreach, items);
  return items;
}

export function readRuns() {
  return readJson(PATHS.runs, []);
}

export function saveRuns(runs) {
  writeJsonAtomic(PATHS.runs, runs);
  return runs;
}

export function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'item';
}

export function makeJobId(company, title, url) {
  const key = `${String(company || '').trim().toLowerCase()}|${String(title || '').trim().toLowerCase()}|${normalizeUrl(url)}`;
  return crypto.createHash('sha1').update(key).digest('hex').slice(0, 12);
}

export function makeDedupKey(company, title) {
  const c = String(company || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const t = String(title || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return `${c}::${t}`;
}

export function normalizeUrl(url) {
  try {
    const u = new URL(String(url || '').trim());
    u.hash = '';
    for (const p of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'ref', 'gh_src']) {
      u.searchParams.delete(p);
    }
    return u.toString();
  } catch {
    return String(url || '').trim();
  }
}

export function stripHtml(html) {
  if (!html) return '';
  const decoded = String(html)
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&#x2F;/g, '/')
    .replace(/&amp;/g, '&');

  return decoded
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h1|h2|h3|h4|tr)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&#x2F;/gi, '/')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
