// result.js - API-driven full result page
let resultData = null;
let remainingHours = null;
let estimateRequest = 0;

document.addEventListener('DOMContentLoaded', () => {
  initResult();
  
  document.getElementById('generateRoadmapBtn').addEventListener('click', generateRoadmap);
  
  // Time commitment buttons
  document.querySelectorAll('.time-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      document.querySelectorAll('.time-btn').forEach(b => b.classList.remove('selected'));
      e.target.classList.add('selected');
      updateEffortEstimate();
    });
  });
  
  document.getElementById('daysPerWeek').addEventListener('change', updateEffortEstimate);
  document.getElementById('customMinutes').addEventListener('input', updateEffortEstimate);
  document.getElementById('targetDeadline').addEventListener('change', updateEffortEstimate);
});

async function initResult() {
  const examId = sessionStorage.getItem('nb_exam_id');

  // Always fetch from API to get the enriched topicBreakdown (with topic names)
  if (examId && examId !== 'undefined') {
    try {
      resultData = await api.get(`/v1/exam/${examId}/result`);
      sessionStorage.setItem('nb_exam_result', JSON.stringify(resultData));
    } catch(err) {
      console.error(err);
      // Fallback to cached
      const storedStr = sessionStorage.getItem('nb_exam_result');
      if (storedStr) {
        try { resultData = JSON.parse(storedStr); } catch {}
      }
    }
  }

  if (!resultData) {
    window.location.href = 'goal.html';
    return;
  }
  
  renderSummary(resultData);
  if (resultData.topicBreakdown && resultData.topicBreakdown.length > 0) {
    renderSkillBreakdown(resultData.topicBreakdown);
  }
  showEffortEstimate();
}

function renderSummary(result) {
  const scorePct = Math.round(result.overallScore || 0);
  const total = result.totalQuestions || (result.topicBreakdown ? result.topicBreakdown.reduce((s, b) => s + (b.total || 0), 0) : 0);
  const correct = Math.round((scorePct / 100) * total);
  const wrong = total - correct;
  
  document.getElementById('scorePct').textContent = `${scorePct}%`;
  document.getElementById('correctCount').textContent = total ? correct : '—';
  document.getElementById('wrongCount').textContent = total ? wrong : '—';
  
  let level = result.level || 'Beginner';
  // Normalize level from backend enum
  level = level.charAt(0).toUpperCase() + level.slice(1).toLowerCase();
  document.getElementById('levelBadge').textContent = level;
}

function renderSkillBreakdown(breakdown) {
  const container = document.getElementById('skillBreakdown');
  container.innerHTML = '';
  
  const strengthsList = document.getElementById('strengthsList');
  const gapsList = document.getElementById('gapsList');
  strengthsList.innerHTML = '';
  gapsList.innerHTML = '';
  
  if (!breakdown || breakdown.length === 0) {
    strengthsList.innerHTML = '<li>Complete more questions to see your strengths!</li>';
    gapsList.innerHTML = '<li>No data yet.</li>';
    return;
  }
  
  breakdown.forEach(b => {
    const pct = Math.round(b.score || 0);
    const name = b.topicName || b.domain || 'Unknown Topic';
    
    // Bar chart
    const row = document.createElement('div');
    row.className = 'skill-row';
    row.innerHTML = `
      <div class="skill-name">${name}</div>
      <div class="skill-bar-container">
        <div class="skill-bar" style="width: ${pct}%"></div>
      </div>
      <div class="skill-score">${pct}%</div>
    `;
    container.appendChild(row);
    
    // Strengths / Gaps
    const li = document.createElement('li');
    li.textContent = name;
    if (pct >= 70) strengthsList.appendChild(li);
    else gapsList.appendChild(li);
  });
  
  if (strengthsList.children.length === 0) strengthsList.innerHTML = '<li>Keep learning to build strengths!</li>';
  if (gapsList.children.length === 0) gapsList.innerHTML = '<li>You mastered everything!</li>';
}

