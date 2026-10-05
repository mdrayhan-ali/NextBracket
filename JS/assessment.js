// assessment.js - API-driven assessment
let examId = null;
let questions = [];
let currentIndex = 0;
let answers = {};
let startTime = Date.now();
let examKind = 'DIAGNOSTIC';

document.addEventListener('DOMContentLoaded', () => {
  initAssessment();
});

async function initAssessment() {
  const finalRequested = new URLSearchParams(window.location.search).get('kind') === 'final'
    || sessionStorage.getItem('nb_exam_kind') === 'FINAL_GOAL';
  examKind = finalRequested ? 'FINAL_GOAL' : 'DIAGNOSTIC';
  examId = sessionStorage.getItem('nb_exam_id');
  if (finalRequested) {
    const storedQuestions = sessionStorage.getItem('nb_exam_questions');
    if (
      !examId
      || examId === 'undefined'
      || sessionStorage.getItem('nb_exam_kind') !== 'FINAL_GOAL'
      || !storedQuestions
    ) {
      try {
        const exam = await api.post('/v1/exam/final/start', {});
        examId = exam.examId;
        questions = exam.questions;
        sessionStorage.setItem('nb_exam_id', examId);
        sessionStorage.setItem('nb_exam_kind', 'FINAL_GOAL');
      } catch (error) {
        alert(error?.message || 'The final assessment is not available yet.');
        window.location.href = 'certificate.html';
        return;
      }
    } else {
      questions = JSON.parse(storedQuestions);
    }
  } else if (!examId || examId === "undefined") {
    const roleId = sessionStorage.getItem('nb_target_role_id');
    if (!roleId) { window.location.href = 'goal.html'; return; }
    try {
      const data = await api.post('/v1/exam/diagnostic/start', { targetRoleId: roleId });
      examId = data.examId;
      questions = data.questions;
      sessionStorage.setItem('nb_exam_id', examId);
      sessionStorage.setItem('nb_exam_kind', 'DIAGNOSTIC');
    } catch (err) {
      alert('Failed to load assessment. Please go back and try again.');
      window.location.href = 'goal.html';
      return;
    }
  } else {
    try {
      const result = await api.get(`/v1/exam/${examId}/result`);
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
    document.getElementById('optionsContainer').innerHTML = '<button onclick="window.location.href=\'goal.html\'" class="btn-primary">Go Back</button>';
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
  document.getElementById('questionNumber').textContent = `Question ${index + 1} of ${questions.length}`;
  document.getElementById('questionText').textContent = q.questionText;
  
  const optionsContainer = document.getElementById('optionsContainer');
  optionsContainer.innerHTML = '';
  
  const optionsObj = typeof q.options === 'string' ? JSON.parse(q.options) : q.options;
  
  Object.entries(optionsObj).forEach(([key, text]) => {
    const btn = document.createElement('button');
    btn.className = 'option-btn' + (answers[q.id] === key ? ' selected' : '');
    const optionKey = document.createElement('span');
    optionKey.className = 'option-key';
    optionKey.textContent = key;
    const optionText = document.createElement('span');
    optionText.textContent = text;
    btn.append(optionKey, optionText);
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

async function selectOption(qId, key, btnElement) {
  const timeTakenSec = Math.round((Date.now() - startTime) / 1000);
  const buttons = [...document.querySelectorAll('.option-btn')];
  buttons.forEach(button => { button.disabled = true; });
  try {
    await api.post(`/v1/exam/${examId}/answer`, {
      questionId: qId,
      selectedOption: key,
      timeTakenSec: Math.min(3600, Math.max(0, timeTakenSec)),
    });
    answers[qId] = key;
    buttons.forEach(button => button.classList.remove('selected'));
    btnElement.classList.add('selected');
    updateSidebar();
  } catch (error) {
    alert(`Your answer could not be saved. Please try again. ${error?.message || ''}`);
  } finally {
    buttons.forEach(button => { button.disabled = false; });
  }
}

function updateProgress() {
  const answeredCount = Object.keys(answers).length;
  const pct = (answeredCount / questions.length) * 100;
  const pb = document.getElementById('progressBar');
  if (pb) pb.style.width = `${pct}%`;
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
    const result = await api.post(`/v1/exam/${examId}/complete`, {});
    if (examKind === 'FINAL_GOAL') {
      sessionStorage.removeItem('nb_exam_id');
      sessionStorage.removeItem('nb_exam_questions');
      sessionStorage.removeItem('nb_exam_kind');
      window.location.href = `certificate.html?finalResult=${encodeURIComponent(result.status)}`;
      return;
    }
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
