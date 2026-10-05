/* ===========================================================
   NextBracket — Learning & Quiz Logic
   =========================================================== */

/* ── State ── */
let currentTopicId = new URLSearchParams(window.location.search).get('topicId');
let topicData = null;
let currentMode = 'learn'; // learn, practice, quiz, notes
let notesContent = '';
let remediationState = { failedExamId: null, plan: null };

/* Quiz State */
let examData = null;
let currentQuestionIndex = 0;
let answers = {};
let examResult = null;
let quizKind = 'QUICK_CHECK';
let questionStartedAt = Date.now();

/* ── DOM Elements ── */
const sidebarTopicName = document.getElementById('sidebarTopicName');
const circlePercentText = document.getElementById('circlePercentText');
const sidebarProgressFill = document.getElementById('sidebarProgressFill');

const navLearn    = document.getElementById('navLearn');
const navPractice = document.getElementById('navPractice');
const navQuiz     = document.getElementById('navQuiz');
const navNotes    = document.getElementById('navNotes');

const learnPanel    = document.getElementById('learnPanel');
const practicePanel = document.getElementById('practicePanel');
const quizPanel     = document.getElementById('quizPanel');
const notesPanel    = document.getElementById('notesPanel');

/* ── Sidebar ── */
const sidebar = document.getElementById('sidebar');
const mobileMenuBtn = document.getElementById('mobileMenuBtn');
const sidebarOverlay = document.getElementById('sidebarOverlay');
mobileMenuBtn?.addEventListener('click', () => { sidebar.classList.add('open'); sidebarOverlay?.classList.add('active'); });
sidebarOverlay?.addEventListener('click', () => { sidebar.classList.remove('open'); sidebarOverlay?.classList.remove('active'); });

/* ── Toast ── */
function showToast(msg, type = 'info') {
  const c = document.getElementById('toastContainer');
  if (!c) return;
  const t = document.createElement('div');
  t.className = `toast toast-${type}`;
  const icon = document.createElement('span');
  icon.textContent = type === 'success' ? '✅' : type === 'error' ? '❌' : 'ℹ️';
  const text = document.createElement('span');
  text.textContent = msg;
  t.append(icon, text);
  c.appendChild(t);
  setTimeout(() => t.remove(), 4000);
}

/* ── Navigation ── */
[navLearn, navPractice, navQuiz, navNotes].forEach(btn => {
  btn?.addEventListener('click', () => {
    if (btn === navQuiz) quizKind = 'QUICK_CHECK';
    switchMode(btn.dataset.mode);
  });
});

function switchMode(mode) {
  currentMode = mode;
  
  [navLearn, navPractice, navQuiz, navNotes].forEach(b => b.classList.remove('active'));
  document.getElementById(`nav${mode.charAt(0).toUpperCase() + mode.slice(1)}`).classList.add('active');
  
  [learnPanel, practicePanel, quizPanel, notesPanel].forEach(p => p.style.display = 'none');
  document.getElementById(`${mode}Panel`).style.display = 'block';
  
  if (mode === 'quiz' && (!examData || examResult)) {
    loadQuiz(quizKind);
  }
}

/* ── Load Topic Data ── */
async function loadTopic() {
  if (!currentTopicId) {
    showToast('No topic selected.', 'error');
    return;
  }
  
  try {
    const data = await api.get(`/v1/learning/topic/${currentTopicId}`);
    topicData = data;
    remediationState = await api.get(`/v1/remediation/topic/${currentTopicId}/latest`);
    
    sidebarTopicName.textContent = data.name || 'Unknown Topic';
    document.getElementById('learnTitle').textContent = `Learn: ${data.name || ''}`;
    document.getElementById('practiceTitle').textContent = `Practice: ${data.name || ''}`;
    document.getElementById('notesTopicName').textContent = data.name || '';
    
    const pct = data.progressPct || 0;
    circlePercentText.textContent = `${pct}%`;
    sidebarProgressFill.style.width = `${pct}%`;
    const masteryButton = document.getElementById('startMasteryBtn');
    const remediationComplete = !remediationState.failedExamId
      || remediationState.plan?.status === 'COMPLETED';
    masteryButton.disabled = !data.masteryReady || !remediationComplete;
    document.getElementById('masteryReadiness').textContent = !data.masteryReady
      ? 'Complete the scheduled learning, practice, and quick-check tasks first.'
      : remediationComplete
        ? 'Learning and practice are complete. You can now demonstrate mastery.'
        : 'Complete your targeted remediation plan before retrying mastery.';
    
    renderLearn(data);
    renderPractice(data);
    renderRemediation(remediationState.plan);
    
    // Load notes
    try {
      const notesRes = await api.get(`/v1/learning/topic/${currentTopicId}/notes`);
      notesContent = (notesRes && notesRes.length > 0) ? notesRes[0].body : '';
      document.getElementById('notesArea').value = notesContent;
    } catch (error) {
      showToast(error?.message || 'Could not load saved notes.', 'error');
    }
    
  } catch (err) {
    showToast(err?.message || 'Failed to load topic.', 'error');
  }
}

