import { allQuestions, levels, questionsFor, units } from './questions.js';
import { paintHero, paintIcons } from './graphics.js';
import { createProgressReport, normalizeStudentCode } from './progress-report.js';
import { verifyStudentLogin } from './student-auth.js';

const main = document.querySelector('main');
const navigation = [
  ['home', 'home', '학습 홈'],
  ['units', 'book', '단원별 학습'],
  ['review', 'notes', '오답 노트'],
  ['history', 'chart', '학습 기록']
];
const guestStorageKey = 'math-step-progress-v1';
const sessionKey = 'math-school-student-session';
const emptyRecords = () => ({ best: {}, review: {}, attempts: [], answered: 0, correct: 0 });
let storageUnavailable = false;
let student = null;
let storageKey = guestStorageKey;
let records = readRecords(storageKey) ?? emptyRecords();
let semester = 'all';
let quiz = null;

function readRecords(key) {
  try {
    const stored = JSON.parse(localStorage.getItem(key));
    return stored ? { ...emptyRecords(), ...stored } : null;
  } catch {
    return null;
  }
}

function openStudentProfile(account, copyGuestRecords = false) {
  const key = `${guestStorageKey}/${account.id}`;
  const previous = readRecords(key);
  records = previous ?? (copyGuestRecords ? records : emptyRecords());
  student = account;
  storageKey = key;
  quiz = null;
  if (!previous && copyGuestRecords) save();
}

try {
  const session = sessionStorage.getItem(sessionKey);
  const savedStudent = await verifyStudentLogin(session);
  if (savedStudent) openStudentProfile(savedStudent);
  else if (session) sessionStorage.removeItem(sessionKey);
} catch {
  // Browser storage may be unavailable.
}

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(records));
  } catch {
    storageUnavailable = true;
  }
}

const icon = name => `<span class="icon" data-icon="${name}" aria-hidden="true"></span>`;
const keyFor = (unit, level) => `${unit.id}/${level}`;
const passed = (unit, level) => (records.best[keyFor(unit, level)] ?? 0) >= 4;
const unlocked = (unit, level) => level === 0 || passed(unit, level - 1);
const completed = unit => levels.filter((_, level) => passed(unit, level)).length;

function route() {
  const [page, id, rawLevel] = (location.hash.slice(1) || 'home').split('/');
  const unit = units.find(item => item.id === id);
  const level = /^[0-2]$/.test(rawLevel) ? Number(rawLevel) : -1;
  if (page === 'unit' && unit) return { page, unit };
  if (page === 'quiz' && unit && level >= 0) {
    return unlocked(unit, level) ? { page, unit, level } : { page: 'unit', unit };
  }
  if (['units', 'review', 'history', 'login'].includes(page)) return { page };
  return { page: 'home' };
}

function latestTarget() {
  const attempt = records.attempts[0];
  const previous = units.find(unit => unit.id === attempt?.unit);
  return [previous, ...units].find(unit => unit && completed(unit) < levels.length);
}

function statCards() {
  const unitCount = units.filter(unit => completed(unit) === levels.length).length;
  const accuracy = records.answered ? Math.round(records.correct / records.answered * 100) : 0;
  return `<div class="stats">
    <div class="stat"><span class="tile violet">${icon('layers')}</span><div><p>완료한 단원</p><strong>${unitCount}<span> / ${units.length}</span></strong></div></div>
    <div class="stat"><span class="tile green">${icon('book')}</span><div><p>푼 문제</p><strong>${records.answered}<span> 문제</span></strong></div></div>
    <div class="stat"><span class="tile orange">${icon('target')}</span><div><p>정답률</p><strong>${accuracy}<span>%</span></strong></div></div>
  </div>`;
}

function hero() {
  const unit = latestTarget();
  const target = unit ? `#unit/${unit.id}` : '#units';
  const label = records.attempts.length && unit ? '학습 이어하기' : unit ? '학습 시작하기' : '전체 단원 보기';
  return `<section class="hero">
    <div class="hero-art" aria-hidden="true">
      <canvas class="hero-graph" width="1200" height="612"></canvas>
      <span class="graph-formula">y = ax² + bx + c</span>
      <span class="graph-root">√</span>
    </div>
    <div class="hero-copy">
      <span class="hero-label"><span aria-hidden="true">✅</span> 120문제 검토 완료</span>
      <h1>이승찬의 <br><em>수학스쿨</em></h1>
      <p>중3 수학을 단원별로, 기초부터 심화까지 내 속도로 공부해요.</p>
      <a class="button primary" href="${target}">${label} ${icon('arrow')}</a>
    </div>
  </section>`;
}

