import { fileURLToPath } from 'node:url';
import {
  readJobs,
  saveJobs,
  readProfile,
  readWatchlist,
  readRuns,
  saveRuns,
  makeJobId,
  makeDedupKey,
} from './store.js';
import { scoreJob } from './scorer.js';
import {
  fetchRemotive,
  fetchJobicy,
  fetchArbeitnow,
  fetchRemoteOk,
  fetchHnWhoIsHiring,
  fetchGreenhouseBoards,
  fetchAshbyBoards,
  fetchLeverBoards,
} from './sources.js';

export async function runDiscovery(options = {}) {
  const startedAt = new Date().toISOString();
  const profile = readProfile();
  const watchlist = readWatchlist();
  const existingJobs = readJobs();

  const enabledSources = options.sources || null; // optional array of source names
  const want = (name) => !enabledSources || enabledSources.includes(name);

  const tasks = [];
  if (want('remotive') && watchlist.feeds?.remotive?.enabled !== false) {
    tasks.push(fetchRemotive(watchlist.feeds?.remotive));
  }
  if (want('jobicy') && watchlist.feeds?.jobicy?.enabled !== false) {
    tasks.push(fetchJobicy(watchlist.feeds?.jobicy));
  }
  if (want('arbeitnow') && watchlist.feeds?.arbeitnow?.enabled !== false) {
    tasks.push(fetchArbeitnow(watchlist.feeds?.arbeitnow));
  }
  if (want('remoteok') && watchlist.feeds?.remoteok?.enabled !== false) {
    tasks.push(fetchRemoteOk());
  }
  if (want('hn-who-is-hiring') && watchlist.feeds?.hnWhoIsHiring?.enabled !== false) {
    tasks.push(fetchHnWhoIsHiring(watchlist.feeds?.hnWhoIsHiring));
  }
  if (want('greenhouse') && watchlist.atsBoards?.greenhouse?.length) {
    tasks.push(fetchGreenhouseBoards(watchlist.atsBoards.greenhouse));
  }
  if (want('ashby') && watchlist.atsBoards?.ashby?.length) {
    tasks.push(fetchAshbyBoards(watchlist.atsBoards.ashby));
  }
  if (want('lever') && watchlist.atsBoards?.lever?.length) {
    tasks.push(fetchLeverBoards(watchlist.atsBoards.lever));
  }

  const results = await Promise.all(tasks);

  const byId = new Map();
  const byDedup = new Map();
  for (const job of existingJobs) {
    byId.set(job.id, job);
    byDedup.set(makeDedupKey(job.company, job.title), job);
  }

  let fetchedCount = 0;
  let newCount = 0;
  let updatedCount = 0;
  const sourceStats = {};
  const errors = [];

  for (const r of results) {
    sourceStats[r.source] = { fetched: r.jobs.length, errors: r.errors.length };
    errors.push(...r.errors);

    for (const raw of r.jobs) {
      if (!raw.title || !raw.company || !raw.url) continue;
      fetchedCount++;

      const id = makeJobId(raw.company, raw.title, raw.url);
      const dedupKey = makeDedupKey(raw.company, raw.title);
      const existing = byId.get(id) || byDedup.get(dedupKey);
      const now = new Date().toISOString();

      if (existing) {
        // Merge fresher metadata while preserving all user pipeline state
        const merged = {
          ...existing,
          location: raw.location || existing.location,
          salary: raw.salary || existing.salary,
          postedAt: raw.postedAt || existing.postedAt,
          description: raw.description && raw.description.length > (existing.description || '').length
            ? raw.description
            : existing.description,
          tags: Array.from(new Set([...(existing.tags || []), ...(raw.tags || [])])).slice(0, 12),
          companyTags: Array.from(new Set([...(existing.companyTags || []), ...(raw.companyTags || [])])).slice(0, 10),
          lastSeenAt: now,
        };
        const evaluation = scoreJob(merged, profile);
        Object.assign(merged, evaluation);
        byId.set(merged.id, merged);
        byDedup.set(dedupKey, merged);
        updatedCount++;
      } else {
        const record = {
          id,
          status: 'discovered',
          starred: false,
          notes: '',
          kitDir: '',
          appliedAt: null,
          followUpAt: null,
          firstSeenAt: now,
          lastSeenAt: now,
          ...raw,
        };
        const evaluation = scoreJob(record, profile);
        Object.assign(record, evaluation);

        // Keep high-signal & international listings; drop pure noise (< 25) unless SEA/remote
        if (record.fitScore < 20 && !record.seaFriendly) continue;

        byId.set(id, record);
        byDedup.set(dedupKey, record);
        newCount++;
      }
    }
  }

  const allJobs = Array.from(byId.values()).sort((a, b) => {
    // Active pipeline items preserve score sort
    if (b.fitScore !== a.fitScore) return b.fitScore - a.fitScore;
    return String(b.postedAt || b.firstSeenAt || '').localeCompare(String(a.postedAt || a.firstSeenAt || ''));
  });

  saveJobs(allJobs);

  const summary = {
    startedAt,
    finishedAt: new Date().toISOString(),
    fetchedCount,
    newCount,
    updatedCount,
    totalTracked: allJobs.length,
    highFitCount: allJobs.filter((j) => j.fitScore >= 70 && j.outsideAustralia).length,
    seaFriendlyCount: allJobs.filter((j) => j.seaFriendly && j.outsideAustralia).length,
    sourceStats,
    errors: errors.slice(0, 25),
  };

  const runs = readRuns();
  runs.unshift(summary);
  saveRuns(runs.slice(0, 30));

  return summary;
}

export function rescoreAllJobs() {
  const profile = readProfile();
  const jobs = readJobs();
  for (const job of jobs) {
    Object.assign(job, scoreJob(job, profile));
  }
  jobs.sort((a, b) => b.fitScore - a.fitScore);
  saveJobs(jobs);
  return { rescored: jobs.length };
}

// CLI execution
const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  console.log('[JobSearchOS] Running international & AI job discovery scan...');
  runDiscovery()
    .then((summary) => {
      console.log('\nDiscovery Complete:');
      console.log(`  Fetched:      ${summary.fetchedCount}`);
      console.log(`  New Added:    ${summary.newCount}`);
      console.log(`  Updated:      ${summary.updatedCount}`);
      console.log(`  Total Stored: ${summary.totalTracked}`);
      console.log(`  High-Fit (70+): ${summary.highFitCount}`);
      console.log(`  SEA-Friendly: ${summary.seaFriendlyCount}`);
      console.log('  Sources:', JSON.stringify(summary.sourceStats));
      if (summary.errors.length) {
        console.log(`  Warnings (${summary.errors.length}): ${summary.errors.slice(0, 5).join(' | ')}`);
      }
    })
    .catch((err) => {
      console.error('[JobSearchOS] Discovery failed:', err);
      process.exit(1);
    });
}
