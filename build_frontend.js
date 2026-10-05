const fs = require('fs');
const path = require('path');

const write = (file, content) => {
  const fullPath = path.join(__dirname, file);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content.trim() + '\n');
  console.log('Wrote', file);
};

write('JS/goal.js', `
// goal.js - API-driven goal selection
let goals = [];
let selectedGoalId = null;

document.addEventListener('DOMContentLoaded', () => {
  loadGoals();
  
  document.getElementById('continueBtn').addEventListener('click', () => {
    if (selectedGoalId) {
      showGoalOverview(selectedGoalId);
    }
  });

  document.getElementById('modalBackBtn').addEventListener('click', () => {
    document.getElementById('goalModal').style.display = 'none';
  });

  document.getElementById('modalStartBtn').addEventListener('click', () => {
    startAssessment(selectedGoalId);
  });
});

async function loadGoals() {
  document.getElementById('loadingState').style.display = 'block';
  document.getElementById('errorState').style.display = 'none';
  document.getElementById('goalContainer').innerHTML = '';
  
  try {
    const data = await api.get('/v1/target-role');
    goals = data || [];
    renderGoals();
  } catch (err) {
    console.error(err);
    document.getElementById('errorState').style.display = 'block';
  } finally {
    document.getElementById('loadingState').style.display = 'none';
  }
}

function renderGoals() {
  const container = document.getElementById('goalContainer');
  container.innerHTML = '';
  
  goals.forEach(goal => {
    const card = document.createElement('div');
    card.className = 'goal-card';
    card.dataset.id = goal.id;
    
    card.innerHTML = \`
      <div class="check-badge"><i class="fa-solid fa-check"></i></div>
      <div class="goal-icon"><span>\${goal.icon || '🎯'}</span></div>
      <h2>\${goal.name}</h2>
      <p>\${goal.description || ''}</p>
    \`;
    
    card.addEventListener('click', () => selectGoal(goal.id, card));
    container.appendChild(card);
  });
}

function selectGoal(id, cardElement) {
  document.querySelectorAll('.goal-card').forEach(c => c.classList.remove('selected'));
  cardElement.classList.add('selected');
  selectedGoalId = id;
  
  document.getElementById('selectionCount').textContent = '1 goal selected';
  document.getElementById('continueBtn').disabled = false;
}

function showGoalOverview(roleId) {
  const role = goals.find(g => g.id === roleId);
  if (!role) return;
  
  document.getElementById('modalRoleName').textContent = role.name;
  document.getElementById('modalRoleDesc').textContent = role.description || '';
  
  const topicsUl = document.getElementById('modalRoleTopics');
  topicsUl.innerHTML = '';
  if (role.topics && role.topics.length > 0) {
    role.topics.slice(0, 5).forEach(t => {
      const li = document.createElement('li');
      li.textContent = t.topic.name;
      topicsUl.appendChild(li);
    });
    if (role.topics.length > 5) {
      const li = document.createElement('li');
      li.textContent = \`...and \${role.topics.length - 5} more\`;
      topicsUl.appendChild(li);
    }
  } else {
    topicsUl.innerHTML = '<li>Fundamental topics for this role</li>';
  }
  
  document.getElementById('goalModal').style.display = 'flex';
}

async function startAssessment(targetRoleId) {
  try {
    document.getElementById('modalStartBtn').disabled = true;
    document.getElementById('modalStartBtn').textContent = 'Starting...';
    
    sessionStorage.setItem('nb_target_role_id', targetRoleId);
    
    const data = await api.post('/v1/exam/diagnostic/start', { targetRoleId });
    sessionStorage.setItem('nb_exam_id', data.examId);
    
    window.location.href = 'assessment.html';
  } catch (err) {
    console.error(err);
    alert('Failed to start assessment. Please try again.');
    document.getElementById('modalStartBtn').disabled = false;
    document.getElementById('modalStartBtn').textContent = 'Start Assessment';
  }
}
`);