function unitSymbol(unit) {
  return /^[a-z]+$/.test(unit.symbol) ? icon(unit.symbol) : `<span class="math-symbol ${unit.id}">${unit.symbol}</span>`;
}

function unitCard(unit) {
  const count = completed(unit);
  const progress = count ? `${count}/3 단계 완료` : records.attempts.some(item => item.unit === unit.id) ? '학습 중' : '학습 전';
  return `<a class="unit-card" href="#unit/${unit.id}" aria-label="${unit.title}, ${progress}">
    <div class="unit-card-top"><span class="tile ${unit.color}">${unitSymbol(unit)}</span><span class="term">${unit.term}학기</span></div>
    <h3>${unit.title}</h3>
    <p>${unit.description}</p>
    <div class="unit-progress">
      <span class="segments" aria-hidden="true">${levels.map((_, index) => `<i class="${index < count ? 'filled' : ''}"></i>`).join('')}</span>
      <span>${progress}</span>
      ${icon('chevron')}
    </div>
  </a>`;
}

function unitSection(isHome) {
  const visible = units.filter(unit => semester === 'all' || String(unit.term) === semester);
  const head = isHome ? 'h2' : 'h1';
  return `<section class="units-section ${isHome ? '' : 'standalone'}" aria-labelledby="unit-title">
    <div class="section-header">
      <div><${head} id="unit-title">단원별 학습</${head}><p>학습할 단원을 선택하고, 단계별 문제에 도전해 보세요.</p></div>
      <div class="filters" role="group" aria-label="학기 필터">
        ${[['all', '전체'], ['1', '1학기'], ['2', '2학기']].map(([value, label]) => `<button type="button" data-filter="${value}" aria-pressed="${semester === value}">${label}</button>`).join('')}
      </div>
    </div>
    <div class="unit-grid">${visible.map(unitCard).join('')}</div>
  </section>`;
}

function unitPage(unit) {
  return `<a class="back-link" href="#units">${icon('back')} 단원별 학습</a>
    <div class="page-heading unit-heading">
      <span class="tile ${unit.color}">${unitSymbol(unit)}</span>
      <div><span class="term">${unit.term}학기</span><h1>${unit.title}</h1><p>${unit.description}</p></div>
    </div>
    <section aria-labelledby="level-title">
      <div class="section-header"><div><h2 id="level-title">난이도 선택</h2><p>5문제 중 4문제 이상 맞히면 다음 단계가 열려요.</p></div></div>
      <div class="level-list">${levels.map((item, index) => {
        const open = unlocked(unit, index);
        const best = records.best[keyFor(unit, index)];
        return `<article class="level-card ${open ? '' : 'locked'}">
          <span class="tile ${['violet', 'green', 'orange'][index]}">${open ? index + 1 : icon('lock')}</span>
          <div><h3>${item.name}</h3><p>${item.description}</p><span class="level-meta">${open ? best === undefined ? '5문제' : `최고 점수 ${best}/5${passed(unit, index) ? ' · 완료' : ''}` : `${levels[index - 1].name} 단계 통과 후 열려요`}</span></div>
          ${open ? `<a class="button ${index === completed(unit) ? 'primary' : 'secondary'}" href="#quiz/${unit.id}/${index}">${best === undefined ? '풀기' : '다시 풀기'} ${icon('arrow')}</a>` : ''}
        </article>`;
      }).join('')}</div>
    </section>`;
}

