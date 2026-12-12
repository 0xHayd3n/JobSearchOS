const state = {
  jobs: [],
  profile: null,
  rawResume: '',
  outreach: [],
  runs: [],
  watchlist: null,
  selectedJobId: null,
  activeTab: 'overview',
  currentKit: null,
  activeKitTab: 'cover',
};

const PIPELINE_STAGES = [
  { key: 'shortlisted', label: 'Shortlisted' },
  { key: 'tailored', label: 'Kit Ready' },
  { key: 'applied', label: 'Applied' },
  { key: 'outreach_sent', label: 'Outreach Sent' },
  { key: 'interview', label: 'Interview' },
  { key: 'offer', label: 'Offer' },
];

const TAB_META = {
  overview: ['Command Center', 'Targeting Southeast Asia, Global Remote & AI-Friendly Teams (Outside Australia)'],
  discover: ['Discover & Score', 'Multi-source live job feed scored for SEA, Global Remote, AI & Business+Full-Stack fit'],
  pipeline: ['Application Pipeline', 'Track shortlisted opportunities from tailored kit to signed offer'],
  outreach: ['Outreach CRM', 'Direct founder, hiring manager & referral follow-ups'],
  profile: ['Profile & Resume', 'Manage your master evidence bank, raw resume import, and company ATS watchlist'],
  strategy: ['SEA & Visa Playbook', 'Relocation, digital nomad visa & positioning strategy for leaving Australia'],
};

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function toast(msg) {
  const wrap = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  wrap.appendChild(el);
  setTimeout(() => el.remove(), 3800);
}

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

function scoreClass(score) {
  if (score >= 70) return 'score-high';
  if (score >= 50) return 'score-mid';
  return 'score-low';
}

function switchTab(tab) {
  state.activeTab = tab;
  document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.tab-view').forEach((v) => v.classList.toggle('active', v.id === `tab-${tab}`));
  const [title, sub] = TAB_META[tab] || ['JobSearchOS', ''];
  document.getElementById('page-title').textContent = title;
  document.getElementById('page-subtitle').textContent = sub;
  renderAll();
}

function getFilteredJobs() {
  const q = document.getElementById('filter-search').value.trim().toLowerCase();
  const track = document.getElementById('filter-track').value;
  const source = document.getElementById('filter-source').value;
  const minScore = Number(document.getElementById('filter-min-score').value || 0);
  const outsideAu = document.getElementById('toggle-outside-au').checked;
  const seaRemote = document.getElementById('toggle-sea-remote').checked;
  const aiOnly = document.getElementById('toggle-ai-only').checked;
  const hideExec = document.getElementById('toggle-junior-friendly').checked;

  return state.jobs.filter((j) => {
    if (j.status === 'archived') return false;
    if (outsideAu && !j.outsideAustralia) return false;
    if (seaRemote && !j.seaFriendly) return false;
    if (aiOnly && !j.aiFriendly) return false;
    if (hideExec && j.seniority === 'executive_staff') return false;
    if (track !== 'all' && j.track !== track) return false;
    if (source !== 'all' && j.source !== source) return false;
    if ((j.fitScore || 0) < minScore) return false;
    if (q) {
      const blob = `${j.title} ${j.company} ${j.location} ${(j.tags || []).join(' ')} ${(j.matchedSkills || []).join(' ')} ${j.locationLabel}`.toLowerCase();
      if (!blob.includes(q)) return false;
    }
    return true;
  });
}