write('CSS/goal.css', fs.readFileSync(path.join(__dirname, 'CSS/goal.css'), 'utf8') + `
.loading-state, .error-state { text-align: center; margin: 20px 0; font-size: 1.2rem; }
.modal { display: none; position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5); align-items: center; justify-content: center; z-index: 1000; }
.modal-content { background: white; padding: 30px; border-radius: 16px; max-width: 500px; width: 90%; }
.modal-actions { display: flex; gap: 10px; margin-top: 20px; justify-content: flex-end; }
.btn-primary, .btn-secondary { padding: 10px 20px; border-radius: 8px; cursor: pointer; font-weight: bold; }
.btn-primary { background: var(--primary-color, #6C5CE7); color: white; border: none; }
.btn-secondary { background: #f0f0f0; color: #333; border: 1px solid #ccc; }
`);

write('JS/assessment.js', `
// assessment.js - API-driven assessment
let examId = null;
let questions = [];
let currentIndex = 0;
let answers = {};
let startTime = Date.now();

document.addEventListener('DOMContentLoaded', () => {
  initAssessment();
});

async function initAssessment() {
  examId = sessionStorage.getItem('nb_exam_id');
  if (!examId) {
    const roleId = sessionStorage.getItem('nb_target_role_id');
    if (!roleId) { window.location.href = 'goal.html'; return; }
    try {
      const data = await api.post('/v1/exam/diagnostic/start', { targetRoleId: roleId });
      examId = data.examId;
      questions = data.questions;
      sessionStorage.setItem('nb_exam_id', examId);
    } catch (err) {
      alert('Failed to load assessment. Please go back and try again.');
      window.location.href = 'goal.html';
      return;
    }
  } else {
    try {
      const result = await api.get(\`/v1/exam/\${examId}/result\`);
      if (result.status === 'COMPLETED' || result.status === 'PASSED') {
        sessionStorage.setItem('nb_exam_result', JSON.stringify(result));
        window.location.href = 'result.html';
        return;
      }
    } catch (e) {
      console.log('Error fetching result, continuing exam...', e);
    }
    
    const storedQ = sessionStorage.getItem('nb_exam_questions');
    if (storedQ) {
      questions = JSON.parse(storedQ);
    } else {
      window.location.href = 'goal.html';
      return;
    }
  }
  
  if (!questions || questions.length === 0) {
    document.getElementById('questionText').textContent = 'Assessment questions are being set up. Please check back soon.';
    document.getElementById('optionsContainer').innerHTML = '<button onclick="window.location.href=\\'goal.html\\'" class="btn-primary">Go Back</button>';
    return;
  }
  
  sessionStorage.setItem('nb_exam_questions', JSON.stringify(questions));
  buildMatrixSidebar();
  renderQuestion(currentIndex);
}

function buildMatrixSidebar() {
  const matrix = document.getElementById('questionMatrix');
  if (!matrix) return;
  matrix.innerHTML = '';
  questions.forEach((q, i) => {
    const div = document.createElement('div');
    div.className = 'matrix-item';
    div.textContent = i + 1;
    div.onclick = () => renderQuestion(i);
    matrix.appendChild(div);
  });
}

function renderQuestion(index) {
  if (index < 0 || index >= questions.length) return;
  currentIndex = index;
  startTime = Date.now();
  
  const q = questions[currentIndex];
  document.getElementById('questionNumber').textContent = \`Question \${index + 1} of \${questions.length}\`;
  document.getElementById('questionText').textContent = q.questionText;
  
  const optionsContainer = document.getElementById('optionsContainer');
  optionsContainer.innerHTML = '';
  
  const optionsObj = typeof q.options === 'string' ? JSON.parse(q.options) : q.options;
  
  Object.entries(optionsObj).forEach(([key, text]) => {
    const btn = document.createElement('button');
    btn.className = 'option-btn' + (answers[q.id] === key ? ' selected' : '');
    btn.innerHTML = \`<span class="option-key">\${key}</span> \${text}\`;
    btn.onclick = () => selectOption(q.id, key, btn);
    optionsContainer.appendChild(btn);
  });
  
  updateProgress();
  updateSidebar();
  
  document.getElementById('prevBtn').disabled = currentIndex === 0;
  
  if (currentIndex === questions.length - 1) {
    const nextBtn = document.getElementById('nextBtn');
    nextBtn.textContent = 'Complete';
    nextBtn.onclick = showCompleteModal;
  } else {
    const nextBtn = document.getElementById('nextBtn');
    nextBtn.textContent = 'Next';
    nextBtn.onclick = () => renderQuestion(currentIndex + 1);
  }
}

function selectOption(qId, key, btnElement) {
  const timeTakenSec = Math.round((Date.now() - startTime) / 1000);
  answers[qId] = key;
  
  document.querySelectorAll('.option-btn').forEach(b => b.classList.remove('selected'));
  btnElement.classList.add('selected');
  
  api.post(\`/v1/exam/\${examId}/answer\`, { questionId: qId, selectedOption: key, timeTakenSec }).catch(console.error);
  updateSidebar();
}

function updateProgress() {
  const answeredCount = Object.keys(answers).length;
  const pct = (answeredCount / questions.length) * 100;
  const pb = document.getElementById('progressBar');
  if (pb) pb.style.width = \`\${pct}%\`;
}

function updateSidebar() {
  const items = document.querySelectorAll('.matrix-item');
  items.forEach((item, i) => {
    item.classList.remove('active', 'answered');
    if (i === currentIndex) item.classList.add('active');
    if (answers[questions[i].id]) item.classList.add('answered');
  });
}

function showCompleteModal() {
  document.getElementById('confirmModal').style.display = 'flex';
}

document.getElementById('cancelSubmit')?.addEventListener('click', () => {
  document.getElementById('confirmModal').style.display = 'none';
});

document.getElementById('confirmSubmit')?.addEventListener('click', async () => {
  document.getElementById('confirmSubmit').disabled = true;
  document.getElementById('confirmSubmit').textContent = 'Submitting...';
  
  try {
    const result = await api.post(\`/v1/exam/\${examId}/complete\`, {});
    sessionStorage.setItem('nb_exam_result', JSON.stringify(result));
    sessionStorage.removeItem('nb_exam_questions');
    window.location.href = 'result.html';
  } catch (err) {
    console.error(err);
    alert('Failed to complete exam.');
    document.getElementById('confirmSubmit').disabled = false;
    document.getElementById('confirmSubmit').textContent = 'Yes, Submit';
  }
});
`);

