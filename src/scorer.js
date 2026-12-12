// Explainable international, SEA-focused, AI-friendly & business+full-stack hybrid fit scorer

const SEA_KEYWORDS = [
  'thailand', 'bangkok', 'chiang mai', 'phuket',
  'vietnam', 'ho chi minh', 'hcmc', 'hanoi', 'da nang',
  'indonesia', 'jakarta', 'bali', 'canggu', 'ubud',
  'singapore', 'malaysia', 'kuala lumpur', 'penang',
  'philippines', 'manila', 'southeast asia', 'south east asia',
  'asean', 'sea region',
];

const GLOBAL_REMOTE_KEYWORDS = [
  'worldwide', 'anywhere', 'global remote', 'remote - global',
  'remote (global)', 'work from anywhere', 'fully remote', 'remote anywhere',
  'location independent', 'international remote', 'distributed globally',
  'async remote', 'remote - worldwide', 'remote (worldwide)',
];

const APAC_REMOTE_KEYWORDS = [
  'apac', 'asia pacific', 'asia-pacific', 'asia', 'utc+7', 'utc+8', 'utc+9',
  'gmt+7', 'gmt+8', 'sgt', 'ict', 'aest', 'east asia',
];

const AI_HUB_KEYWORDS = [
  'san francisco', 'new york', 'seattle', 'austin', 'boston', 'california',
  'united states', 'usa', 'london', 'united kingdom', 'uk',
  'tokyo', 'japan', 'dubai', 'uae', 'amsterdam', 'berlin', 'zurich',
  'paris', 'europe', 'toronto', 'vancouver', 'canada', 'seoul', 'korea',
  'relocation', 'visa sponsorship',
];

const HARD_RESTRICTIONS = [
  { pattern: /\b(us[\s-]*only|usa[\s-]*only|u\.s\.[\s-]*only|united states only|must reside in the (us|united states)|authorized to work in the (us|united states) without sponsorship|no visa sponsorship|unable to sponsor)\b/i, label: 'US-only / No sponsorship' },
  { pattern: /\b(security clearance|ts\/sci|top secret|dod clearance|itar|us citizen(ship)? required)\b/i, label: 'US Clearance / Citizenship required' },
  { pattern: /\b(eu[\s-]*only|uk[\s-]*only|europe[\s-]*only|canada[\s-]*only|must be (based|located) in (the )?(uk|eu|europe|canada|germany|france))\b/i, label: 'Region-locked outside SEA' },
  { pattern: /\b(latam[\s-]*only|americas[\s-]*only|north america only|emea[\s-]*only)\b/i, label: 'Timezone/Region-locked (non-APAC)' },
];

const AUSTRALIA_ONLY_PATTERN = /\b(australia|sydney|melbourne|brisbane|perth|adelaide|canberra|anz)\b/i;

const TRACK_PATTERNS = {
  solutions_fde: {
    label: 'Solutions / Forward-Deployed',
    titleWeight: 28,
    patterns: [
      /\bsolutions?\s*(engineer|architect|consultant|specialist)\b/i,
      /\bforward[\s-]*deployed\b/i,
      /\b(ai|technical)\s*(implementation|deployment|integration|customer)\s*(engineer|specialist|manager)\b/i,
      /\bsales\s*engineer\b/i,
      /\bpre[\s-]*sales\s*(engineer|architect)\b/i,
      /\btechnical\s*account\s*manager\b/i,
      /\bcustomer\s*(engineer|solutions)\b/i,
      /\bapplied\s*ai\s*(engineer|specialist)\b/i,
    ],
  },
  product_tpm: {
    label: 'Product / Technical PM',
    titleWeight: 26,
    patterns: [
      /\b(associate|junior|technical|ai)?\s*product\s*manager\b/i,
      /\bproduct\s*(engineer|builder|specialist|owner|operations)\b/i,
      /\btechnical\s*program\s*manager\b/i,
      /\b(ai|developer)\s*product\b/i,
      /\bgrowth\s*(engineer|product)\b/i,
    ],
  },
  ai_fullstack_eng: {
    label: 'AI / Full-Stack Engineering',
    titleWeight: 24,
    patterns: [
      /\bfull[\s-]*stack\b/i,
      /\b(ai|llm|agent|ml|applied ai)\s*(engineer|developer|builder)\b/i,
      /\bfounding\s*engineer\b/i,
      /\b(junior|associate|early career|entry[\s-]*level)?\s*(software|web|frontend|backend|application)\s*(engineer|developer)\b/i,
      /\bdeveloper\s*(tools|experience|platform)\s*(engineer|developer)\b/i,
      /\bautomation\s*engineer\b/i,
      /\bprototype\s*engineer\b/i,
    ],
  },
  devrel_growth: {
    label: 'DevRel / Developer Advocate',
    titleWeight: 23,
    patterns: [
      /\bdeveloper\s*(advocate|relations|evangelist|educator|success)\b/i,
      /\bdevrel\b/i,
      /\btechnical\s*(evangelist|writer|marketer|community)\b/i,
    ],
  },
};