function renderLearn(data) {
  const card = document.getElementById('learnCard');
  const theoryTasks = data.learningTasks?.filter(t => t.type === 'LEARN') || [];
  const resources = (data.learningResources?.length
    ? data.learningResources
    : theoryTasks.map(t => t.learningResource).filter(Boolean))
    .filter(resource => {
      try {
        const protocol = new URL(resource.url).protocol;
        return protocol === 'https:' || protocol === 'http:';
      } catch {
        return false;
      }
    })
    .slice(0, 2);
  
  if (resources.length === 0) {
    const message = document.createElement('p');
    message.className = 'empty-state';
    message.textContent = 'No verified learning resources are available yet.';
    card.replaceChildren(message);
    return;
  }

  const resourceList = document.createElement('div');
  resourceList.style.cssText = 'display:flex;flex-direction:column;gap:16px;';
  resources.forEach(resource => {
    const item = document.createElement('article');
    item.style.cssText = 'padding:16px;border:1px solid var(--border-color);border-radius:var(--radius-sm);';
    const title = document.createElement('h3');
    title.style.cssText = 'font-size:16px;margin-bottom:8px;';
    title.textContent = resource.title;
    const details = document.createElement('p');
    details.style.cssText = 'font-size:14px;color:var(--text-muted);margin-bottom:12px;';
    details.textContent = `${resource.provider || 'Verified resource'} · ~${resource.estimatedMinutes || '—'} min`;
    const link = document.createElement('a');
    link.href = resource.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.className = 'btn btn-secondary btn-sm';
    link.textContent = 'Open Resource';
    item.append(title, details, link);
    resourceList.append(item);
  });
  card.replaceChildren(resourceList);
}

function renderPractice(data) {
  const card = document.getElementById('practiceCard');
  const practiceTasks = data.learningTasks?.filter(t => t.type === 'PRACTICE') || [];
  
  if (practiceTasks.length === 0) {
    card.innerHTML = `<div class="empty-state"><div class="empty-state-icon">💻</div><p>No practice exercises available yet.</p></div>`;
    return;
  }

  const practiceList = document.createElement('div');
  practiceList.style.cssText = 'display:flex;flex-direction:column;gap:16px;';
  practiceTasks.forEach(task => {
    const item = document.createElement('article');
    item.style.cssText = 'padding:16px;border:1px solid var(--border-color);border-radius:var(--radius-sm);';
    const title = document.createElement('h3');
    title.style.cssText = 'font-size:16px;margin-bottom:8px;';
    title.textContent = task.title;
    item.append(title);
    if (task.completed) {
      const status = document.createElement('span');
      status.style.cssText = 'color:var(--green);font-weight:600;';
      status.textContent = 'Completed';
      item.append(status);
    } else if (task.dailyPlanTaskId) {
      const button = document.createElement('button');
      button.className = 'btn btn-outline btn-sm';
      button.textContent = 'Mark Practice Complete';
      button.addEventListener('click', () => completeLearningTask(task.dailyPlanTaskId));
      item.append(button);
    } else {
      const status = document.createElement('span');
      status.style.cssText = 'color:var(--text-muted);font-size:14px;';
      status.textContent = 'Scheduled for a future learning plan.';
      item.append(status);
    }
    practiceList.append(item);
  });
  card.replaceChildren(practiceList);
}