function renderOverview() {
  const active = state.jobs.filter((j) => j.status !== 'archived' && j.outsideAustralia);
  const highFit = active.filter((j) => j.fitScore >= 70);
  const seaFriendly = active.filter((j) => j.seaFriendly);
  const shortlisted = state.jobs.filter((j) => ['shortlisted', 'tailored'].includes(j.status));
  const applied = state.jobs.filter((j) => ['applied', 'outreach_sent', 'interview', 'offer'].includes(j.status));
  const interviews = state.jobs.filter((j) => ['interview', 'offer'].includes(j.status));

  const kpis = [
    { label: 'Outside-AU Jobs', value: active.length, sub: `${state.jobs.length} total tracked` },
    { label: 'High-Fit (70+)', value: highFit.length, sub: 'Prime targets for kits' },
    { label: 'SEA & Global Remote', value: seaFriendly.length, sub: 'Thailand/VN/ID compatible' },
    { label: 'Shortlisted / Ready', value: shortlisted.length, sub: 'Queued to apply' },
    { label: 'Applied / Outreach', value: applied.length, sub: `${state.outreach.length} CRM contacts` },
    { label: 'Interviews / Offers', value: interviews.length, sub: 'Active conversations' },
  ];

  document.getElementById('kpi-grid').innerHTML = kpis.map((k) => `
    <div class="kpi-card">
      <div class="kpi-label">${esc(k.label)}</div>
      <div class="kpi-value">${k.value}</div>
      <div class="kpi-sub">${esc(k.sub)}</div>
    </div>
  `).join('');

  const top = active.slice(0, 8);
  const topWrap = document.getElementById('top-matches-list');
  if (!top.length) {
    topWrap.innerHTML = `<div class="empty-state">No jobs loaded yet. Click <strong>Scan Live Job Boards</strong> in the sidebar to pull real international, SEA, and AI jobs right now.</div>`;
  } else {
    topWrap.innerHTML = top.map((j) => `
      <div class="compact-item" data-open-job="${esc(j.id)}">
        <div>
          <div class="job-title">${esc(j.title)}</div>
          <div class="job-company">${esc(j.company)} · ${esc(j.locationLabel || j.location)} · ${esc(j.trackLabel || '')}</div>
        </div>
        <span class="score-badge ${scoreClass(j.fitScore)}">${j.fitScore}</span>
      </div>
    `).join('');
  }

  const funnelStages = [
    { label: 'Discovered', count: active.length },
    { label: 'High-Fit 70+', count: highFit.length },
    { label: 'Shortlisted', count: shortlisted.length + applied.length },
    { label: 'Applied', count: applied.length },
    { label: 'Outreach', count: state.outreach.length },
    { label: 'Interviews', count: interviews.length },
  ];
  const maxFunnel = Math.max(1, ...funnelStages.map((s) => s.count));
  document.getElementById('funnel-chart').innerHTML = funnelStages.map((s) => `
    <div class="funnel-row">
      <span>${esc(s.label)}</span>
      <div class="funnel-bar-bg"><div class="funnel-bar-fill" style="width:${Math.max(4, Math.round((s.count / maxFunnel) * 100))}%"></div></div>
      <strong>${s.count}</strong>
    </div>
  `).join('');

  const lastRun = state.runs[0];
  const healthEl = document.getElementById('source-health');
  if (!lastRun) {
    healthEl.innerHTML = '<span class="muted-note">Run your first live discovery scan to see source stats.</span>';
  } else {
    healthEl.innerHTML = Object.entries(lastRun.sourceStats || {}).map(([src, st]) => `
      <span class="tag">${esc(src)}: <strong>${st.fetched}</strong>${st.errors ? ` (${st.errors} warn)` : ''}</span>
    `).join('');
  }
}