const AI_SIGNAL_KEYWORDS = [
  'ai', 'artificial intelligence', 'llm', 'large language model', 'agent', 'agentic',
  'openai', 'anthropic', 'claude', 'cursor', 'copilot', 'mcp', 'rag', 'vector',
  'prompt', 'generative ai', 'genai', 'machine learning', 'developer tools',
  'devtools', 'sdk', 'api', 'automation', 'workflow', 'saas', 'startup',
];

function includesAny(haystack, list) {
  return list.filter((kw) => {
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i').test(haystack);
  });
}

export function classifyLocation(job) {
  const loc = String(job.location || '').trim();
  const text = `${loc}\n${job.title || ''}\n${(job.description || '').slice(0, 3500)}`;
  const locLower = loc.toLowerCase();
  const tags = (job.companyTags || []).map((t) => t.toLowerCase());

  const seaInLoc = includesAny(locLower, SEA_KEYWORDS);
  const seaInText = includesAny(text, SEA_KEYWORDS);
  const globalInLoc = includesAny(locLower, GLOBAL_REMOTE_KEYWORDS);
  const globalInText = includesAny(text, GLOBAL_REMOTE_KEYWORDS);
  const apacInLoc = includesAny(locLower, APAC_REMOTE_KEYWORDS);
  const aiHubInLoc = includesAny(locLower, AI_HUB_KEYWORDS);

  const restrictions = HARD_RESTRICTIONS.filter((r) => r.pattern.test(text)).map((r) => r.label);
  const mentionsAustraliaInLoc = AUSTRALIA_ONLY_PATTERN.test(locLower);
  const isExplicitlyHybridOrOnsite = /\b(hybrid|on[\s-]*site|in[\s-]*office)\b/i.test(locLower) && !/\bremote\b/i.test(locLower);
  const isRemote =
    !isExplicitlyHybridOrOnsite &&
    (Boolean(job.remote) ||
      /\bremote\b/i.test(loc) ||
      /\bremote\b/i.test(job.title || '') ||
      globalInLoc.length > 0);
  const hasSpecificNonSeaCountryInLoc =
    aiHubInLoc.length > 0 ||
    /\b(canada|germany|france|spain|poland|ireland|dublin|croatia|hungary|switzerland|czechia|brazil|mexico|india|israel|netherlands|sweden|italy|portugal|argentina|colombia|latin america|latam|south america|north america|americas|emea|europe)\b/i.test(locLower);

  // Check if Australia-only (user wants outside Australia)
  const isAustraliaOnly =
    mentionsAustraliaInLoc &&
    seaInLoc.length === 0 &&
    globalInLoc.length === 0 &&
    aiHubInLoc.length === 0 &&
    !apacInLoc.some((k) => k === 'apac' || k === 'asia' || k === 'asia pacific');

  // Check US-only short location string like "Remote - US", "United States (Remote)", "US Remote"
  const isLocUsOnly =
    /\b(us|usa|united states)\b/i.test(locLower) &&
    !/\b(global|worldwide|anywhere|apac|asia|singapore|thailand|vietnam|indonesia|international|relocation|visa)\b/i.test(locLower) &&
    isRemote &&
    !tags.includes('global-remote');

  if (isLocUsOnly && !restrictions.includes('US-only remote')) {
    restrictions.push('US-only remote (verify E-3/relocation)');
  }

  // Determine bucket + score + visa note
  if (isAustraliaOnly) {
    return {
      bucket: 'australia_only',
      label: 'Australia Only',
      score: -25,
      seaFriendly: false,
      outsideAustralia: false,
      restrictions: [...restrictions, 'Inside Australia'],
      visaHint: 'Located in Australia — deprioritized since you are targeting roles outside Australia.',
      matchedRegions: ['Australia'],
    };
  }

  if (seaInLoc.length > 0) {
    const matched = seaInLoc.slice(0, 3);
    const hasThai = matched.some((m) => ['thailand', 'bangkok', 'chiang mai', 'phuket'].includes(m));
    const hasSg = matched.some((m) => m === 'singapore');
    const hasVn = matched.some((m) => ['vietnam', 'ho chi minh', 'hcmc', 'hanoi', 'da nang'].includes(m));
    const hasId = matched.some((m) => ['indonesia', 'jakarta', 'bali'].includes(m));
    let visaHint = 'Southeast Asia target region — check local work permit / BOI or EP sponsorship.';
    if (hasThai) visaHint = 'Thailand target! Check BOI-promoted tech visa sponsorship (Agoda/Bangkok tech hubs) or remote DTV.';
    else if (hasSg) visaHint = 'Singapore SEA hub — Employment Pass (EP / COMPASS) sponsorship is standard for tech & AI roles.';
    else if (hasVn) visaHint = 'Vietnam target — degree + tech/business background supports local work permit or remote setup.';
    else if (hasId) visaHint = 'Indonesia target — check local KITAS sponsorship or E33G Remote Worker visa if foreign entity.';

    return {
      bucket: 'sea_direct',
      label: `SEA Direct (${matched[0]})`,
      score: 30,
      seaFriendly: true,
      outsideAustralia: true,
      restrictions,
      visaHint,
      matchedRegions: matched,
    };
  }

  if (
    (globalInLoc.length > 0 ||
      (isRemote &&
        !hasSpecificNonSeaCountryInLoc &&
        (locLower === 'remote' || locLower === '' || locLower === 'remote, global' || locLower === 'global' || tags.includes('global-remote')))) &&
    restrictions.length === 0
  ) {
    return {
      bucket: 'global_remote',
      label: 'Global Remote (SEA-Compatible)',
      score: 29,
      seaFriendly: true,
      outsideAustralia: true,
      restrictions,
      visaHint: 'Global Remote! Ideal for living in Thailand (5-yr DTV visa), Bali (E33G), or Vietnam while earning USD/global pay.',
      matchedRegions: globalInLoc.length ? globalInLoc.slice(0, 2) : ['Global Remote'],
    };
  }

  if (apacInLoc.length > 0 && restrictions.length === 0) {
    return {
      bucket: 'apac_remote',
      label: 'APAC / SEA Timezone',
      score: 26,
      seaFriendly: true,
      outsideAustralia: true,
      restrictions,
      visaHint: 'APAC timezone friendly — works smoothly from Thailand/Vietnam/Indonesia (UTC+7/+8). Confirm contractor/EOR eligibility.',
      matchedRegions: apacInLoc.slice(0, 3),
    };
  }

  if (restrictions.length > 0) {
    // Still check if it's an on-site US AI hub role where E-3 visa could apply
    const isUsRelocationCandidate =
      !isRemote &&
      /\b(san francisco|new york|seattle|austin|boston|usa|united states)\b/i.test(locLower) &&
      !restrictions.some((r) => r.includes('Clearance'));
    if (isUsRelocationCandidate) {
      return {
        bucket: 'ai_hub_relocation',
        label: `AI Hub Relocation (${loc.slice(0, 28)})`,
        score: 16,
        seaFriendly: false,
        outsideAustralia: true,
        restrictions,
        visaHint: 'US AI hub — as an Australian citizen with a Bachelor degree, ask about the fast-track E-3 visa (much easier than H-1B).',
        matchedRegions: aiHubInLoc.slice(0, 2),
      };
    }

    return {
      bucket: 'restricted',
      label: `Restricted (${restrictions[0]})`,
      score: -18,
      seaFriendly: false,
      outsideAustralia: true,
      restrictions,
      visaHint: `Restriction detected: ${restrictions.join('; ')}. Verify if they hire via EOR (Deel/Remote) or sponsor E-3/relocation before spending time.`,
      matchedRegions: aiHubInLoc.slice(0, 2),
    };
  }

  if (aiHubInLoc.length > 0 || seaInText.length > 0 || globalInText.length > 0) {
    const isUs = /\b(united states|usa|san francisco|new york|seattle|austin|california)\b/i.test(locLower);
    const isUk = /\b(london|united kingdom|uk)\b/i.test(locLower);
    let visaHint = 'International hub — verify relocation package or global remote flexibility.';
    if (isUs) visaHint = 'US AI hub — Australian citizens with a Bachelor degree qualify for the fast-track E-3 specialty visa.';
    else if (isUk) visaHint = 'UK hub — Australians under 35 can use the Youth Mobility Scheme (2–3 yrs unrestricted work rights, no sponsorship needed!).';

    return {
      bucket: 'ai_hub_relocation',
      label: isRemote ? `International Remote (${loc.slice(0, 24) || 'Flexible'})` : `AI Hub (${loc.slice(0, 28)})`,
      score: seaInText.length > 0 ? 24 : 20,
      seaFriendly: seaInText.length > 0 || globalInText.length > 0,
      outsideAustralia: true,
      restrictions,
      visaHint,
      matchedRegions: [...new Set([...seaInText, ...aiHubInLoc])].slice(0, 3),
    };
  }

  return {
    bucket: isRemote ? 'remote_unspecified' : 'international_other',
    label: loc ? loc.slice(0, 32) : 'Unspecified Location',
    score: isRemote ? 18 : 10,
    seaFriendly: isRemote,
    outsideAustralia: true,
    restrictions,
    visaHint: isRemote
      ? 'Remote role with unspecified geo — confirm global/SEA contractor or EOR support.'
      : 'Confirm location & visa/relocation support directly with the hiring team.',
    matchedRegions: [],
  };
}

