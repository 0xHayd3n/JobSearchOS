import { readJobs, saveJobs, readProfile } from './store.js';
import { generateApplicationKit } from './generator.js';

const jobId = process.argv[2];
const jobs = readJobs();

if (!jobId) {
  console.log('Usage: npm run kit -- <jobId>');
  console.log('\nTop 5 jobs currently in your database:');
  for (const j of jobs.slice(0, 5)) {
    console.log(`  ${j.id}  [${j.fitScore}]  ${j.company} — ${j.title} (${j.locationLabel})`);
  }
  process.exit(0);
}

const job = jobs.find((j) => j.id === jobId || j.id.startsWith(jobId));
if (!job) {
  console.error(`Job not found for id: ${jobId}`);
  process.exit(1);
}

const profile = readProfile();
const kit = generateApplicationKit(job, profile);
job.kitDir = kit.folderName;
if (job.status === 'discovered' || job.status === 'shortlisted') {
  job.status = 'tailored';
}
saveJobs(jobs);

console.log(`Generated application kit in: ${kit.kitDir}`);
console.log(`  - ${kit.files.resumeHtml}`);
console.log(`  - ${kit.files.coverNote}`);
console.log(`  - ${kit.files.outreach}`);
console.log(`  - ${kit.files.brief}`);