function quizPage(unit, level) {
  if (!quiz || quiz.unit !== unit || quiz.level !== level) {
    quiz = { unit, level, questions: questionsFor(unit.id, level), index: 0, score: 0, choice: null, checked: false, done: false };
  }
  const { questions, index, choice, checked, done, score } = quiz;
  const back = `<a class="back-link" href="#unit/${unit.id}">${icon('back')} ${unit.title}</a>`;
  if (done) {
    const pass = score >= 4;
    const next = pass && level < levels.length - 1;
    return `${back}<section class="panel quiz-panel result">
      <span class="tile ${pass ? 'green' : 'orange'}">${icon(pass ? 'trophy' : 'target')}</span>
      <p class="eyebrow">${unit.title} · ${levels[level].name}</p>
      <h1>${pass ? '단계를 통과했어요!' : '한 번 더 도전해 보세요'}</h1>
      <div class="score">${score}<span> / ${questions.length}</span></div>
      <p>${next ? `${levels[level + 1].name} 단계에 도전할 수 있어요.` : pass ? '이 단원의 모든 단계를 통과했어요.' : '4문제 이상 맞히면 이 단계를 통과해요. 틀린 문제는 오답 노트에서 다시 볼 수 있어요.'}</p>
      <div class="button-row">
        <button class="button secondary" data-action="retry">다시 풀기</button>
        <a class="button primary" href="${next ? `#quiz/${unit.id}/${level + 1}` : pass ? '#units' : '#review'}">${next ? '다음 단계' : pass ? '다른 단원 보기' : '오답 노트 보기'} ${icon('arrow')}</a>
      </div></section>`;
  }
  const question = questions[index];
  const correct = choice === question.answer;
  return `${back}
    <section class="panel quiz-panel">
      <div class="quiz-top"><span class="eyebrow">${unit.title} · ${levels[level].name}</span><strong>${index + 1} / ${questions.length}</strong></div>
      <progress max="${questions.length}" value="${index + (checked ? 1 : 0)}" aria-label="풀이 진행률"></progress>
      <h1 class="question-title" id="question-title">${question.prompt}</h1>
      <fieldset class="options" aria-labelledby="question-title" ${checked ? 'disabled' : ''}>
        ${question.options.map((option, optionIndex) => {
          const style = checked && option === question.answer ? 'right' : checked && choice === option ? 'wrong' : '';
          const label = style === 'right' ? '정답' : style === 'wrong' ? '내가 고른 오답' : '';
          return `<label class="option ${style}"><input type="radio" name="answer" value="${optionIndex}" ${choice === option ? 'checked' : ''}>
            <span class="option-number">${optionIndex + 1}</span><span>${option}</span>${label ? `<strong>${label}</strong>` : ''}</label>`;
        }).join('')}
      </fieldset>
      ${checked ? `<div class="explanation ${correct ? 'right' : 'wrong'}" role="status"><strong>${correct ? '정답이에요!' : '해설을 읽고 다시 도전해 보세요.'}</strong><p>${question.explanation}</p></div>` : ''}
      <div class="quiz-footer">
        <button class="button primary" data-action="${checked ? 'next' : 'check'}" ${!checked && choice === null ? 'disabled' : ''}>${checked ? index === questions.length - 1 ? '결과 보기' : '다음 문제' : '정답 확인'} ${icon('arrow')}</button>
      </div>
    </section>`;
}

function reviewPage() {
  const entries = Object.entries(records.review).reverse().filter(([id]) => allQuestions[id]);
  return `<div class="page-heading"><h1>오답 노트</h1><p>틀린 문제의 해설을 확인하고 다시 풀어 보세요.</p></div>
    ${entries.length ? `<div class="review-list">${entries.map(([id, entry]) => {
      const question = allQuestions[id];
      const unit = units.find(item => item.id === question.unit);
      const selected = question.options[entry.option];
      return `<details class="panel review-item"><summary><span><small>${unit.title} · ${levels[question.level].name}</small><strong>${question.prompt}</strong></span>${icon('chevron')}</summary>
        <div class="review-answer"><div><p>내가 고른 답 <strong>${selected}</strong></p><p>정답 <strong>${question.answer}</strong></p></div><p>${question.explanation}</p>
        <a class="button secondary" href="#quiz/${question.unit}/${question.level}">이 단계 다시 풀기 ${icon('arrow')}</a></div></details>`;
    }).join('')}</div>` : emptyState('notes', '아직 기록된 오답이 없어요.', '문제를 틀리면 이곳에서 정답과 해설을 볼 수 있어요.')}`;
}

function historyPage() {
  const date = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short' });
  return `<div class="page-heading"><h1>학습 기록</h1><p>완료한 단계와 최근 학습 결과를 확인해 보세요.</p></div>
    ${statCards()}
    <section class="panel progress-export" aria-labelledby="progress-export-title">
      <div>
        <h2 id="progress-export-title">선생님께 진도 제출</h2>
        <p>${student ? '로그인한 학생 코드로 진도 파일을 내려받아 선생님께 전달하세요.' : '선생님이 알려 준 학생 코드를 넣고 진도 파일을 내려받아 전달하세요.'}</p>
      </div>
      <form id="progress-export">
        <label for="student-code">학생 코드</label>
        <div class="export-controls">
          <input id="student-code" name="studentCode" type="text" required minlength="2" maxlength="24" placeholder="예: 3-1-15" autocomplete="off" spellcheck="false"${student ? ` value="${student.code}" readonly` : ''}>
          <button class="button secondary" type="submit">진도 파일 다운로드</button>
        </div>
        <p class="export-status" role="status"></p>
      </form>
    </section>
    <div class="section-header history-header"><h2>최근 학습</h2></div>
    ${records.attempts.length ? `<ul class="panel attempts">${records.attempts.map(attempt => {
      const unit = units.find(item => item.id === attempt.unit);
      return `<li><div><a href="#unit/${unit.id}">${unit.title} · ${levels[attempt.level].name}</a><time datetime="${attempt.date}">${date.format(new Date(attempt.date))}</time></div><span class="attempt-score ${attempt.score >= 4 ? 'pass' : ''}">${attempt.score}/5점</span></li>`;
    }).join('')}</ul>` : emptyState('chart', '아직 완료한 학습이 없어요.', '한 단계의 문제를 모두 풀면 이곳에 결과가 기록돼요.')}`;
}

function studentPage() {
  return `<section class="panel student-login">
    ${student ? `<h1>내 학생 계정</h1>
      <p>학생 코드 <strong>${student.code}</strong></p>
      <div class="button-row"><a class="button primary" href="#history">내 학습 기록</a><button class="button secondary" type="button" id="student-logout">로그아웃</button></div>` :
      `<h1>학생 로그인</h1>
      <p>선생님에게 받은 로그인 키를 붙여넣으세요. 로그인한 학생의 진도는 이 브라우저에 따로 저장됩니다.</p>
      <form id="student-login" method="post" autocomplete="off">
        <label for="student-login-key">로그인 키</label>
        <input id="student-login-key" type="password" maxlength="768" required spellcheck="false" autocapitalize="none">
        ${records.answered ? '<label class="login-option"><input type="checkbox" name="copyHistory"> 학생 계정에 저장된 진도가 없으면 이 브라우저의 기존 학습 기록 가져오기</label>' : ''}
        <button class="button primary" type="submit">로그인</button>
        <p class="login-status" role="status"></p>
      </form>`}
  </section>`;
}

function emptyState(symbol, title, description) {
  return `<div class="panel empty"><span class="tile violet">${icon(symbol)}</span><h2>${title}</h2><p>${description}</p><a href="#units" class="button primary">단원별 학습 ${icon('arrow')}</a></div>`;
}

function render(focusTarget) {
  const { page, unit, level } = route();
  const active = unit ? 'units' : page;
  if (page !== 'quiz') quiz = null;
  document.querySelector('#nav').innerHTML = navigation.map(([id, symbol, label]) =>
    `<a href="#${id}" ${id === active ? 'aria-current="page"' : ''}>${icon(symbol)}<span>${label}</span></a>`).join('');
  const [, symbol, label] = navigation.find(([id]) => id === active) ?? ['login', 'school', student ? '내 학생 계정' : '학생 로그인'];
  document.querySelector('#breadcrumb').innerHTML = `${icon(symbol)}<span>${label}</span>${unit ? `${icon('chevron')}<span>${unit.title}</span>` : ''}`;
  document.querySelector('#student-access').textContent = student ? '내 학생 계정' : '학생 로그인';
  const views = {
    home: () => `${hero()}${statCards()}${unitSection(true)}`,
    units: () => unitSection(false),
    unit: () => unitPage(unit),
    quiz: () => quizPage(unit, level),
    review: reviewPage,
    history: historyPage,
    login: studentPage
  };
  main.innerHTML = views[page]() + (storageUnavailable ? '<p class="storage-warning" role="status">브라우저 저장 공간에 접근할 수 없어 이 탭을 닫으면 학습 기록이 사라질 수 있어요.</p>' : '');
  paintIcons();
  paintHero();
  if (focusTarget) {
    const target = main.querySelector(focusTarget) ?? main;
    if (target.matches('h1')) target.tabIndex = -1;
    target.focus({ preventScroll: true });
  }
}

main.addEventListener('submit', async event => {
  if (event.target.id === 'student-login') {
    event.preventDefault();
    const form = event.target;
    const token = form.querySelector('#student-login-key').value.trim();
    const button = form.querySelector('button');
    button.disabled = true;
    const account = await verifyStudentLogin(token);
    if (!form.isConnected) return;
    if (!account) {
      form.querySelector('.login-status').textContent = '로그인 키가 올바르지 않거나 만료됐어요. 선생님에게 받은 키를 확인해 주세요.';
      button.disabled = false;
      return;
    }
    try {
      sessionStorage.setItem(sessionKey, token);
    } catch {
      storageUnavailable = true;
    }
    openStudentProfile(account, form.elements.copyHistory?.checked);
    location.hash = '#history';
    return;
  }
  if (event.target.id !== 'progress-export') return;
  event.preventDefault();
  const studentCode = student?.code ?? normalizeStudentCode(event.target.elements.studentCode.value);
  const status = event.target.querySelector('.export-status');
  if (!studentCode) {
    status.textContent = '학생 코드는 영문자, 숫자, 하이픈으로 2~24자까지 입력해 주세요.';
    event.target.elements.studentCode.focus();
    return;
  }
  const report = createProgressReport(studentCode, records);
  const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `math-school-progress-${studentCode}.json`;
  event.target.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  status.textContent = '내려받은 진도 파일을 선생님께 전달하세요.';
});

main.addEventListener('change', event => {
  if (!quiz || quiz.checked || !event.target.matches('input[name="answer"]')) return;
  quiz.choice = quiz.questions[quiz.index].options[Number(event.target.value)];
  main.querySelector('[data-action="check"]').disabled = false;
});

main.addEventListener('click', event => {
  if (event.target.closest('#student-logout')) {
    try {
      sessionStorage.removeItem(sessionKey);
    } catch {
      storageUnavailable = true;
    }
    student = null;
    quiz = null;
    storageKey = guestStorageKey;
    records = readRecords(storageKey) ?? emptyRecords();
    render('h1');
    return;
  }
  const filter = event.target.closest('[data-filter]');
  if (filter) {
    semester = filter.dataset.filter;
    render(`[data-filter="${semester}"]`);
    return;
  }
  const action = event.target.closest('[data-action]')?.dataset.action;
  if (!action || !quiz) return;
  if (action === 'retry') {
    quiz = null;
  } else if (action === 'check' && !quiz.checked && quiz.choice !== null) {
    quiz.checked = true;
    const question = quiz.questions[quiz.index];
    records.answered += 1;
    records.lastStudiedAt = new Date().toISOString();
    if (quiz.choice === question.answer) {
      quiz.score += 1;
      records.correct += 1;
      delete records.review[question.id];
    } else {
      records.review[question.id] = { option: question.options.indexOf(quiz.choice) };
    }
    if (quiz.index === quiz.questions.length - 1) {
      const key = keyFor(quiz.unit, quiz.level);
      records.best[key] = Math.max(records.best[key] ?? 0, quiz.score);
      records.attempts.unshift({ unit: quiz.unit.id, level: quiz.level, score: quiz.score, date: records.lastStudiedAt });
    }
    save();
    render('[data-action="next"]');
    return;
  } else if (action === 'next' && quiz.checked) {
    if (quiz.index === quiz.questions.length - 1) {
      quiz.done = true;
    } else {
      quiz.index += 1;
      quiz.choice = null;
      quiz.checked = false;
    }
  }
  render('h1');
  window.scrollTo(0, 0);
});

window.addEventListener('hashchange', () => {
  if (location.hash === '#main') return;
  render('h1');
  window.scrollTo(0, 0);
});
document.querySelector('.skip').addEventListener('click', event => {
  event.preventDefault();
  main.focus();
  main.scrollIntoView();
});
render();