export function classifyRoleTrack(job) {
  const title = String(job.title || '');
  const desc = String(job.description || '').slice(0, 2500);

  let bestTrack = { key: 'other', label: 'General Tech / Business', score: 6 };

  for (const [key, cfg] of Object.entries(TRACK_PATTERNS)) {
    const titleMatch = cfg.patterns.some((p) => p.test(title));
    if (titleMatch && cfg.titleWeight > bestTrack.score) {
      bestTrack = { key, label: cfg.label, score: cfg.titleWeight };
    }
  }

  if (bestTrack.key === 'other') {
    for (const [key, cfg] of Object.entries(TRACK_PATTERNS)) {
      const descMatch = cfg.patterns.some((p) => p.test(desc));
      if (descMatch) {
        bestTrack = { key, label: cfg.label, score: Math.round(cfg.titleWeight * 0.65) };
        break;
      }
    }
  }

  // Extra business + technical hybrid bonus
  const hasBusinessSignal = /\b(business|commercial|customer|client|stakeholder|gtm|go-to-market|roi|enterprise|discovery|demo|consultative)\b/i.test(`${title} ${desc}`);
  const hasTechSignal = /\b(api|full[\s-]*stack|typescript|javascript|python|sql|react|node|sdk|integration|prototype|llm|ai)\b/i.test(`${title} ${desc}`);
  const hybridBonus = hasBusinessSignal && hasTechSignal ? 4 : 0;

  return {
    ...bestTrack,
    score: Math.min(30, bestTrack.score + hybridBonus),
    isHybridMatch: hasBusinessSignal && hasTechSignal,
  };
}

