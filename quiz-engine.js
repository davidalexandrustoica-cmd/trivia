// quiz-engine.js
const QuizEngine = {
  questions: [],
  currentIndex: 0,
  score: 0,
  correctCount: 0,
  timePerQuestion: 8000, // 8 secunde (anti-trișat Google)
  timerInterval: null,
  questionStartTime: 0,
  onCompleteCallback: null,
  locked: false,

  start(questions, modeLabel, onComplete) {
    this.questions = questions;
    this.currentIndex = 0;
    this.score = 0;
    this.correctCount = 0;
    this.onCompleteCallback = onComplete;

    document.getElementById('quiz-mode-label').textContent = modeLabel;
    document.getElementById('quiz-score-live').textContent = '0 pts';
    showScreen('quiz-screen');
    this.renderQuestion();
  },

  renderQuestion() {
    this.locked = false;
    const q = this.questions[this.currentIndex];
    document.getElementById('quiz-progress').textContent = `${this.currentIndex + 1} / ${this.questions.length}`;
    document.getElementById('question-category').textContent = q.category.toUpperCase();
    document.getElementById('question-text').textContent = q.question_text;

    const optionsContainer = document.getElementById('options-container');
    optionsContainer.innerHTML = '';

    q.options.forEach((optText, idx) => {
      const btn = document.createElement('button');
      btn.className = 'option-btn';
      btn.textContent = optText;
      btn.onclick = () => this.handleAnswer(idx, btn);
      optionsContainer.appendChild(btn);
    });

    this.startTimer();
  },

  startTimer() {
    clearInterval(this.timerInterval);
    const timerBar = document.getElementById('timer-bar');
    timerBar.style.width = '100%';
    timerBar.style.backgroundColor = 'var(--primary)';
    this.questionStartTime = Date.now();

    this.timerInterval = setInterval(() => {
      const elapsed = Date.now() - this.questionStartTime;
      const remaining = Math.max(0, this.timePerQuestion - elapsed);
      const pct = (remaining / this.timePerQuestion) * 100;

      timerBar.style.width = `${pct}%`;
      if (pct < 35) timerBar.style.backgroundColor = 'var(--danger)';
      else if (pct < 65) timerBar.style.backgroundColor = 'var(--warning)';

      if (remaining <= 0) {
        clearInterval(this.timerInterval);
        this.handleTimeout();
      }
    }, 50);
  },

  handleAnswer(selectedIndex, btnElement) {
    if (this.locked) return;
    this.locked = true;
    clearInterval(this.timerInterval);

    const q = this.questions[this.currentIndex];
    const allBtns = document.querySelectorAll('.option-btn');
    allBtns.forEach(b => (b.disabled = true));

    if (selectedIndex === q.correct_index) {
      btnElement.classList.add('correct');
      const elapsed = Date.now() - this.questionStartTime;
      const speedBonus = Math.max(0, Math.round(((this.timePerQuestion - elapsed) / this.timePerQuestion) * 50));
      const earned = 50 + speedBonus; // Maxim 100p pe întrebare
      this.score += earned;
      this.correctCount++;
      document.getElementById('quiz-score-live').textContent = `${this.score} pts`;
      if (navigator.vibrate) navigator.vibrate(25);
    } else {
      btnElement.classList.add('wrong');
      allBtns[q.correct_index].classList.add('correct');
      if (navigator.vibrate) navigator.vibrate([40, 40, 40]);
    }

    setTimeout(() => this.nextStep(), 950);
  },

  handleTimeout() {
    if (this.locked) return;
    this.locked = true;
    const q = this.questions[this.currentIndex];
    const allBtns = document.querySelectorAll('.option-btn');
    allBtns.forEach(b => (b.disabled = true));
    allBtns[q.correct_index].classList.add('correct');

    setTimeout(() => this.nextStep(), 950);
  },

  nextStep() {
    this.currentIndex++;
    if (this.currentIndex < this.questions.length) {
      this.renderQuestion();
    } else {
      if (this.onCompleteCallback) {
        this.onCompleteCallback({
          score: this.score,
          correctCount: this.correctCount,
          total: this.questions.length
        });
      }
    }
  }
};