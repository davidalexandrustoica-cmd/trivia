// quiz-engine.js — Fast 8-second anti-cheat trivia engine
let qeQuestions = [];
let qeCurrentIndex = 0;
let qeScore = 0;
let qeTimerInterval = null;
let qeTimeLeft = 8.0;
let qeAnswered = false;
let qeOnComplete = null;

function startQuizEngine(questions, onCompleteCallback) {
  qeQuestions = questions;
  qeCurrentIndex = 0;
  qeScore = 0;
  qeOnComplete = onCompleteCallback;

  document.getElementById('live-score').textContent = '0 pts';
  renderCurrentQuestion();
}

function renderCurrentQuestion() {
  clearInterval(qeTimerInterval);
  qeAnswered = false;

  if (qeCurrentIndex >= qeQuestions.length) {
    if (typeof qeOnComplete === 'function') {
      qeOnComplete(qeScore);
    }
    return;
  }

  const q = qeQuestions[qeCurrentIndex];
  document.getElementById('question-counter').textContent = `${qeCurrentIndex + 1} / ${qeQuestions.length}`;
  document.getElementById('question-category').textContent = (q.category || 'GENERAL').toUpperCase();
  document.getElementById('question-text').textContent = q.question_text || q.question || 'Missing question text';

  const optionsContainer = document.getElementById('options-container');
  optionsContainer.innerHTML = '';

  let opts = q.options;
  if (typeof opts === 'string') {
    try { opts = JSON.parse(opts); } catch (e) { opts = []; }
  }

  opts.forEach((optText, idx) => {
    const btn = document.createElement('button');
    btn.className = 'option-btn';
    btn.textContent = optText;
    btn.onclick = () => handleOptionSelect(idx, btn);
    optionsContainer.appendChild(btn);
  });

  // Start 8-second countdown
  qeTimeLeft = 8.0;
  const timerBar = document.getElementById('timer-bar');
  timerBar.style.width = '100%';

  qeTimerInterval = setInterval(() => {
    qeTimeLeft -= 0.1;
    const pct = Math.max(0, (qeTimeLeft / 8.0) * 100);
    timerBar.style.width = `${pct}%`;

    if (qeTimeLeft <= 0) {
      clearInterval(qeTimerInterval);
      if (!qeAnswered) {
        qeAnswered = true;
        revealCorrectAndNext(-1);
      }
    }
  }, 100);
}

function handleOptionSelect(selectedIndex, btnEl) {
  if (qeAnswered) return;
  qeAnswered = true;
  clearInterval(qeTimerInterval);

  const q = qeQuestions[qeCurrentIndex];
  const correctIdx = typeof q.correct_index === 'number' ? q.correct_index : q.correct_answer;

  if (selectedIndex === correctIdx) {
    // Up to 100 pts based on speed (min 20 pts if answered right before timeout)
    const speedBonus = Math.round((qeTimeLeft / 8.0) * 80);
    qeScore += 20 + Math.max(0, speedBonus);
    document.getElementById('live-score').textContent = `${qeScore} pts`;
    btnEl.classList.add('correct');
  } else {
    btnEl.classList.add('wrong');
  }

  revealCorrectAndNext(selectedIndex);
}

function revealCorrectAndNext(selectedIndex) {
  const q = qeQuestions[qeCurrentIndex];
  const correctIdx = typeof q.correct_index === 'number' ? q.correct_index : q.correct_answer;
  const buttons = document.querySelectorAll('#options-container .option-btn');

  buttons.forEach((b, i) => {
    b.disabled = true;
    if (i === correctIdx) {
      b.classList.add('correct');
    }
  });

  setTimeout(() => {
    qeCurrentIndex++;
    renderCurrentQuestion();
  }, 850);
}
