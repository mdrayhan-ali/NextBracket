document.addEventListener('DOMContentLoaded', () => {
  const loadingState = document.getElementById('loadingState');
  const errorState = document.getElementById('errorState');
  const projectsGrid = document.getElementById('projectsGrid');
  
  // Modal Elements
  const modal = document.getElementById('submissionModal');
  const closeModalBtn = document.getElementById('closeModalBtn');
  const submissionForm = document.getElementById('submissionForm');
  const modalTitle = document.getElementById('modalTitle');
  const submitProjectId = document.getElementById('submitProjectId');
  const submitAlert = document.getElementById('submitAlert');
  const submitConfirmBtn = document.getElementById('submitConfirmBtn');

  // Load Projects
  async function loadProjects() {
    try {
      loadingState.classList.remove('hidden');
      errorState.classList.add('hidden');
      projectsGrid.classList.add('hidden');

      const response = await api.get('/v1/projects');
      const projects = Array.isArray(response) ? response : [];
      
      renderProjects(projects);
      
      loadingState.classList.add('hidden');
      projectsGrid.classList.remove('hidden');
    } catch (error) {
      console.error('Failed to load projects:', error);
      loadingState.classList.add('hidden');
      errorState.classList.remove('hidden');
    }
  }

  function renderProjects(projects) {
    projectsGrid.innerHTML = '';
    
    if (projects.length === 0) {
      projectsGrid.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <i class="fa-solid fa-folder-open" style="font-size: 3rem; color: var(--text-muted); margin-bottom: 1rem;"></i>
          <h3>No projects available</h3>
          <p class="text-muted">Check back later for new projects.</p>
        </div>
      `;
      return;
    }

    projects.forEach(project => {
      const card = document.createElement('div');
      card.className = 'project-card';
      
      const difficultyClass = `difficulty-${(project.difficulty || 'easy').toLowerCase()}`;
      
      let statusHtml = '';
      let actionHtml = '';
      
      if (project.submission) {
        let badgeClass = 'status-pending';
        let statusText = 'Pending Review';
        
        if (project.submission.status === 'APPROVED') {
          badgeClass = 'status-approved';
          statusText = 'Approved';
        } else if (project.submission.status === 'NEEDS_REVISION') {
          badgeClass = 'status-rejected';
          statusText = 'Needs Changes';
        }
        
        statusHtml = `<div class="status-badge ${badgeClass}">${statusText}</div>`;
        
        if (project.submission.status !== 'APPROVED') {
           actionHtml = `<button class="btn btn-outline resubmit-btn" data-id="${project.id}" data-title="${project.title}">Resubmit Project</button>`;
        } else {
           actionHtml = `<button class="btn btn-outline" disabled>Completed <i class="fa-solid fa-check"></i></button>`;
        }
      } else {
        actionHtml = `<button class="btn btn-primary submit-btn" data-id="${project.id}" data-title="${project.title}">Submit Solution</button>`;
      }

      card.innerHTML = `
        <div class="project-header">
          <h3 class="project-title">${project.title}</h3>
          <span class="project-difficulty ${difficultyClass}">${project.difficulty || 'Easy'}</span>
        </div>
        <p class="project-desc">${project.description || 'No description provided.'}</p>
        
        <div class="project-meta">
          <span><i class="fa-solid fa-code-branch"></i> ${project.category || 'Web'}</span>
          <span><i class="fa-solid fa-clock"></i> Est. ${project.estimatedHours || 2}h</span>
        </div>
        
        <div class="project-actions">
          ${statusHtml}
          ${actionHtml}
        </div>
      `;
      
      projectsGrid.appendChild(card);
    });

    // Add event listeners to submit buttons
    document.querySelectorAll('.submit-btn, .resubmit-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = e.target.getAttribute('data-id');
        const title = e.target.getAttribute('data-title');
        openSubmitModal(id, title);
      });
    });
  }

  // Modal logic
  function openSubmitModal(id, title) {
    submitProjectId.value = id;
    modalTitle.textContent = `Submit: ${title}`;
    submissionForm.reset();
    submitAlert.className = 'alert hidden';
    modal.classList.add('active');
  }

  function closeModal() {
    modal.classList.remove('active');
  }

  closeModalBtn.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  submissionForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const id = submitProjectId.value;
    const repoUrl = document.getElementById('repoUrl').value;
    const demoUrl = document.getElementById('demoUrl').value;
    const notes = document.getElementById('submitNotes').value;

    submitConfirmBtn.disabled = true;
    submitConfirmBtn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Submitting...';
    submitAlert.className = 'alert hidden';

    try {
      await api.post(`/v1/projects/${id}/submit`, {
        repoUrl,
        demoUrl,
        notes
      });
      
      submitAlert.textContent = 'Project submitted successfully!';
      submitAlert.className = 'alert alert-success';
      
      // Reload projects after a short delay
      setTimeout(() => {
        closeModal();
        loadProjects();
      }, 1500);
      
    } catch (error) {
      submitAlert.textContent = error.message || 'Failed to submit project. Please try again.';
      submitAlert.className = 'alert alert-error';
    } finally {
      submitConfirmBtn.disabled = false;
      submitConfirmBtn.textContent = 'Submit Project';
    }
  });

  // Initialize
  loadProjects();
});
