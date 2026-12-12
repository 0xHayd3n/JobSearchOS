import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  ROOT_DIR,
  APPS_DIR,
  readJobs,
  saveJobs,
  readProfile,
  saveProfile,
  readRawResume,
  saveRawResume,
  readOutreach,
  saveOutreach,
  readWatchlist,
  saveWatchlist,
  readRuns,
  makeJobId,
  normalizeUrl,
  ensureDirs,
} from './store.js';
import { scoreJob } from './scorer.js';
import { runDiscovery, rescoreAllJobs } from './discover.js';
import { generateApplicationKit } from './generator.js';
import { parseRawResume } from './parser.js';
import { fetchGreenhouseJobDetail } from './sources.js';

const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const PORT = Number(process.env.PORT || 4173);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 5 * 1024 * 1024) {
      throw new Error('Request body too large');
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  return JSON.parse(raw);
}

function serveStaticFile(res, baseDir, reqSubPath) {
  const safePath = path.normalize(reqSubPath).replace(/^(\.\.[/\\])+/, '');
  const fullPath = path.resolve(baseDir, safePath);
  if (!fullPath.startsWith(path.resolve(baseDir))) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const ext = path.extname(fullPath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': 'no-store',
  });
  fs.createReadStream(fullPath).pipe(res);
}

function readKitFiles(folderName) {
  if (!folderName) return null;
  const dir = path.resolve(APPS_DIR, path.basename(folderName));
  if (!fs.existsSync(dir)) return null;
  const safeRead = (name) => {
    const p = path.join(dir, name);
    return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '';
  };
  return {
    folderName: path.basename(folderName),
    kitDir: dir,
    resumeUrl: `/applications/${encodeURIComponent(path.basename(folderName))}/resume.html`,
    contents: {
      resumeHtml: safeRead('resume.html'),
      coverNoteMd: safeRead('cover-note.md'),
      outreachMd: safeRead('outreach.md'),
      briefMd: safeRead('brief.md'),
    },
  };
}

let discoveryInFlight = null;