write('Frontend/assessment.html', `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>NextBracket - Assessment</title>
    <link rel="icon" type="image/x-icon" href="../images/NB.jpeg">
    <link rel="stylesheet" href="../CSS/common.css">
    <link rel="stylesheet" href="../CSS/assessment.css">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css">
    <style>
      .matrix-sidebar { width: 200px; padding: 20px; background: white; border-radius: 12px; margin-right: 20px; }
      .matrix-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
      .matrix-item { width: 30px; height: 30px; display: flex; align-items: center; justify-content: center; border-radius: 4px; border: 1px solid #ccc; cursor: pointer; }
      .matrix-item.active { border-color: var(--primary-color, #6C5CE7); font-weight: bold; }
      .matrix-item.answered { background: var(--primary-light, #EDEBFD); border-color: var(--primary-color, #6C5CE7); color: var(--primary-color, #6C5CE7); }
      .main-content { display: flex; max-width: 1000px; margin: 40px auto; }
      .question-container { flex: 1; background: white; padding: 30px; border-radius: 12px; }
      .progress-container { width: 100%; height: 8px; background: #eee; border-radius: 4px; margin-bottom: 20px; }
      .progress-bar { height: 100%; background: var(--primary-color, #6C5CE7); border-radius: 4px; width: 0%; transition: width 0.3s; }
      .option-btn { display: block; width: 100%; text-align: left; padding: 15px; margin-bottom: 10px; border: 1px solid #ddd; border-radius: 8px; cursor: pointer; background: white; font-size: 1rem; }
      .option-btn:hover { background: #f9f9f9; }
      .option-btn.selected { border-color: var(--primary-color, #6C5CE7); background: var(--primary-light, #EDEBFD); }
      .option-key { font-weight: bold; margin-right: 10px; color: var(--primary-color, #6C5CE7); }
      .nav-buttons { display: flex; justify-content: space-between; margin-top: 30px; }
      .modal { display: none; position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5); align-items: center; justify-content: center; z-index: 1000; }
      .modal-content { background: white; padding: 30px; border-radius: 16px; max-width: 400px; text-align: center; }
      .modal-actions { display: flex; gap: 10px; margin-top: 20px; justify-content: center; }
    </style>
</head>
<body>
    <div class="logo" style="padding: 20px;">
        <img src="../images/logo_transparent.png" alt="NextBracket Logo" width="40">
        <div class="brand-name"><span>Next</span><span>Bracket</span></div>
    </div>

    <div class="main-content">
        <div class="matrix-sidebar">
            <h3>Questions</h3>
            <div class="matrix-grid" id="questionMatrix"></div>
        </div>
        
        <div class="question-container">
            <div class="progress-container">
                <div class="progress-bar" id="progressBar"></div>
            </div>
            
            <h2 id="questionNumber">Loading...</h2>
            <p id="questionText" style="font-size: 1.2rem; margin: 20px 0;"></p>
            
            <div id="optionsContainer"></div>
            
            <div class="nav-buttons">
                <button id="prevBtn" class="btn-secondary" disabled>Previous</button>
                <button id="nextBtn" class="btn-primary">Next</button>
            </div>
        </div>
    </div>

    <div id="confirmModal" class="modal">
        <div class="modal-content">
            <h2>Submit Assessment?</h2>
            <p>Are you sure you want to complete the assessment? You won't be able to change your answers.</p>
            <div class="modal-actions">
                <button id="cancelSubmit" class="btn-secondary">Cancel</button>
                <button id="confirmSubmit" class="btn-primary">Yes, Submit</button>
            </div>
        </div>
    </div>

    <script src="../JS/api.js"></script>
    <script src="../JS/router.js"></script>
    <script src="../JS/assessment.js"></script>
</body>
</html>
`);