function renderDiscover() {
  const filtered = getFilteredJobs();
  document.getElementById('discover-count').textContent = `${filtered.length} matching roles`;

  const listEl = document.getElementById('discover-list');
  if (!filtered.length) {
    listEl.innerHTML = `<div class="empty-state">No jobs match these filters. Try lowering the minimum score, clearing search, or clicking <strong>Scan Live Job Boards</strong>.</div>`;
  } else {
    listEl.innerHTML = filtered.slice(0, 150).map((j) => `
      <div class="job-card ${j.id === state.selectedJobId ? 'selected' : ''}" data-select-job="${esc(j.id)}">
        <div class="job-card-top">
          <div>
            <div class="job-title">${esc(j.title)}</div>
            <div class="job-company">${esc(j.company)} · ${esc(j.location || 'Remote')}</div>
          </div>
          <span class="score-badge ${scoreClass(j.fitScore)}">${j.fitScore}/100</span>
        </div>
        <div class="tags-row">
          ${j.seaFriendly ? `<span class="tag tag-sea">${esc(j.locationLabel)}</span>` : `<span class="tag">${esc(j.locationLabel)}</span>`}
          ${j.aiFriendly ? `<span class="tag tag-ai">AI-Friendly</span>` : ''}
          <span class="tag">${esc(j.trackLabel || 'General')}</span>
          <span class="tag">${esc(j.seniorityLabel || '')}</span>
          ${j.status !== 'discovered' ? `<span class="tag tag-stage">${esc(j.status)}</span>` : ''}
          ${(j.restrictions || []).length ? `<span class="tag tag-warn">Check Visa</span>` : ''}
        </div>
      </div>
    `).join('');
  }

  renderJobDetail();
}

function renderJobDetail() {
  const panel = document.getElementById('job-detail-panel');
  const job = state.jobs.find((j) => j.id === state.selectedJobId);
  if (!job) {
    panel.innerHTML = `<div class="empty-state">Select a job on the left to inspect its fit breakdown, visa/relocation notes, and generate a tailored Application Kit.</div>`;
    return;
  }

  const hasWarn = (job.restrictions || []).length > 0 || !job.outsideAustralia;
  panel.innerHTML = `
    <div class="detail-header">
      <div>
        <h2>${esc(job.title)}</h2>
        <div class="job-company"><strong>${esc(job.company)}</strong> · ${esc(job.location)} · via ${esc(job.sourceLabel || job.source)}${job.salary ? ` · ${esc(job.salary)}` : ''}</div>
      </div>
      <span class="score-badge ${scoreClass(job.fitScore)}">${job.fitScore}/100</span>
    </div>

    <div class="visa-box ${hasWarn ? 'warn' : ''}">
      <strong>International / Visa Strategy:</strong> ${esc(job.visaHint || 'Verify remote/relocation eligibility.')}
    </div>

    <div class="breakdown-list">
      ${(job.scoreBreakdown || []).map((b) => `
        <div class="breakdown-item">
          <span>${esc(b.label)}</span>
          <span class="${b.points >= 0 ? 'pts-pos' : 'pts-neg'}">${b.points >= 0 ? '+' : ''}${b.points}</span>
        </div>
      `).join('')}
    </div>

    <div class="detail-actions">
      <button class="btn btn-primary btn-sm" id="btn-gen-kit">Generate Tailored Kit</button>
      ${job.kitDir ? `<button class="btn btn-success btn-sm" id="btn-view-kit">View Kit</button>` : ''}
      <a class="btn btn-secondary btn-sm" href="${esc(job.url)}" target="_blank" rel="noopener">Open Apply Page ↗</a>
      <button class="btn btn-secondary btn-sm" id="btn-log-job-outreach">+ Log Outreach</button>
      <select class="select" id="detail-stage-select" style="width:auto;">
        <option value="discovered" ${job.status === 'discovered' ? 'selected' : ''}>Discovered</option>
        ${PIPELINE_STAGES.map((s) => `<option value="${s.key}" ${job.status === s.key ? 'selected' : ''}>${s.label}</option>`).join('')}
        <option value="archived" ${job.status === 'archived' ? 'selected' : ''}>Archived</option>
      </select>
    </div>

    ${(job.matchedSkills || []).length ? `
      <div class="tags-row" style="margin-bottom:10px;">
        <span class="tag">Matched Skills:</span>
        ${job.matchedSkills.map((s) => `<span class="tag tag-sea">${esc(s)}</span>`).join('')}
      </div>` : ''}

    ${job.contactEmail ? `<div class="muted-note">Direct Email Spotted: <code>${esc(job.contactEmail)}</code></div>` : ''}

    <label class="field-block">Personal Notes
      <textarea id="detail-notes" class="textarea short" placeholder="Key takeaways, referral names, tailored hook...">${esc(job.notes || '')}</textarea>
    </label>
    <div class="row-actions" style="margin-bottom:12px;">
      <button class="btn btn-secondary btn-sm" id="btn-save-notes">Save Notes</button>
      ${job.hnUrl ? `<a class="btn btn-ghost btn-sm" href="${esc(job.hnUrl)}" target="_blank" rel="noopener">View Original HN Comment ↗</a>` : ''}
    </div>

    <h3 class="mini-heading">Job Description</h3>
    <div class="jd-box">${esc(job.description || 'No description text provided. Open the apply link above for full details.')}</div>
  `;

  document.getElementById('btn-gen-kit').onclick = () => handleGenerateKit(job.id);
  const viewBtn = document.getElementById('btn-view-kit');
  if (viewBtn) viewBtn.onclick = () => handleOpenExistingKit(job.id);
  document.getElementById('detail-stage-select').onchange = async (e) => {
    await updateJob(job.id, { status: e.target.value });
  };
  document.getElementById('btn-save-notes').onclick = async () => {
    await updateJob(job.id, { notes: document.getElementById('detail-notes').value });
    toast('Saved notes');
  };
  document.getElementById('btn-log-job-outreach').onclick = () => openOutreachModalForJob(job);
}

