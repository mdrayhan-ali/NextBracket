/* ===========================================================
   NextBracket - Dashboard Page Logic
   =========================================================== */

/* ── DOM elements ── */
const welcomeMessage     = document.getElementById('welcomeMessage');
const tasksCompletedValue = document.getElementById('tasksCompletedValue');
const overallProgressValue = document.getElementById('overallProgressValue');
const streakValue        = document.getElementById('streakValue');
const hoursValue         = document.getElementById('hoursValue');
const skillProgressList  = document.getElementById('skillProgressList');
const weeklyActivityGrid = document.getElementById('weeklyActivityGrid');
const recentActivityList = document.getElementById('recentActivityList');
const sidebar            = document.getElementById('sidebar');
const mobileMenuBtn      = document.getElementById('mobileMenuBtn');
const sidebarOverlay     = document.getElementById('sidebarOverlay');

/* ── Sidebar toggle (mobile) ── */
function openSidebar() {
  sidebar.classList.add('open');
  sidebarOverlay?.classList.add('active');
}
function closeSidebar() {
  sidebar.classList.remove('open');
  sidebarOverlay?.classList.remove('active');
}
mobileMenuBtn?.addEventListener('click', openSidebar);
sidebarOverlay?.addEventListener('click', closeSidebar);

/* ── Toast helper ── */
function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  const icons = { success: '✅', error: '❌', info: 'ℹ️' };
  toast.innerHTML = `<span>${icons[type] || '💬'}</span><span>${message}</span>`;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 4000);
}

/* ── API calls ── */
async function loadDashboardData() {
  try {
    const data = await api.get('/v1/dashboard');
    renderDashboard(data);
  } catch (err) {
    console.error('Failed to load dashboard data', err);
    if (welcomeMessage) welcomeMessage.textContent = 'Welcome back! 👋';
    renderGoalBanner(null);
    renderStats(null);
    renderSkillProgress([]);
    renderWeeklyActivity([]);
    renderRecentActivity([]);
  }
}

/* ── Render ── */
function renderDashboard(data) {
  renderWelcomeMessage(data.user);
  renderGoalBanner(data.roadmap);
  renderStats(data.stats);
  renderSkillProgress(data.skills);
  renderWeeklyActivity(data.weeklyActivity);
  renderRecentActivity(data.recentActivity);
}

function renderWelcomeMessage(user) {
  const firstName = (user?.name || 'Learner').split(' ')[0];
  if (welcomeMessage) welcomeMessage.textContent = `Welcome back, ${firstName}! 👋`;
}

function renderGoalBanner(roadmap) {
  const container = document.getElementById('goalBannerContainer');
  if (!container) return;

  if (!roadmap) {
    container.innerHTML = `
      <div class="goal-banner-new">
        <div>
          <h2>Set your Target Career Goal 🎯</h2>
          <p>Choose a role (e.g. Machine Learning Engineer) to generate your adaptive learning path, daily plan, and personalized roadmap.</p>
        </div>
        <a href="goal.html" class="btn" style="background:#fff; color:var(--primary); font-weight:700; flex-shrink:0;">
          Choose Goal <i class="fa-solid fa-arrow-right"></i>
        </a>
      </div>`;
  } else {
    const pct = roadmap.overallProgressPct ?? 0;
    container.innerHTML = `
      <div class="goal-banner-existing">
        <div class="goal-info">
          <div class="goal-icon-wrap"><i class="fa-solid fa-bullseye"></i></div>
          <div>
            <div class="goal-label">Active Goal</div>
            <div class="goal-name">${roadmap.targetRole || 'Career Roadmap'}</div>
          </div>
        </div>
        <div style="display:flex; align-items:center; gap:20px; flex-wrap:wrap;">
          <div style="text-align:center;">
            <div style="font-size:22px; font-weight:800; color:var(--primary);">${pct}%</div>
            <div style="font-size:11px; color:var(--text-muted); font-weight:600;">Complete</div>
          </div>
          <div style="display:flex; gap:10px;">
            <a href="roadmap.html" class="btn btn-primary btn-sm"><i class="fa-solid fa-map"></i> Roadmap</a>
            <a href="learning.html" class="btn btn-secondary btn-sm"><i class="fa-solid fa-play"></i> Continue</a>
          </div>
        </div>
      </div>`;
  }
}

function renderStats(stats) {
  const { completedTasks = 0, totalTasks = 0, progress = 0, streak = 0, learningHours = 0 } = stats || {};
  if (tasksCompletedValue)  tasksCompletedValue.textContent  = `${completedTasks} / ${totalTasks}`;
  if (overallProgressValue) overallProgressValue.textContent = `${progress}%`;
  if (streakValue)          streakValue.textContent          = `${streak} Days 🔥`;
  if (hoursValue)           hoursValue.textContent           = `${learningHours} hrs`;
}

function renderSkillProgress(skills = []) {
  if (!skillProgressList) return;
  if (skills.length === 0) {
    skillProgressList.innerHTML = `
      <div class="empty-state" style="padding:24px 0;">
        <div class="empty-state-icon">📚</div>
        <p>Skills will appear once you begin your learning journey.</p>
      </div>`;
    return;
  }
  skillProgressList.innerHTML = '';
  skills.forEach(skill => {
    const pct = skill.progress || 0;
    const row = document.createElement('div');
    row.className = 'skill-row';
    row.innerHTML = `
      <div class="skill-row-top">
        <span>${skill.name}</span>
        <span>${pct}%</span>
      </div>
      <div class="skill-bar-track">
        <div class="skill-bar-fill" style="width:0%" data-target="${pct}"></div>
      </div>`;
    skillProgressList.appendChild(row);
    // Animate on render
    setTimeout(() => {
      row.querySelector('.skill-bar-fill').style.width = `${pct}%`;
    }, 50);
  });
}

function renderWeeklyActivity(activityData = []) {
  if (!weeklyActivityGrid) return;
  const dayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  weeklyActivityGrid.innerHTML = '';
  dayLabels.forEach((label, index) => {
    const count = activityData[index] || 0;
    let level = count >= 4 ? 4 : count >= 3 ? 3 : count >= 2 ? 2 : count >= 1 ? 1 : 0;
    const col = document.createElement('div');
    col.className = 'day-column';
    col.innerHTML = `
      <div class="day-box level-${level}" title="${count} activities on ${label}"></div>
      <span class="day-column-label">${label}</span>`;
    weeklyActivityGrid.appendChild(col);
  });
}

function renderRecentActivity(recentActivity = []) {
  if (!recentActivityList) return;
  recentActivityList.innerHTML = '';

  if (recentActivity.length === 0) {
    recentActivityList.innerHTML = `<li class="activity-empty">No recent activity yet. Head to the <a href="learning.html" style="color:var(--primary);font-weight:600;">Learning page</a> to get started! 🚀</li>`;
    return;
  }

  recentActivity.slice(0, 6).forEach(entry => {
    const iconMap = { completion: 'fa-check-circle', quiz: 'fa-circle-question', learn: 'fa-book-open' };
    const iconClass = iconMap[entry.type] || 'fa-star';
    const item = document.createElement('li');
    item.innerHTML = `
      <div class="activity-icon"><i class="fa-solid ${iconClass}"></i></div>
      <span>${entry.text}</span>`;
    recentActivityList.appendChild(item);
  });
}

/* ── Init ── */
document.addEventListener('DOMContentLoaded', () => {
  loadDashboardData();
});