write('JS/result.js', `
// result.js - API-driven full result page
let resultData = null;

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
});

async function initResult() {
  const storedStr = sessionStorage.getItem('nb_exam_result');
  if (storedStr) {
    try {
      resultData = JSON.parse(storedStr);
    } catch {}
  }
  
  const examId = sessionStorage.getItem('nb_exam_id');
  if (!resultData && examId) {
    try {
      resultData = await api.get(\`/v1/exam/\${examId}/result\`);
      sessionStorage.setItem('nb_exam_result', JSON.stringify(resultData));
    } catch(err) {
      console.error(err);
      window.location.href = 'goal.html';
      return;
    }
  } else if (!resultData) {
    window.location.href = 'goal.html';
    return;
  }
  
  renderSummary(resultData);
  if (resultData.resultBreakdown) {
    renderSkillBreakdown(resultData.resultBreakdown);
  }
  showEffortEstimate();
}

function renderSummary(result) {
  const scorePct = Math.round((result.score / result.totalQuestions) * 100) || 0;
  document.getElementById('scorePct').textContent = \`\${scorePct}%\`;
  document.getElementById('correctCount').textContent = result.score;
  document.getElementById('wrongCount').textContent = result.totalQuestions - result.score;
  
  let level = 'Beginner';
  if (scorePct >= 80) level = 'Advanced';
  else if (scorePct >= 50) level = 'Intermediate';
  document.getElementById('levelBadge').textContent = level;
}

function renderSkillBreakdown(breakdown) {
  const container = document.getElementById('skillBreakdown');
  container.innerHTML = '';
  
  const strengthsList = document.getElementById('strengthsList');
  const gapsList = document.getElementById('gapsList');
  strengthsList.innerHTML = '';
  gapsList.innerHTML = '';
  
  breakdown.forEach(b => {
    const pct = Math.round((b.correct / b.total) * 100) || 0;
    
    // Bar chart
    const row = document.createElement('div');
    row.className = 'skill-row';
    row.innerHTML = \`
      <div class="skill-name">\${b.topicName || b.topicSlug}</div>
      <div class="skill-bar-container">
        <div class="skill-bar" style="width: \${pct}%"></div>
      </div>
      <div class="skill-score">\${pct}%</div>
    \`;
    container.appendChild(row);
    
    // Strengths / Gaps
    const li = document.createElement('li');
    li.textContent = b.topicName || b.topicSlug;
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
    const res = await api.get(\`/v1/exam/\${examId}/result\`);
    // Ideally we'd have a specific effort endpoint. 
    // Fallback if not available: just use some dummy logic for display based on scores.
    document.getElementById('totalHours').textContent = '120'; // Placeholder
    updateEffortEstimate();
  } catch (e) {
    console.error(e);
  }
}

function updateEffortEstimate() {
  const minPerDayBtn = document.querySelector('.time-btn.selected');
  const minPerDay = minPerDayBtn ? parseInt(minPerDayBtn.dataset.min) : 60;
  const daysPerWeek = parseInt(document.getElementById('daysPerWeek').value) || 5;
  
  const totalHours = parseInt(document.getElementById('totalHours').textContent) || 120;
  
  const hoursPerWeek = (minPerDay / 60) * daysPerWeek;
  const weeks = totalHours / hoursPerWeek;
  const months = (weeks / 4.33).toFixed(1);
  
  document.getElementById('durationEstimate').textContent = \`Estimated completion: ~\${months} months\`;
}

async function generateRoadmap() {
  const btn = document.getElementById('generateRoadmapBtn');
  btn.disabled = true;
  btn.textContent = 'Generating...';
  
  const targetRoleId = sessionStorage.getItem('nb_target_role_id');
  const examId = sessionStorage.getItem('nb_exam_id');
  const minPerDayBtn = document.querySelector('.time-btn.selected');
  const minutesPerDay = minPerDayBtn ? parseInt(minPerDayBtn.dataset.min) : 60;
  const daysPerWeek = parseInt(document.getElementById('daysPerWeek').value) || 5;
  
  try {
    await api.post('/v1/roadmap/generate', {
      targetRoleId,
      minutesPerDay,
      daysPerWeek,
      examId
    });
    window.location.href = 'roadmap.html';
  } catch (e) {
    console.error(e);
    alert('Failed to generate roadmap');
    btn.disabled = false;
    btn.textContent = 'Generate My Roadmap';
  }
}
`);

