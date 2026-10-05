/* ===========================================================
   NextBracket — Roadmap Page
   =========================================================== */

/* ── DOM Elements ── */
const roadmapContent = document.getElementById('roadmapContent');
const progressBanner = document.getElementById('progressBanner');
const bannerRoleName = document.getElementById('bannerRoleName');
const bannerEstCompletion = document.getElementById('bannerEstCompletion');
const bannerProgressFill = document.getElementById('bannerProgressFill');
const bannerPct = document.getElementById('bannerPct');
const replanBtn = document.getElementById('replanBtn');

/* Sidebar mobile */
const sidebar = document.getElementById('sidebar');
const mobileMenuBtn = document.getElementById('mobileMenuBtn');
const sidebarOverlay = document.getElementById('sidebarOverlay');
mobileMenuBtn?.addEventListener('click', () => { sidebar.classList.add('open'); sidebarOverlay?.classList.add('active'); });
sidebarOverlay?.addEventListener('click', () => { sidebar.classList.remove('open'); sidebarOverlay?.classList.remove('active'); });

/* Drawer */
const topicDrawer = document.getElementById('topicDrawer');
const drawerOverlay = document.getElementById('drawerOverlay');
const drawerCloseBtn = document.getElementById('drawerClose');
const drawerStartBtn = document.getElementById('drawerStartBtn');

/* Toast */
function showToast(msg, type = 'info') {
  const c = document.getElementById('toastContainer');
  if (!c) return;
  const t = document.createElement('div');
  t.className = `toast toast-${type}`;
  const icons = { success: '✅', error: '❌', info: 'ℹ️' };
  t.innerHTML = `<span>${icons[type]||'💬'}</span><span>${msg}</span>`;
  c.appendChild(t);
  setTimeout(() => t.remove(), 4000);
}

/* ── Load Roadmap ── */
async function loadRoadmap() {
  try {
    const data = await api.get('/v1/roadmap/current');
    renderRoadmap(data);
  } catch (err) {
    console.error('Roadmap error:', err);
    roadmapContent.innerHTML = `
      <div class="empty-state card">
        <div class="empty-state-icon">🗺️</div>
        <h3>No active roadmap found</h3>
        <p>You haven't set a target career goal or generated a roadmap yet.</p>
        <a href="goal.html" class="btn btn-primary" style="margin-top:16px;">Set Target Goal</a>
      </div>`;
  }
}

/* ── Render ── */
function renderRoadmap(data) {
  if (!data || !data.topics || data.topics.length === 0) {
    roadmapContent.innerHTML = `
      <div class="empty-state card">
        <div class="empty-state-icon">🗺️</div>
        <h3>No roadmap topics found</h3>
        <p>Your roadmap is empty. Try replanning or selecting a new goal.</p>
        <a href="goal.html" class="btn btn-primary" style="margin-top:16px;">Set Target Goal</a>
      </div>`;
    return;
  }

  /* Banner */
  if (progressBanner) {
    progressBanner.style.display = 'flex';
    bannerRoleName.textContent = data.targetRole?.name || 'My Learning Path';
    if (data.estimatedCompletionDate) {
      const d = new Date(data.estimatedCompletionDate);
      bannerEstCompletion.textContent = `Estimated completion: ${d.toLocaleDateString(undefined, {month:'short', year:'numeric'})}`;
    } else {
      bannerEstCompletion.textContent = '';
    }
    const pct = data.overallProgressPct ?? 0;
    bannerPct.textContent = `${pct}%`;
    setTimeout(() => { bannerProgressFill.style.width = `${pct}%`; }, 50);
  }

  /* Group topics by domain */
  const grouped = {};
  data.topics.forEach(rt => {
    const dName = rt.topic.domain?.name || 'General';
    if (!grouped[dName]) grouped[dName] = [];
    grouped[dName].push(rt);
  });

  /* Sort topics within domains by sequenceOrder */
  for (const d in grouped) {
    grouped[d].sort((a, b) => a.sequenceOrder - b.sequenceOrder);
  }

  /* Build HTML */
  roadmapContent.innerHTML = '';
  
  Object.entries(grouped).forEach(([domain, topics]) => {
    const section = document.createElement('div');
    section.className = 'domain-section';
    
    // Domain header
    const domainId = domain.toLowerCase().replace(/[^a-z0-9]/g, '-');
    section.innerHTML = `<div class="domain-label"><i class="fa-solid fa-layer-group"></i> ${domain}</div>`;
    
    // Topics grid
    const grid = document.createElement('div');
    grid.className = 'topics-grid';
    
    topics.forEach(rt => {
      const card = createTopicCard(rt);
      grid.appendChild(card);
    });
    
    section.appendChild(grid);
    roadmapContent.appendChild(section);
  });
}