function renderPipeline() {
  const board = document.getElementById('kanban-board');
  board.innerHTML = PIPELINE_STAGES.map((stage) => {
    const cards = state.jobs.filter((j) => j.status === stage.key);
    return `
      <div class="kanban-col">
        <div class="kanban-col-head">
          <span>${esc(stage.label)}</span>
          <span class="nav-badge">${cards.length}</span>
        </div>
        ${cards.length ? cards.map((j) => `
          <div class="kanban-card">
            <div class="job-card-top">
              <div>
                <div class="job-title" style="font-size:13px;">${esc(j.title)}</div>
                <div class="job-company">${esc(j.company)}</div>
              </div>
              <span class="score-badge ${scoreClass(j.fitScore)}">${j.fitScore}</span>
            </div>
            <div class="tags-row">
              <span class="tag">${esc(j.locationLabel || j.location)}</span>
              ${j.followUpAt ? `<span class="tag tag-stage">Follow up ${esc(j.followUpAt)}</span>` : ''}
            </div>
            <div class="kanban-card-actions">
              <button class="btn btn-secondary btn-sm" data-open-job="${esc(j.id)}">Inspect</button>
              <button class="btn btn-primary btn-sm" data-kit-job="${esc(j.id)}">${j.kitDir ? 'Kit' : 'Make Kit'}</button>
              <select class="select" style="width:auto;padding:3px 6px;font-size:11.5px;" data-move-job="${esc(j.id)}">
                ${PIPELINE_STAGES.map((s) => `<option value="${s.key}" ${s.key === j.status ? 'selected' : ''}>${s.label}</option>`).join('')}
                <option value="archived">Archive</option>
              </select>
            </div>
          </div>
        `).join('') : '<div class="empty-state" style="padding:18px 8px;">Empty</div>'}
      </div>
    `;
  }).join('');
}