async function completeLearningTask(dailyPlanTaskId) {
  try {
    const result = await api.patch(`/v1/daily-plan/tasks/${dailyPlanTaskId}/complete`, {});
    showToast(result.message || 'Task completed.', 'success');
    await loadTopic();
  } catch (error) {
    showToast(error?.message || 'Could not complete this task.', 'error');
  }
}

/* ── Notes ── */
document.getElementById('saveNotesBtn')?.addEventListener('click', async () => {
  const btn = document.getElementById('saveNotesBtn');
  const content = document.getElementById('notesArea').value;
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving...';
  try {
    await api.post(`/v1/learning/topic/${currentTopicId}/notes`, { body: content });
    showToast('Notes saved successfully!', 'success');
  } catch (error) {
    showToast(error?.message || 'Failed to save notes.', 'error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Save Notes';
  }
});

/* ── Quiz Logic ── */
async function loadQuiz(kind = quizKind) {
  quizKind = kind;
  if (kind === 'TOPIC_MASTERY' && !topicData?.masteryReady) {
    document.getElementById('questionText').textContent = 'Complete all learning and practice tasks before starting mastery assessment.';
    return;
  }
  examData = null;
  examResult = null;
  answers = {};
  currentQuestionIndex = 0;
  resetQuizCard();
  document.getElementById('quizTitle').textContent = kind === 'QUICK_CHECK'
    ? 'Quick Check'
    : 'Mastery Assessment';
  document.querySelector('.quiz-main .header-subtext').textContent = kind === 'QUICK_CHECK'
    ? 'Check your understanding. This does not determine topic mastery.'
    : 'Demonstrate competency to master this topic and unlock eligible next topics.';
  document.getElementById('quizHelpText').textContent = kind === 'QUICK_CHECK'
    ? 'A quick check helps you decide what to review. Mastery is assessed separately.'
    : `Passing score: ${topicData.masteryThresholdPct}%. This threshold is configured for this topic.`;
  document.querySelector('.quiz-nav-buttons').style.display = 'flex';
  document.getElementById('retryBtn').style.display = 'none';
  document.getElementById('questionText').textContent = 'Loading questions…';
  try {
    examData = kind === 'QUICK_CHECK'
      ? await api.post('/v1/exam/quick-check/start', { topicId: currentTopicId })
      : await api.post('/v1/exam/mastery/start', { topicId: currentTopicId });
    renderQuestion();
  } catch (err) {
    examData = null;
    document.getElementById('questionText').textContent = err?.message || 'Could not load questions.';
    showToast('Assessment failed to start.', 'error');
  }
}

function resetQuizCard() {
  document.querySelector('.question-card').innerHTML = `
    <div class="quiz-progress-meta">
      <span id="questionCounter" style="font-weight:700;color:var(--primary);">Loading…</span>
      <span id="questionPercent">0%</span>
    </div>
    <div class="progress-track" style="margin-bottom:24px;">
      <div class="progress-fill" id="linearProgressFill" style="width:0%"></div>
    </div>
    <h2 class="question-text" id="questionText"></h2>
    <div class="options-list" id="optionsList"></div>
  `;
  document.querySelector('.score-circle').className = 'score-circle';
  document.getElementById('scoreBig').textContent = '--%';
  document.getElementById('scoreStatus').textContent = 'Not attempted';
  document.getElementById('scoreStatus').style.color = 'var(--text-dark)';
}

function renderQuestion() {
  if (!examData || !examData.questions) return;
  const q = examData.questions[currentQuestionIndex];
  questionStartedAt = Date.now();
  
  document.getElementById('questionCounter').textContent = `Question ${currentQuestionIndex + 1} of ${examData.questions.length}`;
  const pct = Math.round((currentQuestionIndex / examData.questions.length) * 100);
  document.getElementById('questionPercent').textContent = `${pct}%`;
  document.getElementById('linearProgressFill').style.width = `${pct}%`;
  
  document.getElementById('questionText').textContent = q.questionText;
  
  const optionsList = document.getElementById('optionsList');
  optionsList.innerHTML = '';
  
  const savedAnswer = answers[q.id];
  document.getElementById('nextBtn').disabled = !savedAnswer;
  
  Object.entries(q.options).forEach(([key, val]) => {
    const btn = document.createElement('button');
    btn.className = `option-btn ${savedAnswer === key ? 'selected' : ''}`;
    const letter = document.createElement('div');
    letter.className = 'option-letter';
    letter.textContent = key;
    const value = document.createElement('div');
    value.textContent = val;
    btn.append(letter, value);
    btn.onclick = () => selectOption(q.id, key);
    optionsList.appendChild(btn);
  });
  
  document.getElementById('prevBtn').disabled = currentQuestionIndex === 0;
  
  const nextBtn = document.getElementById('nextBtn');
  if (currentQuestionIndex === examData.questions.length - 1) {
    nextBtn.textContent = 'Submit Assessment';
    nextBtn.className = 'btn btn-primary';
  } else {
    nextBtn.textContent = 'Next Question';
    nextBtn.className = 'btn btn-secondary';
  }
}

async function selectOption(questionId, optionKey) {
  const buttons = [...document.querySelectorAll('.option-btn')];
  const nextButton = document.getElementById('nextBtn');
  buttons.forEach(button => { button.disabled = true; });
  nextButton.disabled = true;
  try {
    await api.post(`/v1/exam/${examData.examId}/answer`, {
      questionId,
      selectedOption: optionKey,
      timeTakenSec: Math.min(3600, Math.floor((Date.now() - questionStartedAt) / 1000)),
    });
    answers[questionId] = optionKey;
    buttons.forEach(button => button.classList.remove('selected'));
    document.querySelectorAll('.option-btn').forEach(button => {
      if (button.querySelector('.option-letter')?.textContent === optionKey) {
        button.classList.add('selected');
      }
    });
    nextButton.disabled = false;
  } catch (error) {
    showToast(error?.message || 'Your answer could not be saved. Please try again.', 'error');
  } finally {
    buttons.forEach(button => { button.disabled = false; });
  }
}

document.getElementById('prevBtn')?.addEventListener('click', () => {
  if (currentQuestionIndex > 0) {
    currentQuestionIndex--;
    renderQuestion();
  }
});

document.getElementById('nextBtn')?.addEventListener('click', async () => {
  const q = examData.questions[currentQuestionIndex];
  if (!answers[q.id]) {
    showToast('Please select an answer.', 'error');
    return;
  }
  
  if (currentQuestionIndex < examData.questions.length - 1) {
    currentQuestionIndex++;
    renderQuestion();
  } else {
    await submitQuiz();
  }
});

async function submitQuiz() {
  const btn = document.getElementById('nextBtn');
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Submitting...';
  
  try {
    examResult = await api.post(`/v1/exam/${examData.examId}/complete`, {});
    document.getElementById('linearProgressFill').style.width = `100%`;
    renderQuizResult();
    if (quizKind === 'QUICK_CHECK') await loadTopic();
  } catch (err) {
    showToast(err?.message || 'Failed to submit assessment.', 'error');
    btn.disabled = false;
    btn.textContent = 'Submit Assessment';
  }
}

function renderQuizResult() {
  const qCard = document.querySelector('.question-card');
  const score = Math.round(examResult.overallScore || 0);
  const isMastery = quizKind === 'TOPIC_MASTERY';
  const passed = isMastery && examResult.status === 'PASSED';

  qCard.innerHTML = `
    <div style="text-align:center; padding: 40px 20px;">
      <div style="font-size:64px; margin-bottom:16px;">${passed ? '🎉' : '📚'}</div>
      <h2 style="font-size:24px;margin-bottom:8px;">${isMastery ? 'Mastery Assessment' : 'Quick Check'} complete</h2>
      <p style="color:var(--text-muted);margin-bottom:24px;">You scored ${score}%. ${isMastery
        ? (passed ? 'You have mastered this topic!' : 'Review the targeted areas before retrying.')
        : 'This is a knowledge check only; topic mastery and progression are decided separately.'}</p>
      ${passed
        ? `<a href="roadmap.html" class="btn btn-primary"><i class="fa-solid fa-map"></i> Return to Roadmap</a>`
        : isMastery
          ? '<button type="button" class="btn btn-primary" id="createRemediationBtn">Start targeted remediation</button>'
          : ''}
    </div>
  `;
  document.getElementById('createRemediationBtn')?.addEventListener('click', createRemediationPlan);
  document.querySelector('.quiz-nav-buttons').style.display = 'none';
  
  const circle = document.querySelector('.score-circle');
  circle.className = `score-circle ${passed ? 'success' : 'fail'}`;
  document.getElementById('scoreBig').textContent = `${score}%`;
  
  const statusEl = document.getElementById('scoreStatus');
  statusEl.textContent = isMastery
    ? (passed ? 'Passed - Mastered!' : 'Needs Review')
    : 'Quick check complete';
  statusEl.style.color = passed ? 'var(--green)' : 'var(--text-dark)';
}

function renderRemediation(plan) {
  const card = document.getElementById('remediationCard');
  card.replaceChildren();
  card.style.display = plan ? 'block' : 'none';
  if (!plan) return;

  const heading = document.createElement('h2');
  heading.textContent = `Targeted review: ${plan.topic.name}`;
  const description = document.createElement('p');
  description.className = 'header-subtext';
  description.textContent = plan.status === 'COMPLETED'
    ? 'Remediation complete. You can retry the mastery assessment.'
    : 'Complete these focused review and practice steps before retrying.';
  const list = document.createElement('ol');
  for (const task of plan.tasks) {
    const item = document.createElement('li');
    item.style.margin = '12px 0';
    const title = document.createElement('span');
    title.textContent = `${task.title} (${task.estimatedMinutes} min)`;
    item.append(title);
    if (task.resource?.url) {
      try {
        const url = new URL(task.resource.url);
        if (url.protocol === 'https:' || url.protocol === 'http:') {
          const link = document.createElement('a');
          link.href = url.href;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.textContent = ` — Open ${task.resource.provider || 'resource'}`;
          item.append(link);
        }
      } catch {
        // Invalid curated resource URLs are not rendered as links.
      }
    }
    if (task.completedAt) {
      const completed = document.createElement('span');
      completed.textContent = ' — Complete';
      completed.setAttribute('aria-label', 'Task complete');
      item.append(completed);
    } else {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn btn-secondary';
      button.textContent = 'Mark review complete';
      button.addEventListener('click', () => completeRemediationTask(task.id));
      item.append(document.createTextNode(' '), button);
    }
    list.append(item);
  }
  card.append(heading, description, list);
}

async function createRemediationPlan() {
  const button = document.getElementById('createRemediationBtn');
  if (!examResult?.examId || !button) return;
  button.disabled = true;
  try {
    const result = await api.post(`/v1/remediation/plan/${examResult.examId}`, {});
    remediationState = { failedExamId: examResult.examId, plan: result };
    renderRemediation(result);
    switchMode('practice');
  } catch (err) {
    showToast(err?.message || 'Could not create remediation plan.', 'error');
    button.disabled = false;
  }
}

async function completeRemediationTask(taskId) {
  try {
    const plan = await api.post(`/v1/remediation/task/${taskId}/complete`, {});
    remediationState = { ...remediationState, plan };
    renderRemediation(plan);
    await loadTopic();
    showToast(plan.status === 'COMPLETED' ? 'Remediation complete. You can retry mastery.' : 'Review step recorded.', 'success');
  } catch (err) {
    showToast(err?.message || 'Could not update remediation progress.', 'error');
  }

  document.getElementById('retryBtn').style.display = 'block';
}

document.getElementById('retryBtn')?.addEventListener('click', () => {
  loadQuiz(quizKind);
});

document.getElementById('startMasteryBtn')?.addEventListener('click', () => {
  quizKind = 'TOPIC_MASTERY';
  switchMode('quiz');
});

/* ── Init ── */
document.addEventListener('DOMContentLoaded', () => {
  if (!currentTopicId) {
    showToast('No topic specified. Redirecting...', 'error');
    setTimeout(() => window.location.href = 'roadmap.html', 1500);
    return;
  }
  loadTopic();
});