export function classifySeniority(job) {
  const title = String(job.title || '');
  const desc = String(job.description || '').slice(0, 3000);

  if (/\b(intern|internship|graduate|new grad|junior|entry[\s-]*level|associate|early career|level 1|l3|ic1|ic2)\b/i.test(title)) {
    return { level: 'junior_entry', label: 'Junior / Associate', delta: 8 };
  }
  if (/\b(vp|vice president|chief|cto|ceo|cpo|head of|director|principal|distinguished|fellow|staff)\b/i.test(title)) {
    return { level: 'executive_staff', label: 'Staff / Director+', delta: -22 };
  }
  if (/\b(senior|sr\.?|lead|manager|architect)\b/i.test(title)) {
    // Solutions/Account/Product Manager titles often have "Manager" without meaning 10 yrs exec
    if (/\b(product manager|technical account manager|customer success manager|program manager)\b/i.test(title) && !/\b(senior|sr\.?|lead|group|director|head)\b/i.test(title)) {
      return { level: 'mid_open', label: 'Mid / Open Level', delta: 4 };
    }
    return { level: 'senior', label: 'Senior / Lead', delta: -10 };
  }

  // Check years of experience required in JD
  const yrsMatches = [...desc.matchAll(/(\d+)\s*\+?\s*(?:to\s*\d+\s*)?years?\s+(?:of\s+)?(?:relevant\s+|professional\s+|industry\s+)?experience/gi)];
  const maxRequiredYears = yrsMatches.reduce((acc, m) => {
    const n = parseInt(m[1], 10);
    return Number.isFinite(n) && n < 25 ? Math.max(acc, n) : acc;
  }, 0);

  if (maxRequiredYears >= 7) {
    return { level: 'senior', label: `${maxRequiredYears}+ yrs required`, delta: -14 };
  }
  if (maxRequiredYears >= 5) {
    return { level: 'mid_senior', label: `${maxRequiredYears}+ yrs`, delta: -5 };
  }
  if (maxRequiredYears > 0 && maxRequiredYears <= 3) {
    return { level: 'junior_entry', label: `1–${maxRequiredYears} yrs (Great fit)`, delta: 6 };
  }

  return { level: 'mid_open', label: 'Open / Startup Level', delta: 4 };
}