function renderOutreach() {
  const wrap = document.getElementById('outreach-table-wrap');
  if (!state.outreach.length) {
    wrap.innerHTML = '<div class="empty-state">No outreach logged yet. Open any top match and click <strong>+ Log Outreach</strong> to start building direct founder/hiring-manager momentum.</div>';
    return;
  }
  wrap.innerHTML = `
    <table class="data-table">
      <thead>
        <tr>
          <th>Contact</th>
          <th>Company / Role</th>
          <th>Channel</th>
          <th>Status</th>
          <th>Follow-Up</th>
          <th>Notes</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        ${state.outreach.map((o) => `
          <tr>
            <td><strong>${esc(o.contactName)}</strong><div class="job-company">${esc(o.contactRole || '')}</div></td>
            <td><strong>${esc(o.company)}</strong><div class="job-company">${esc(o.roleTitle || '')}</div></td>
            <td>${esc(o.channel)}<div class="job-company">${esc(o.contactHandle || '')}</div></td>
            <td>
              <select class="select" style="width:auto;" data-outreach-status="${esc(o.id)}">
                ${['to_contact', 'sent', 'followed_up', 'replied', 'call_booked', 'closed'].map((st) => `
                  <option value="${st}" ${o.status === st ? 'selected' : ''}>${st.replace(/_/g, ' ')}</option>
                `).join('')}
              </select>
            </td>
            <td>${esc(o.followUpDate || '—')}</td>
            <td>${esc(o.notes || '')}</td>
            <td><button class="btn btn-danger btn-sm" data-del-outreach="${esc(o.id)}">✕</button></td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

function renderProfile() {
  const p = state.profile;
  if (!p) return;
  document.getElementById('raw-resume-input').value = state.rawResume || '';
  document.getElementById('prof-name').value = p.candidate?.fullName || '';
  document.getElementById('prof-email').value = p.candidate?.email || '';
  document.getElementById('prof-github').value = p.candidate?.links?.github || '';
  document.getElementById('prof-linkedin').value = p.candidate?.links?.linkedin || '';
  document.getElementById('prof-portfolio').value = p.candidate?.links?.portfolio || '';
  document.getElementById('prof-headline').value = p.candidate?.headline || '';
  document.getElementById('prof-skills-core').value = (p.skills?.core || []).join(', ');
  document.getElementById('prof-skills-secondary').value = (p.skills?.secondary || []).join(', ');
  document.getElementById('prof-json-editor').value = JSON.stringify(
    {
      experience: p.experience || [],
      projects: p.projects || [],
      education: p.education || [],
    },
    null,
    2
  );

  const wl = state.watchlist?.atsBoards || {};
  const chips = [];
  for (const [provider, boards] of Object.entries(wl)) {
    for (const b of boards || []) {
      chips.push(`<span class="chip"><strong>${esc(b.company)}</strong> <span class="job-company">${esc(provider)}/${esc(b.token)}</span></span>`);
    }
  }
  document.getElementById('watchlist-chips').innerHTML = chips.join('');
}

function renderChrome() {
  const activeOutside = state.jobs.filter((j) => j.status !== 'archived' && j.outsideAustralia).length;
  const inPipe = state.jobs.filter((j) => PIPELINE_STAGES.some((s) => s.key === j.status)).length;
  document.getElementById('badge-discover').textContent = activeOutside;
  document.getElementById('badge-pipeline').textContent = inPipe;
  document.getElementById('badge-outreach').textContent = state.outreach.length;

  const pill = document.getElementById('profile-status-pill');
  const banner = document.getElementById('onboarding-banner');
  if (state.profile?.profileComplete) {
    pill.textContent = `Profile Ready · ${state.profile.candidate?.fullName || ''}`;
    pill.classList.add('ready');
    banner.classList.add('hidden');
  } else {
    pill.textContent = 'Profile: Import Resume';
    pill.classList.remove('ready');
    banner.classList.remove('hidden');
  }

  const lastRun = state.runs[0];
  document.getElementById('last-run-meta').textContent = lastRun
    ? `Last scan: ${new Date(lastRun.finishedAt).toLocaleString()} (${lastRun.totalTracked} tracked)`
    : 'No scans yet';
}

function renderAll() {
  renderChrome();
  if (state.activeTab === 'overview') renderOverview();
  if (state.activeTab === 'discover') renderDiscover();
  if (state.activeTab === 'pipeline') renderPipeline();
  if (state.activeTab === 'outreach') renderOutreach();
  if (state.activeTab === 'profile') renderProfile();
}

async function loadState() {
  const data = await api('/api/state');
  state.jobs = data.jobs || [];
  state.profile = data.profile;
  state.rawResume = data.rawResume || '';
  state.outreach = data.outreach || [];
  state.runs = data.runs || [];
  state.watchlist = data.watchlist;
  if (!state.selectedJobId && state.jobs.length) {
    state.selectedJobId = state.jobs[0].id;
  }
  renderAll();
}

async function updateJob(id, patch) {
  const data = await api(`/api/jobs/${encodeURIComponent(id)}`, { method: 'PATCH', body: patch });
  const idx = state.jobs.findIndex((j) => j.id === id);
  if (idx >= 0) state.jobs[idx] = data.job;
  renderAll();
}

async function handleGenerateKit(jobId) {
  try {
    toast('Generating tailored Application Kit...');
    const data = await api(`/api/jobs/${encodeURIComponent(jobId)}/kit`, { method: 'POST' });
    const idx = state.jobs.findIndex((j) => j.id === jobId);
    if (idx >= 0) state.jobs[idx] = data.job;
    openKitModal(data.job, data.kit);
    renderAll();
    toast('Tailored Resume, Cover Note & Outreach Kit ready!');
  } catch (err) {
    toast(`Kit error: ${err.message}`);
  }
}

async function handleOpenExistingKit(jobId) {
  const job = state.jobs.find((j) => j.id === jobId);
  const data = await api(`/api/jobs/${encodeURIComponent(jobId)}/kit`);
  if (data.kit) openKitModal(job, data.kit);
  else handleGenerateKit(jobId);
}

function openKitModal(job, kit) {
  state.currentKit = kit;
  state.activeKitTab = 'cover';
  document.getElementById('kit-modal-title').textContent = `Application Kit — ${job.company} (${job.title})`;
  document.getElementById('kit-modal-path').textContent = `Saved to: ${kit.kitDir || kit.folderName}`;
  document.getElementById('kit-resume-open').href = kit.resumeUrl;
  document.getElementById('kit-resume-frame').src = kit.resumeUrl;
  renderKitTab('cover');
  document.getElementById('modal-kit').classList.remove('hidden');
}

function renderKitTab(tab) {
  state.activeKitTab = tab;
  document.querySelectorAll('.kit-tab').forEach((b) => b.classList.toggle('active', b.dataset.kitTab === tab));
  const textPane = document.getElementById('kit-pane-text');
  const frame = document.getElementById('kit-resume-frame');
  const pre = document.getElementById('kit-content-pre');
  const contents = state.currentKit?.contents || {};

  if (tab === 'resume') {
    textPane.classList.add('hidden');
    frame.classList.remove('hidden');
  } else {
    frame.classList.add('hidden');
    textPane.classList.remove('hidden');
    if (tab === 'cover') pre.textContent = contents.coverNoteMd || '';
    if (tab === 'outreach') pre.textContent = contents.outreachMd || '';
    if (tab === 'brief') pre.textContent = contents.briefMd || '';
  }
}

function openOutreachModalForJob(job) {
  document.getElementById('out-job-id').value = job?.id || '';
  document.getElementById('out-company').value = job?.company || '';
  document.getElementById('out-role').value = job?.title || '';
  document.getElementById('out-name').value = '';
  document.getElementById('out-title').value = 'Hiring Manager / Founder';
  document.getElementById('out-handle').value = job?.contactEmail || '';
  document.getElementById('out-followup').value = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
  document.getElementById('out-notes').value = '';
  document.getElementById('modal-add-outreach').classList.remove('hidden');
}

// Wire events
document.querySelectorAll('.nav-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

document.addEventListener('click', async (e) => {
  const gotoTab = e.target.closest('[data-goto-tab]');
  if (gotoTab) return switchTab(gotoTab.dataset.gotoTab);

  const closeModal = e.target.closest('[data-close-modal]');
  if (closeModal) {
    document.getElementById(closeModal.dataset.closeModal).classList.add('hidden');
    return;
  }

  const openJob = e.target.closest('[data-open-job]');
  if (openJob) {
    state.selectedJobId = openJob.dataset.openJob;
    switchTab('discover');
    return;
  }

  const selectJob = e.target.closest('[data-select-job]');
  if (selectJob) {
    state.selectedJobId = selectJob.dataset.selectJob;
    renderDiscover();
    return;
  }

  const kitJob = e.target.closest('[data-kit-job]');
  if (kitJob) {
    const j = state.jobs.find((x) => x.id === kitJob.dataset.kitJob);
    if (j?.kitDir) handleOpenExistingKit(j.id);
    else handleGenerateKit(kitJob.dataset.kitJob);
    return;
  }

  const kitTab = e.target.closest('[data-kit-tab]');
  if (kitTab) {
    renderKitTab(kitTab.dataset.kitTab);
    return;
  }

  const delOut = e.target.closest('[data-del-outreach]');
  if (delOut) {
    await api(`/api/outreach/${encodeURIComponent(delOut.dataset.delOutreach)}`, { method: 'DELETE' });
    state.outreach = state.outreach.filter((o) => o.id !== delOut.dataset.delOutreach);
    renderAll();
    toast('Removed contact');
  }
});

document.addEventListener('change', async (e) => {
  const moveJob = e.target.closest('[data-move-job]');
  if (moveJob) {
    await updateJob(moveJob.dataset.moveJob, { status: moveJob.value });
    toast(`Moved to ${moveJob.value}`);
    return;
  }
  const outStatus = e.target.closest('[data-outreach-status]');
  if (outStatus) {
    const id = outStatus.dataset.outreachStatus;
    const data = await api(`/api/outreach/${encodeURIComponent(id)}`, { method: 'PATCH', body: { status: outStatus.value } });
    const idx = state.outreach.findIndex((o) => o.id === id);
    if (idx >= 0) state.outreach[idx] = data.item;
    toast('Updated outreach status');
  }
});

['filter-search', 'filter-track', 'filter-source', 'filter-min-score', 'toggle-outside-au', 'toggle-sea-remote', 'toggle-ai-only', 'toggle-junior-friendly'].forEach((id) => {
  document.getElementById(id).addEventListener('input', renderDiscover);
  document.getElementById(id).addEventListener('change', renderDiscover);
});

document.getElementById('btn-run-discovery').onclick = async () => {
  const btn = document.getElementById('btn-run-discovery');
  btn.disabled = true;
  btn.textContent = 'Scanning Live Boards...';
  try {
    const data = await api('/api/discover', { method: 'POST', body: {} });
    state.jobs = data.jobs;
    state.runs = data.runs;
    toast(`Scan complete: ${data.summary.newCount} new roles (${data.summary.highFitCount} high-fit outside AU)`);
    renderAll();
  } catch (err) {
    toast(`Discovery failed: ${err.message}`);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Scan Live Job Boards';
  }
};

document.getElementById('btn-open-add-job').onclick = () => {
  document.getElementById('modal-add-job').classList.remove('hidden');
};

document.getElementById('btn-submit-add-job').onclick = async () => {
  try {
    const body = {
      company: document.getElementById('add-job-company').value,
      title: document.getElementById('add-job-title').value,
      location: document.getElementById('add-job-location').value || 'Remote',
      url: document.getElementById('add-job-url').value,
      salary: document.getElementById('add-job-salary').value,
      contactEmail: document.getElementById('add-job-email').value,
      description: document.getElementById('add-job-desc').value,
    };
    const data = await api('/api/jobs', { method: 'POST', body });
    state.jobs.unshift(data.job);
    state.selectedJobId = data.job.id;
    document.getElementById('modal-add-job').classList.add('hidden');
    toast(`Added ${data.job.company} — scored ${data.job.fitScore}/100`);
    switchTab('discover');
  } catch (err) {
    toast(err.message);
  }
};

document.getElementById('btn-add-outreach').onclick = () => openOutreachModalForJob(null);

document.getElementById('btn-submit-outreach').onclick = async () => {
  try {
    const data = await api('/api/outreach', {
      method: 'POST',
      body: {
        jobId: document.getElementById('out-job-id').value,
        company: document.getElementById('out-company').value,
        roleTitle: document.getElementById('out-role').value,
        contactName: document.getElementById('out-name').value,
        contactRole: document.getElementById('out-title').value,
        channel: document.getElementById('out-channel').value,
        contactHandle: document.getElementById('out-handle').value,
        status: document.getElementById('out-status').value,
        followUpDate: document.getElementById('out-followup').value,
        notes: document.getElementById('out-notes').value,
      },
    });
    state.outreach.unshift(data.item);
    document.getElementById('modal-add-outreach').classList.add('hidden');
    toast('Outreach contact saved');
    renderAll();
  } catch (err) {
    toast(err.message);
  }
};

document.getElementById('btn-import-resume').onclick = async () => {
  const rawResume = document.getElementById('raw-resume-input').value;
  try {
    const data = await api('/api/profile/import-resume', { method: 'POST', body: { rawResume } });
    state.profile = data.profile;
    state.rawResume = data.rawResume;
    state.jobs = data.jobs;
    toast(`Resume parsed! Re-scored ${data.rescored} jobs.`);
    renderAll();
  } catch (err) {
    toast(err.message);
  }
};

document.getElementById('btn-save-profile').onclick = async () => {
  try {
    const extra = JSON.parse(document.getElementById('prof-json-editor').value || '{}');
    const updated = {
      ...state.profile,
      profileComplete: true,
      candidate: {
        ...(state.profile.candidate || {}),
        fullName: document.getElementById('prof-name').value.trim(),
        email: document.getElementById('prof-email').value.trim(),
        headline: document.getElementById('prof-headline').value.trim(),
        links: {
          ...(state.profile.candidate?.links || {}),
          github: document.getElementById('prof-github').value.trim(),
          linkedin: document.getElementById('prof-linkedin').value.trim(),
          portfolio: document.getElementById('prof-portfolio').value.trim(),
        },
      },
      skills: {
        core: document.getElementById('prof-skills-core').value.split(',').map((s) => s.trim()).filter(Boolean),
        secondary: document.getElementById('prof-skills-secondary').value.split(',').map((s) => s.trim()).filter(Boolean),
      },
      experience: extra.experience || state.profile.experience || [],
      projects: extra.projects || state.profile.projects || [],
      education: extra.education || state.profile.education || [],
    };
    const data = await api('/api/profile', { method: 'PUT', body: { profile: updated } });
    state.profile = data.profile;
    state.jobs = data.jobs;
    toast(`Profile saved & re-scored ${data.rescored} jobs!`);
    renderAll();
  } catch (err) {
    toast(`Save error: ${err.message}`);
  }
};

document.getElementById('btn-copy-kit').onclick = async () => {
  const txt = document.getElementById('kit-content-pre').textContent;
  await navigator.clipboard.writeText(txt);
  toast('Copied to clipboard');
};

document.getElementById('btn-add-board').onclick = () => {
  document.getElementById('modal-add-board').classList.remove('hidden');
};

document.getElementById('btn-submit-board').onclick = async () => {
  const provider = document.getElementById('board-provider').value;
  const company = document.getElementById('board-company').value.trim();
  const token = document.getElementById('board-token').value.trim();
  const tags = document.getElementById('board-tags').value.split(',').map((s) => s.trim()).filter(Boolean);
  if (!company || !token) return toast('Company and board token are required');
  const wl = structuredClone(state.watchlist);
  wl.atsBoards[provider] = wl.atsBoards[provider] || [];
  wl.atsBoards[provider].push({ token, company, tags });
  const data = await api('/api/watchlist', { method: 'PUT', body: { watchlist: wl } });
  state.watchlist = data.watchlist;
  document.getElementById('modal-add-board').classList.add('hidden');
  toast(`Added ${company} (${provider}) to watchlist`);
  renderProfile();
};

loadState().catch((err) => toast(`Failed to load state: ${err.message}`));