write('CSS/result.css', fs.readFileSync(path.join(__dirname, 'CSS/result.css'), 'utf8') + `
.result-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; max-width: 1000px; margin: 0 auto; }
.card { background: white; padding: 20px; border-radius: 12px; box-shadow: var(--box-shadow); margin-bottom: 20px; }
.skill-row { display: flex; align-items: center; margin-bottom: 10px; }
.skill-name { width: 150px; font-weight: bold; }
.skill-bar-container { flex: 1; height: 10px; background: #eee; border-radius: 5px; margin: 0 15px; }
.skill-bar { height: 100%; background: var(--primary-color); border-radius: 5px; }
.time-btn-group { display: flex; gap: 10px; margin-bottom: 15px; flex-wrap: wrap; }
.time-btn { padding: 8px 16px; border: 1px solid var(--border-color); border-radius: 20px; background: white; cursor: pointer; }
.time-btn.selected { background: var(--primary-color); color: white; border-color: var(--primary-color); }
@media (max-width: 768px) { .result-grid { grid-template-columns: 1fr; } }
`);

write('Frontend/result.html', `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>NextBracket - Diagnostic Result</title>
    <link rel="icon" type="image/x-icon" href="../images/NB.jpeg">
    <link rel="stylesheet" href="../CSS/common.css">
    <link rel="stylesheet" href="../CSS/result.css">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css">
</head>
<body>
    <div class="logo" style="padding: 20px;">
        <img src="../images/logo_transparent.png" alt="NextBracket Logo" width="40">
        <div class="brand-name"><span>Next</span><span>Bracket</span></div>
    </div>

    <div style="max-width: 1000px; margin: 0 auto; padding: 20px;">
        <h1 style="text-align: center; margin-bottom: 30px;">Your Diagnostic Results</h1>
        
        <div class="result-grid">
            <div class="card">
                <h2>Score Summary</h2>
                <div style="font-size: 3rem; font-weight: bold; color: var(--primary-color);" id="scorePct">0%</div>
                <div style="margin-top: 10px; font-weight: bold;">Level: <span id="levelBadge" style="background: var(--primary-light); color: var(--primary-color); padding: 4px 8px; border-radius: 4px;">Beginner</span></div>
                <div style="margin-top: 10px;">
                    <span style="color: var(--success-color);">✓ <span id="correctCount">0</span> correct</span> | 
                    <span style="color: var(--danger-color);">✗ <span id="wrongCount">0</span> incorrect</span>
                </div>
            </div>
            
            <div class="card">
                <h2>Strengths & Gaps</h2>
                <div style="display: flex; gap: 20px;">
                    <div style="flex: 1;">
                        <h3 style="color: var(--success-color); font-size: 1rem;">Top Strengths</h3>
                        <ul id="strengthsList" style="padding-left: 20px; font-size: 0.9rem;"></ul>
                    </div>
                    <div style="flex: 1;">
                        <h3 style="color: var(--danger-color); font-size: 1rem;">Areas for Improvement</h3>
                        <ul id="gapsList" style="padding-left: 20px; font-size: 0.9rem;"></ul>
                    </div>
                </div>
            </div>
        </div>

        <div class="card">
            <h2>Skill Breakdown</h2>
            <div id="skillBreakdown"></div>
        </div>

        <div class="card">
            <h2>Your Commitment</h2>
            <p>We estimate you need about <span id="totalHours" style="font-weight: bold;">120</span> hours of study to reach mastery.</p>
            
            <div style="margin-top: 20px;">
                <label style="font-weight: bold; display: block; margin-bottom: 10px;">How much time can you commit daily?</label>
                <div class="time-btn-group">
                    <button class="time-btn" data-min="30">30 min</button>
                    <button class="time-btn selected" data-min="60">1 hour</button>
                    <button class="time-btn" data-min="90">1.5 hours</button>
                    <button class="time-btn" data-min="120">2 hours</button>
                </div>
            </div>
            
            <div style="margin-top: 20px;">
                <label style="font-weight: bold; display: block; margin-bottom: 10px;">Days per week</label>
                <select id="daysPerWeek" style="padding: 8px; border-radius: 4px; border: 1px solid #ccc;">
                    <option value="3">3 days</option>
                    <option value="4">4 days</option>
                    <option value="5" selected>5 days</option>
                    <option value="6">6 days</option>
                    <option value="7">7 days</option>
                </select>
            </div>
            
            <div id="durationEstimate" style="margin-top: 20px; font-weight: bold; color: var(--primary-color);">Estimated completion: ~3.0 months</div>
            
            <button id="generateRoadmapBtn" class="btn-primary" style="margin-top: 20px; width: 100%; padding: 15px; font-size: 1.1rem;">Generate My Roadmap</button>
        </div>
    </div>

    <script src="../JS/api.js"></script>
    <script src="../JS/router.js"></script>
    <script src="../JS/result.js"></script>
</body>
</html>
`);

