/* ===========================================================
   NextBracket — Profile Page
   =========================================================== */

let currentUser = null;

/* ── Sidebar toggle ── */
const sidebar        = document.getElementById('sidebar');
const mobileMenuBtn  = document.getElementById('mobileMenuBtn');
const sidebarOverlay = document.getElementById('sidebarOverlay');
mobileMenuBtn?.addEventListener('click', () => { sidebar.classList.add('open'); sidebarOverlay?.classList.add('active'); });
sidebarOverlay?.addEventListener('click', () => { sidebar.classList.remove('open'); sidebarOverlay?.classList.remove('active'); });

/* ── Toast ── */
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

/* ── Load profile ── */
async function loadProfile() {
  try {
    const data = await api.get('/v1/profile/me');
    currentUser = data;
    renderProfile(data);
  } catch (err) {
    console.error('Profile error:', err);
    if (err?.status === 401) {
      window.location.href = 'login.html';
      return;
    }
    document.getElementById('profileError').style.display = 'block';
    document.getElementById('profileErrorMsg').textContent = err?.message || 'Failed to load profile.';
  }
}

/* ── Render ── */
function renderProfile(data) {
  // Backend returns { id, fullName, email, role, profile: { currentTargetRole, avatarUrl, ... } }
  const profile   = data.profile || {};
  const fullName   = data.fullName || 'Learner';
  const email      = data.email    || '—';
  const role       = data.role     || 'USER';
  const streak     = profile.streakDays ?? 0;
  const minutes    = profile.totalLearningMinutes ?? 0;
  const hours      = Math.round(minutes / 60);
  const goalName   = profile.currentTargetRole?.name || null;
  const avatarUrl  = profile.avatarUrl || null;
  const roadmapPct = profile.roadmapProgress ?? 0;

  /* Avatar */
  const avatarEl = document.getElementById('profileAvatar');
  if (avatarEl) {
    if (avatarUrl) {
      avatarEl.style.padding = '0';
      avatarEl.innerHTML = `<img src="${avatarUrl}" alt="avatar" style="width:100%;height:100%;border-radius:50%;object-fit:cover;">`;
    } else {
      avatarEl.textContent = fullName.charAt(0).toUpperCase();
    }
  }

  /* Hero info */
  const nameEl = document.getElementById('profileName');
  if (nameEl) nameEl.textContent = fullName;
  const emailEl = document.getElementById('profileEmail');
  if (emailEl) emailEl.textContent = email;
  const roleEl = document.getElementById('profileRole');
  if (roleEl) roleEl.textContent = role === 'ADMIN' ? '👑 Admin' : '🎓 Learner';
  const goalEl = document.getElementById('profileGoal');
  if (goalEl) goalEl.textContent = goalName ? `🎯 ${goalName}` : 'No Goal Set';

  /* Stats */
  const streakS  = document.getElementById('streakStat');
  const hoursS   = document.getElementById('hoursStat');
  const progressS = document.getElementById('progressStat');
  if (streakS)   streakS.textContent   = streak;
  if (hoursS)    hoursS.textContent    = hours;
  if (progressS) progressS.textContent = `${roadmapPct}%`;

  /* Account info */
  document.getElementById('infoName')?.setAttribute('data-value', '');
  setEl('infoName',  fullName);
  setEl('infoEmail', email);
  const infoRoleEl = document.getElementById('infoRole');
  if (infoRoleEl) infoRoleEl.textContent = role;
  setEl('infoGoal', goalName || 'Not set — choose a goal to start!');

  /* Pre-fill edit form */
  const editNameEl = document.getElementById('editFullName');
  if (editNameEl) editNameEl.value = fullName;
  const editEmailEl = document.getElementById('editEmail');
  if (editEmailEl) editEmailEl.value = email;
}

function setEl(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

/* ── Edit Modal ── */
const editModal    = document.getElementById('editModal');
const editBtn      = document.getElementById('editProfileBtn');
const cancelBtn    = document.getElementById('cancelEditBtn');
const saveBtn      = document.getElementById('saveProfileBtn');

editBtn?.addEventListener('click', () => editModal?.classList.add('active'));
cancelBtn?.addEventListener('click', () => editModal?.classList.remove('active'));
editModal?.addEventListener('click', (e) => { if (e.target === editModal) editModal.classList.remove('active'); });

saveBtn?.addEventListener('click', async () => {
  const fullName = document.getElementById('editFullName')?.value?.trim();
  if (!fullName) { showToast('Full name cannot be empty.', 'error'); return; }

  saveBtn.disabled = true;
  saveBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving...';

  try {
    const updated = await api.patch('/v1/profile/me', { fullName });
    currentUser = updated;
    renderProfile(updated);
    editModal?.classList.remove('active');
    showToast('Profile updated successfully! ✨', 'success');
  } catch (err) {
    showToast(err?.message || 'Failed to update profile.', 'error');
  } finally {
    saveBtn.disabled = false;
    saveBtn.innerHTML = '<i class="fa-solid fa-check"></i> Save Changes';
  }
});

/* ── Init ── */
document.addEventListener('DOMContentLoaded', () => {
  loadProfile();
});
