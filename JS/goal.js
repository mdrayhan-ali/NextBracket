/* ===========================================================
   NextBracket — Goal Selection Logic
   =========================================================== */

const rolesContainer = document.getElementById('rolesContainer');
const continueBtn = document.getElementById('continueBtn');
let selectedRoleId = null;

function showToast(msg) {
  const c = document.getElementById('toastContainer');
  if (!c) return;
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  c.appendChild(t);
  setTimeout(() => t.remove(), 4000);
}

async function loadRoles() {
  try {
    const roles = await api.get('/v1/goals');
    if (!roles || roles.length === 0) {
      rolesContainer.innerHTML = `<div class="loading-state">No roles found. Please run the database seed.</div>`;
      return;
    }
    
    let html = `<div class="roles-grid">`;
    roles.forEach(role => {
      html += `
        <div class="role-card" data-id="${role.id}">
          <div class="role-icon">${role.icon || '🎯'}</div>
          <div class="role-title">${role.name}</div>
          <div class="role-desc">${role.description || 'Learn the skills needed for this role.'}</div>
        </div>
      `;
    });
    html += `</div>`;
    
    rolesContainer.innerHTML = html;
    
    // Add click listeners
    document.querySelectorAll('.role-card').forEach(card => {
      card.addEventListener('click', () => {
        document.querySelectorAll('.role-card').forEach(c => c.classList.remove('selected'));
        card.classList.add('selected');
        selectedRoleId = card.dataset.id;
        continueBtn.disabled = false;
      });
    });
    
  } catch (err) {
    rolesContainer.innerHTML = `<div class="loading-state">Failed to load roles. Ensure backend is running.</div>`;
    console.error(err);
  }
}

continueBtn?.addEventListener('click', async () => {
  if (!selectedRoleId) return;
  
  continueBtn.disabled = true;
  continueBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Preparing...';
  
  try {
    // Persist the selection before navigating. Session storage only carries
    // the page context; the backend remains authoritative.
    await api.post('/v1/goals/select', { goalId: selectedRoleId });
    // A diagnostic exam belongs to the previously selected goal. Never carry
    // its id/questions into a new goal, otherwise the assessment can display
    // (and submit answers for) another role's questions.
    sessionStorage.removeItem('nb_exam_id');
    sessionStorage.removeItem('nb_exam_questions');
    sessionStorage.removeItem('nb_exam_kind');
    sessionStorage.setItem('nb_target_role_id', selectedRoleId);
    window.location.href = 'goal-overview.html';
  } catch (err) {
    showToast(err?.message || 'Failed to start assessment.');
    continueBtn.disabled = false;
    continueBtn.innerHTML = 'Continue <i class="fa-solid fa-arrow-right"></i>';
  }
});

document.addEventListener('DOMContentLoaded', () => {
  loadRoles();
});