write('JS/roadmap.js', `
// roadmap.js - API-driven roadmap
let roadmapData = null;

document.addEventListener('DOMContentLoaded', () => {
  initRoadmap();
  
  document.getElementById('closeDetailBtn')?.addEventListener('click', () => {
    document.getElementById('topicDetailPanel').classList.remove('open');
  });
});

async function initRoadmap() {
  try {
    const data = await api.get('/v1/roadmap/current');
    roadmapData = data;
    renderRoadmap(data);
  } catch (err) {
    console.error(err);
    // window.location.href = 'result.html';
  }
}

function renderRoadmap(roadmap) {
  if (!roadmap || !roadmap.topics) return;
  
  const container = document.getElementById('roadmapContainer');
  container.innerHTML = '';
  
  // Group by skill domain (using a simple domain tracking)
  let currentDomain = null;
  
  const sortedTopics = roadmap.topics.sort((a, b) => a.sequenceOrder - b.sequenceOrder);
  
  sortedTopics.forEach(rt => {
    const topic = rt.topic;
    
    // Assuming skillDomain is available or we just list them
    const domainName = topic.skillDomain ? topic.skillDomain.name : 'General';
    
    if (domainName !== currentDomain) {
      currentDomain = domainName;
      const domainHeader = document.createElement('h2');
      domainHeader.className = 'domain-header';
      domainHeader.textContent = currentDomain;
      container.appendChild(domainHeader);
    }
    
    const card = document.createElement('div');
    card.className = \`roadmap-card \${rt.status.toLowerCase()}\`;
    
    let icon = '🔒';
    if (rt.status === 'MASTERED') icon = '✓';
    else if (rt.status === 'IN_PROGRESS') icon = '→';
    else if (rt.status === 'ASSESSMENT_READY') icon = '⚡';
    
    card.innerHTML = \`
      <div class="status-icon">\${icon}</div>
      <div class="topic-info">
        <h3>\${topic.name}</h3>
        <p>\${rt.progressPct}% completed</p>
      </div>
    \`;
    
    if (rt.status !== 'LOCKED') {
      card.style.cursor = 'pointer';
      card.onclick = () => showTopicDetail(rt);
    }
    
    container.appendChild(card);
  });
}

function showTopicDetail(rt) {
  const panel = document.getElementById('topicDetailPanel');
  panel.classList.add('open');
  
  document.getElementById('detailTopicName').textContent = rt.topic.name;
  document.getElementById('detailStatus').textContent = rt.status;
  document.getElementById('detailProgress').textContent = \`\${rt.progressPct}% Completed\`;
  
  const actionBtn = document.getElementById('detailActionBtn');
  actionBtn.onclick = null;
  
  if (rt.status === 'MASTERED') {
    actionBtn.textContent = 'Review Topic';
    actionBtn.onclick = () => window.location.href = \`learning.html?topicId=\${rt.topicId}\`;
  } else if (rt.status === 'ASSESSMENT_READY') {
    actionBtn.textContent = 'Take Mastery Exam';
    actionBtn.onclick = () => startMasteryExam(rt.id);
  } else {
    actionBtn.textContent = 'Continue Learning';
    actionBtn.onclick = () => window.location.href = \`learning.html?topicId=\${rt.topicId}\`;
  }
}

async function startMasteryExam(roadmapTopicId) {
  try {
    const data = await api.post('/v1/exam/mastery/start', { roadmapTopicId });
    sessionStorage.setItem('nb_exam_id', data.examId);
    window.location.href = 'assessment.html?mode=mastery';
  } catch (err) {
    alert('Failed to start mastery exam.');
  }
}
`);