function createTopicCard(rt) {
  const card = document.createElement('div');
  const t = rt.topic;
  
  let statusClass = '', badgeClass = '', badgeText = '', icon = '';
  switch (rt.status) {
    case 'LOCKED':          statusClass = 'locked';      badgeClass = 'badge-locked';     badgeText = 'Locked';      icon = 'fa-lock'; break;
    case 'IN_PROGRESS':     statusClass = 'in-progress'; badgeClass = 'badge-inprogress'; badgeText = 'In Progress'; icon = 'fa-play'; break;
    case 'ASSESSMENT_READY':statusClass = 'in-progress'; badgeClass = 'badge-exam';       badgeText = 'Exam Ready';  icon = 'fa-star'; break;
    case 'MASTERED':        statusClass = 'mastered';    badgeClass = 'badge-mastered';   badgeText = 'Mastered';    icon = 'fa-check'; break;
  }
  
  card.className = `topic-card ${statusClass}`;
  
  const estimatedHours = t.estimatedHours || Math.round(rt.estimatedEffortHours) || 0;
  
  card.innerHTML = `
    <div class="topic-card-top">
      <div class="topic-name">${t.name}</div>
      <div class="topic-status-badge ${badgeClass}"><i class="fa-solid ${icon}"></i> ${badgeText}</div>
    </div>
    <div class="topic-card-meta">
      <div class="topic-hours"><i class="fa-regular fa-clock"></i> ${estimatedHours} hrs</div>
    </div>
  `;
  
  if (rt.status === 'IN_PROGRESS' || rt.status === 'ASSESSMENT_READY') {
    card.innerHTML += `
      <div class="topic-card-progress">
        <div class="progress-track"><div class="progress-fill" style="width:${rt.progressPct || 0}%"></div></div>
      </div>`;
  }
  
  card.addEventListener('click', () => openDrawer(rt));
  return card;
}

/* ── Drawer ── */
function openDrawer(rt) {
  const t = rt.topic;
  document.getElementById('drawerTitle').textContent = t.name;
  document.getElementById('drawerDesc').textContent = t.description || 'No description available for this topic.';
  
  const estimatedHours = t.estimatedHours || Math.round(rt.estimatedEffortHours) || 0;
  document.getElementById('drawerHours').innerHTML = `<i class="fa-regular fa-clock" style="margin-right:5px;"></i> ${estimatedHours} hours`;
  
  const statusMap = {
    'LOCKED': '<span class="badge badge-gray"><i class="fa-solid fa-lock"></i> Locked</span> - Complete prerequisites to unlock.',
    'IN_PROGRESS': '<span class="badge badge-purple"><i class="fa-solid fa-play"></i> In Progress</span> - You are currently learning this.',
    'ASSESSMENT_READY': '<span class="badge badge-orange"><i class="fa-solid fa-star"></i> Exam Ready</span> - Take the mastery assessment.',
    'MASTERED': '<span class="badge badge-green"><i class="fa-solid fa-check"></i> Mastered</span> - You have completed this topic.'
  };
  document.getElementById('drawerStatus').innerHTML = statusMap[rt.status] || rt.status;
  
  const progressSec = document.getElementById('drawerProgressSection');
  if (rt.status === 'IN_PROGRESS' || rt.status === 'ASSESSMENT_READY') {
    progressSec.style.display = 'block';
    setTimeout(() => {
      document.getElementById('drawerProgressFill').style.width = `${rt.progressPct || 0}%`;
      document.getElementById('drawerProgressPct').textContent = `${rt.progressPct || 0}% Complete`;
    }, 50);
  } else {
    progressSec.style.display = 'none';
  }
  
  if (rt.status === 'LOCKED') {
    drawerStartBtn.style.display = 'none';
  } else {
    drawerStartBtn.style.display = 'flex';
    drawerStartBtn.href = `learning.html?topicId=${t.id}`;
    if (rt.status === 'MASTERED') {
      drawerStartBtn.innerHTML = '<i class="fa-solid fa-rotate-left"></i> Review Topic';
      drawerStartBtn.className = 'btn btn-secondary btn-block';
    } else {
      drawerStartBtn.innerHTML = '<i class="fa-solid fa-play"></i> Continue Learning';
      drawerStartBtn.className = 'btn btn-primary btn-block';
    }
  }
  
  drawerOverlay.classList.add('open');
  topicDrawer.classList.add('open');
}

function closeDrawer() {
  drawerOverlay.classList.remove('open');
  topicDrawer.classList.remove('open');
}

drawerCloseBtn?.addEventListener('click', closeDrawer);
drawerOverlay?.addEventListener('click', closeDrawer);

/* ── Replan ── */
replanBtn?.addEventListener('click', async () => {
  replanBtn.disabled = true;
  replanBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Replanning...';
  try {
    const data = await api.post('/v1/roadmap/replan', {});
    showToast('Roadmap successfully replanned based on your progress.', 'success');
    renderRoadmap(data);
  } catch (err) {
    showToast(err?.message || 'Failed to replan roadmap.', 'error');
  } finally {
    replanBtn.disabled = false;
    replanBtn.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles"></i> Replan';
  }
});

/* ── Init ── */
document.addEventListener('DOMContentLoaded', loadRoadmap);
