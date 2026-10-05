const goalId = sessionStorage.getItem('nb_target_role_id');
const startAssessment = document.getElementById('startAssessment');

function showError(message) {
  const error = document.createElement('p');
  error.className = 'loading-state';
  error.textContent = message;
  document.getElementById('curriculum').replaceChildren(error);
}

async function loadGoalOverview() {
  if (!goalId) {
    window.location.replace('goal.html');
    return;
  }
  try {
    const goal = await api.get(`/v1/goals/${encodeURIComponent(goalId)}`);
    document.getElementById('goalName').textContent = goal.name;
    document.getElementById('goalDescription').textContent = goal.description || 'A curated, mastery-based learning path.';
    document.getElementById('effort').textContent = `~${Math.round(goal.estimatedTotalHours)} hours`;
    const curriculum = document.getElementById('curriculum');
    curriculum.replaceChildren(...goal.domains.map((domain) => {
      const card = document.createElement('article');
      card.className = 'role-card';
      const title = document.createElement('div');
      title.className = 'role-title';
      title.textContent = domain.domain;
      const list = document.createElement('ul');
      for (const topic of domain.topics) {
        const item = document.createElement('li');
        item.textContent = `${topic.name} (~${topic.estimatedHours}h)`;
        list.append(item);
      }
      card.append(title, list);
      return card;
    }));

    const projects = document.getElementById('goalProjects');
    projects.replaceChildren(...goal.projects.map((project) => {
      const card = document.createElement('article');
      card.className = 'role-card';
      const title = document.createElement('div');
      title.className = 'role-title';
      title.textContent = project.title;
      const description = document.createElement('p');
      description.textContent = project.description;
      const effort = document.createElement('small');
      effort.textContent = `Estimated effort: ${project.estimatedHours ?? '—'} hours`;
      card.append(title, description, effort);
      return card;
    }));
  } catch (error) {
    showError(error?.message || 'We could not load this goal.');
  }
}

startAssessment.addEventListener('click', async () => {
  startAssessment.disabled = true;
  try {
    // Always create/load an exam for the currently displayed goal.
    sessionStorage.removeItem('nb_exam_id');
    sessionStorage.removeItem('nb_exam_questions');
    sessionStorage.removeItem('nb_exam_kind');
    const exam = await api.post('/v1/exam/diagnostic/start', { targetRoleId: goalId });
    sessionStorage.setItem('nb_exam_id', exam.examId);
    sessionStorage.setItem('nb_exam_questions', JSON.stringify(exam.questions));
    window.location.href = 'assessment.html';
  } catch (error) {
    startAssessment.disabled = false;
    showError(error?.message || 'Could not start the diagnostic assessment.');
  }
});

loadGoalOverview();