write('CSS/roadmap.css', fs.readFileSync(path.join(__dirname, 'CSS/roadmap.css'), 'utf8') + `
.roadmap-container { max-width: 800px; margin: 0 auto; padding: 20px; }
.domain-header { margin-top: 30px; margin-bottom: 15px; color: var(--primary-color); border-bottom: 2px solid #eee; padding-bottom: 5px; }
.roadmap-card { display: flex; align-items: center; background: white; padding: 15px; border-radius: 8px; margin-bottom: 10px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); border-left: 4px solid #ccc; }
.roadmap-card.mastered { border-left-color: var(--success-color); }
.roadmap-card.in_progress { border-left-color: var(--primary-color); }
.roadmap-card.assessment_ready { border-left-color: var(--warning-color); }
.status-icon { font-size: 1.5rem; margin-right: 15px; width: 30px; text-align: center; }
.topic-info h3 { margin: 0 0 5px 0; font-size: 1.1rem; }
.topic-info p { margin: 0; color: #666; font-size: 0.9rem; }

.detail-panel { position: fixed; right: -400px; top: 0; width: 400px; max-width: 100%; height: 100vh; background: white; box-shadow: -2px 0 10px rgba(0,0,0,0.1); transition: right 0.3s; padding: 20px; z-index: 100; overflow-y: auto; }
.detail-panel.open { right: 0; }
.close-btn { background: none; border: none; font-size: 1.5rem; cursor: pointer; float: right; }
`);

write('Frontend/roadmap.html', `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>NextBracket - Roadmap</title>
    <link rel="icon" type="image/x-icon" href="../images/NB.jpeg">
    <link rel="stylesheet" href="../CSS/common.css">
    <link rel="stylesheet" href="../CSS/roadmap.css">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css">
</head>
<body>
    <div class="logo" style="padding: 20px;">
        <img src="../images/logo_transparent.png" alt="NextBracket Logo" width="40">
        <div class="brand-name"><span>Next</span><span>Bracket</span></div>
        <a href="dashboard.html" style="margin-left: auto; text-decoration: none; color: var(--primary-color); font-weight: bold;">Back to Dashboard</a>
    </div>

    <div class="roadmap-container">
        <h1 style="text-align: center;">Your Learning Path</h1>
        <div id="roadmapContainer">
            <!-- Dynamically rendered -->
        </div>
    </div>

    <div id="topicDetailPanel" class="detail-panel">
        <button id="closeDetailBtn" class="close-btn">&times;</button>
        <h2 id="detailTopicName" style="margin-top: 30px;">Topic Name</h2>
        <p>Status: <strong id="detailStatus">Status</strong></p>
        <p id="detailProgress">0% Completed</p>
        
        <button id="detailActionBtn" class="btn-primary" style="margin-top: 20px; width: 100%;">Action</button>
    </div>

    <script src="../JS/api.js"></script>
    <script src="../JS/router.js"></script>
    <script src="../JS/roadmap.js"></script>
</body>
</html>
`);