export function createServer() {
  ensureDirs();

  return http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
    const pathname = url.pathname;
    const method = req.method || 'GET';

    try {
      // API Routes
      if (pathname === '/api/health' && method === 'GET') {
        return sendJson(res, 200, { ok: true, time: new Date().toISOString() });
      }

      if (pathname === '/api/state' && method === 'GET') {
        const jobs = readJobs();
        const profile = readProfile();
        const outreach = readOutreach();
        const runs = readRuns();
        const watchlist = readWatchlist();
        const rawResume = readRawResume();
        return sendJson(res, 200, {
          jobs,
          profile,
          rawResume,
          outreach,
          runs,
          watchlist,
          discovering: Boolean(discoveryInFlight),
        });
      }

      if (pathname === '/api/discover' && method === 'POST') {
        const body = await readBody(req);
        if (!discoveryInFlight) {
          discoveryInFlight = runDiscovery({ sources: body.sources || null }).finally(() => {
            discoveryInFlight = null;
          });
        }
        const summary = await discoveryInFlight;
        return sendJson(res, 200, { ok: true, summary, jobs: readJobs(), runs: readRuns() });
      }

      if (pathname === '/api/jobs' && method === 'POST') {
        const body = await readBody(req);
        if (!body.title || !body.company) {
          return sendJson(res, 400, { error: 'Title and company are required.' });
        }
        const jobs = readJobs();
        const profile = readProfile();
        const jobUrl = normalizeUrl(body.url || `https://manual.local/${Date.now()}`);
        const id = makeJobId(body.company, body.title, jobUrl);
        const now = new Date().toISOString();
        const record = {
          id,
          source: 'manual',
          sourceLabel: body.sourceLabel || 'Manual Add',
          title: String(body.title).trim(),
          company: String(body.company).trim(),
          location: String(body.location || 'Remote').trim(),
          remote: Boolean(body.remote ?? /remote/i.test(String(body.location || ''))),
          url: jobUrl,
          salary: String(body.salary || '').trim(),
          contactEmail: String(body.contactEmail || '').trim(),
          postedAt: now,
          tags: Array.isArray(body.tags) ? body.tags : ['manual'],
          companyTags: Array.isArray(body.companyTags) ? body.companyTags : [],
          description: String(body.description || '').trim(),
          status: body.status || 'shortlisted',
          starred: true,
          notes: String(body.notes || '').trim(),
          kitDir: '',
          appliedAt: null,
          followUpAt: null,
          firstSeenAt: now,
          lastSeenAt: now,
        };
        Object.assign(record, scoreJob(record, profile));

        const idx = jobs.findIndex((j) => j.id === id);
        if (idx >= 0) jobs[idx] = { ...jobs[idx], ...record };
        else jobs.unshift(record);
        jobs.sort((a, b) => b.fitScore - a.fitScore);
        saveJobs(jobs);
        return sendJson(res, 201, { ok: true, job: record });
      }

      const jobMatch = pathname.match(/^\/api\/jobs\/([^/]+)$/);
      if (jobMatch && method === 'PATCH') {
        const id = decodeURIComponent(jobMatch[1]);
        const body = await readBody(req);
        const jobs = readJobs();
        const job = jobs.find((j) => j.id === id);
        if (!job) return sendJson(res, 404, { error: 'Job not found' });

        const allowed = ['status', 'starred', 'notes', 'appliedAt', 'followUpAt', 'salary', 'contactEmail', 'location'];
        for (const k of allowed) {
          if (body[k] !== undefined) job[k] = body[k];
        }
        if (body.status === 'applied' && !job.appliedAt) {
          job.appliedAt = new Date().toISOString();
          if (!job.followUpAt) {
            job.followUpAt = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
          }
        }
        saveJobs(jobs);
        return sendJson(res, 200, { ok: true, job });
      }

      if (jobMatch && method === 'DELETE') {
        const id = decodeURIComponent(jobMatch[1]);
        const jobs = readJobs().filter((j) => j.id !== id);
        saveJobs(jobs);
        return sendJson(res, 200, { ok: true });
      }

      const kitMatch = pathname.match(/^\/api\/jobs\/([^/]+)\/kit$/);
      if (kitMatch && method === 'GET') {
        const id = decodeURIComponent(kitMatch[1]);
        const job = readJobs().find((j) => j.id === id);
        if (!job) return sendJson(res, 404, { error: 'Job not found' });
        const kit = readKitFiles(job.kitDir);
        return sendJson(res, 200, { ok: true, kit });
      }

      if (kitMatch && method === 'POST') {
        const id = decodeURIComponent(kitMatch[1]);
        const jobs = readJobs();
        const job = jobs.find((j) => j.id === id);
        if (!job) return sendJson(res, 404, { error: 'Job not found' });

        // Lazily hydrate Greenhouse full JD right before tailoring
        if (job.source === 'greenhouse' && !job.description && job.sourceMeta?.boardToken && job.sourceMeta?.ghJobId) {
          const detail = await fetchGreenhouseJobDetail(job.sourceMeta.boardToken, job.sourceMeta.ghJobId);
          if (detail) {
            job.description = detail;
            Object.assign(job, scoreJob(job, readProfile()));
          }
        }

        const profile = readProfile();
        const kit = generateApplicationKit(job, profile);
        job.kitDir = kit.folderName;
        if (job.status === 'discovered' || job.status === 'shortlisted') {
          job.status = 'tailored';
        }
        saveJobs(jobs);
        return sendJson(res, 200, {
          ok: true,
          job,
          kit: {
            ...kit,
            resumeUrl: `/applications/${encodeURIComponent(kit.folderName)}/resume.html`,
          },
        });
      }

      if (pathname === '/api/profile' && method === 'GET') {
        return sendJson(res, 200, { profile: readProfile(), rawResume: readRawResume() });
      }

      if (pathname === '/api/profile' && method === 'PUT') {
        const body = await readBody(req);
        const saved = saveProfile(body.profile || body);
        const rescore = rescoreAllJobs();
        return sendJson(res, 200, { ok: true, profile: saved, ...rescore, jobs: readJobs() });
      }

      if (pathname === '/api/profile/import-resume' && method === 'POST') {
        const body = await readBody(req);
        const rawText = String(body.rawResume || '').trim();
        if (!rawText) return sendJson(res, 400, { error: 'Resume text is empty.' });

        saveRawResume(rawText);
        const existing = readProfile();
        const parsed = parseRawResume(rawText, existing);
        saveProfile(parsed);
        const rescore = rescoreAllJobs();
        return sendJson(res, 200, { ok: true, profile: parsed, rawResume: rawText, ...rescore, jobs: readJobs() });
      }

      if (pathname === '/api/watchlist' && method === 'GET') {
        return sendJson(res, 200, { watchlist: readWatchlist() });
      }

      if (pathname === '/api/watchlist' && method === 'PUT') {
        const body = await readBody(req);
        const saved = saveWatchlist(body.watchlist || body);
        return sendJson(res, 200, { ok: true, watchlist: saved });
      }

      if (pathname === '/api/outreach' && method === 'GET') {
        return sendJson(res, 200, { outreach: readOutreach() });
      }

      if (pathname === '/api/outreach' && method === 'POST') {
        const body = await readBody(req);
        if (!body.contactName && !body.company) {
          return sendJson(res, 400, { error: 'Contact name or company is required.' });
        }
        const items = readOutreach();
        const item = {
          id: crypto.randomUUID().slice(0, 10),
          jobId: body.jobId || '',
          company: String(body.company || '').trim(),
          roleTitle: String(body.roleTitle || '').trim(),
          contactName: String(body.contactName || 'Hiring Manager').trim(),
          contactRole: String(body.contactRole || '').trim(),
          channel: body.channel || 'Email',
          contactHandle: String(body.contactHandle || '').trim(),
          status: body.status || 'to_contact',
          followUpDate: body.followUpDate || new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
          notes: String(body.notes || '').trim(),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        items.unshift(item);
        saveOutreach(items);
        return sendJson(res, 201, { ok: true, item });
      }

      const outreachMatch = pathname.match(/^\/api\/outreach\/([^/]+)$/);
      if (outreachMatch && method === 'PATCH') {
        const id = decodeURIComponent(outreachMatch[1]);
        const body = await readBody(req);
        const items = readOutreach();
        const item = items.find((i) => i.id === id);
        if (!item) return sendJson(res, 404, { error: 'Outreach entry not found' });
        for (const k of ['contactName', 'contactRole', 'channel', 'contactHandle', 'status', 'followUpDate', 'notes', 'company', 'roleTitle']) {
          if (body[k] !== undefined) item[k] = body[k];
        }
        item.updatedAt = new Date().toISOString();
        saveOutreach(items);
        return sendJson(res, 200, { ok: true, item });
      }

      if (outreachMatch && method === 'DELETE') {
        const id = decodeURIComponent(outreachMatch[1]);
        saveOutreach(readOutreach().filter((i) => i.id !== id));
        return sendJson(res, 200, { ok: true });
      }

      // Serve generated application kits
      if (pathname.startsWith('/applications/') && method === 'GET') {
        const rel = decodeURIComponent(pathname.slice('/applications/'.length));
        return serveStaticFile(res, APPS_DIR, rel);
      }

      // Serve frontend static assets
      const staticRel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      return serveStaticFile(res, PUBLIC_DIR, staticRel);
    } catch (err) {
      console.error(`[server] Error on ${method} ${pathname}:`, err);
      return sendJson(res, 500, { error: err.message || 'Internal server error' });
    }
  });
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const server = createServer();
  server.listen(PORT, '127.0.0.1', () => {
    console.log(`\n  JobSearchOS running at http://localhost:${PORT}\n`);
  });
}
