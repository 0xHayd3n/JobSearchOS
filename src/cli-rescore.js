import { rescoreAllJobs } from './discover.js';

const res = rescoreAllJobs();
console.log(`[JobSearchOS] Re-scored ${res.rescored} jobs against profile/master-profile.json.`);