async function showEffortEstimate() {
  const examId = sessionStorage.getItem('nb_exam_id');
  const roleId = sessionStorage.getItem('nb_target_role_id');
  if (!examId || !roleId) return;
  
  try {
    const effortRes = await api.get(`/v1/skill-gap/${roleId}/effort?examId=${examId}`);
    remainingHours = effortRes.totalRemainingHours;
    if (!Number.isFinite(remainingHours)) {
      throw new Error('The API returned an invalid remaining-effort estimate.');
    }
    document.getElementById('totalHours').textContent = Math.round(remainingHours);
    updateEffortEstimate();
  } catch (e) {
    console.error('Could not load effort estimate:', e);
    document.getElementById('totalHours').textContent = '—';
  }
}

function updateEffortEstimate() {
  if (!Number.isFinite(remainingHours)) return;
  const minPerDayBtn = document.querySelector('.time-btn.selected');
  const customMinutes = Number(document.getElementById('customMinutes').value);
  const minPerDay = customMinutes > 0
    ? customMinutes
    : minPerDayBtn ? Number(minPerDayBtn.dataset.min) : 60;
  const daysPerWeek = parseInt(document.getElementById('daysPerWeek').value) || 5;
  const deadline = document.getElementById('targetDeadline').value || undefined;
  const error = document.getElementById('commitmentError');
  error.classList.add('hidden');
  if (minPerDay < 15 || minPerDay > 480 || daysPerWeek < 1 || daysPerWeek > 7) {
    error.textContent = 'Choose a daily commitment between 15 and 480 minutes.';
    error.classList.remove('hidden');
    return;
  }

  const requestNumber = ++estimateRequest;
  document.getElementById('durationEstimate').textContent = 'Calculating your estimate…';
  api.post('/v1/time-commitment/calculate', {
    minutesPerDay: minPerDay,
    daysPerWeek,
    remainingHours,
    ...(deadline ? { targetDeadline: deadline } : {}),
  }).then((estimate) => {
    if (requestNumber !== estimateRequest) return;
    const completionDate = new Date(`${estimate.estimatedCompletionDate}T00:00:00`);
    document.getElementById('durationEstimate').textContent =
      `Estimated completion: ${completionDate.toLocaleDateString()} (${estimate.estimatedWeeks} weeks)`;
    const warning = document.getElementById('feasibilityWarning');
    if (estimate.feasibilityWarning && !estimate.feasibilityWarning.feasible) {
      warning.textContent = estimate.feasibilityWarning.message;
      warning.classList.remove('hidden');
    } else {
      warning.textContent = '';
      warning.classList.add('hidden');
    }
  }).catch((requestError) => {
    if (requestNumber !== estimateRequest) return;
    document.getElementById('durationEstimate').textContent = 'Estimate unavailable.';
    error.textContent = requestError.message || 'Could not calculate the estimated duration.';
    error.classList.remove('hidden');
  });
}

async function generateRoadmap() {
  const btn = document.getElementById('generateRoadmapBtn');
  btn.disabled = true;
  btn.textContent = 'Generating...';
  
  const targetRoleId = sessionStorage.getItem('nb_target_role_id');
  const examId = sessionStorage.getItem('nb_exam_id');
  const minPerDayBtn = document.querySelector('.time-btn.selected');
  const customMinutes = Number(document.getElementById('customMinutes').value);
  const minutesPerDay = customMinutes > 0
    ? customMinutes
    : minPerDayBtn ? Number(minPerDayBtn.dataset.min) : 60;
  const daysPerWeek = parseInt(document.getElementById('daysPerWeek').value) || 5;
  const targetDeadline = document.getElementById('targetDeadline').value || undefined;
  
  try {
    await api.post('/v1/roadmap/generate', {
      targetRoleId,
      minutesPerDay,
      daysPerWeek,
      examId,
      ...(targetDeadline ? { targetDeadline } : {}),
    });
    window.location.href = 'roadmap.html';
  } catch (e) {
    console.error(e);
    alert('Failed to generate roadmap');
    btn.disabled = false;
    btn.textContent = 'Generate My Roadmap';
  }
}