export function scoreJob(job, profile) {
  const title = String(job.title || '');
  const desc = String(job.description || '');
  const fullText = `${title}\n${job.company || ''}\n${job.location || ''}\n${(job.tags || []).join(' ')}\n${(job.companyTags || []).join(' ')}\n${desc}`;

  // 1. Location & International / SEA Fit (up to 30 pts, can go negative for AU-only or hard-restricted)
  const locationInfo = classifyLocation(job);

  // 2. Role Archetype Fit (up to 30 pts)
  const trackInfo = classifyRoleTrack(job);

  // 3. Seniority calibration (-22 to +8 pts)
  const seniorityInfo = classifySeniority(job);

  // 4. AI-Friendliness & Profile Skill Match (up to 25 pts)
  const profileSkills = [
    ...(profile?.skills?.core || []),
    ...(profile?.skills?.secondary || []),
  ].filter(Boolean);

  const matchedSkills = includesAny(fullText, profileSkills);
  const matchedAiSignals = includesAny(fullText, AI_SIGNAL_KEYWORDS);
  const companyAiTag = (job.companyTags || []).some((t) => ['ai-native', 'ai-friendly', 'devtools'].includes(t.toLowerCase()));

  const skillPoints = Math.min(13, matchedSkills.length * 2.5);
  const aiPoints = Math.min(12, (companyAiTag ? 6 : 0) + matchedAiSignals.length * 1.5);
  const stackAiScore = Math.round(skillPoints + aiPoints);

  // 5. Freshness & Direct Access (up to 12 pts)
  let freshnessScore = 4;
  let ageDays = null;
  if (job.postedAt) {
    const ms = Date.now() - new Date(job.postedAt).getTime();
    if (Number.isFinite(ms) && ms >= 0) {
      ageDays = Math.floor(ms / (1000 * 60 * 60 * 24));
      if (ageDays <= 3) freshnessScore = 10;
      else if (ageDays <= 7) freshnessScore = 8;
      else if (ageDays <= 14) freshnessScore = 6;
      else if (ageDays <= 30) freshnessScore = 3;
      else freshnessScore = 1;
    }
  }
  const directBonus = ['greenhouse', 'ashby', 'lever', 'hn-who-is-hiring', 'manual'].includes(job.source) ? 2 : 0;

  const rawTotal =
    locationInfo.score +
    trackInfo.score +
    seniorityInfo.delta +
    stackAiScore +
    freshnessScore +
    directBonus;

  const fitScore = Math.max(0, Math.min(100, Math.round(rawTotal)));

  const reasons = [];
  reasons.push({ label: locationInfo.label, points: locationInfo.score });
  reasons.push({ label: trackInfo.label + (trackInfo.isHybridMatch ? ' + Business/Tech Hybrid' : ''), points: trackInfo.score });
  reasons.push({ label: seniorityInfo.label, points: seniorityInfo.delta });
  reasons.push({ label: `AI & Stack (${matchedSkills.length} skills, ${matchedAiSignals.length} AI cues)`, points: stackAiScore });
  reasons.push({ label: ageDays !== null ? `Posted ${ageDays}d ago` : 'Active listing', points: freshnessScore + directBonus });

  return {
    fitScore,
    track: trackInfo.key,
    trackLabel: trackInfo.label,
    isHybridMatch: trackInfo.isHybridMatch,
    seniority: seniorityInfo.level,
    seniorityLabel: seniorityInfo.label,
    locationBucket: locationInfo.bucket,
    locationLabel: locationInfo.label,
    seaFriendly: locationInfo.seaFriendly,
    outsideAustralia: locationInfo.outsideAustralia,
    restrictions: locationInfo.restrictions,
    visaHint: locationInfo.visaHint,
    matchedRegions: locationInfo.matchedRegions,
    matchedSkills: matchedSkills.slice(0, 10),
    aiFriendly: companyAiTag || matchedAiSignals.length >= 2,
    matchedAiSignals: matchedAiSignals.slice(0, 8),
    ageDays,
    scoreBreakdown: reasons,
  };
}
