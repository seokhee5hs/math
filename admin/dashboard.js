import { normalizeStudentCode, validateProgressReport } from '../progress-report.js';
import { levels, units } from '../questions.js';
import { encryptAdmin, issueStudentKey, openAdmin, storageKey } from './vault.js';
import { renderWorksheet } from './worksheet.js';

const main = document.querySelector('#admin-app');
const esc = value => String(value).replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const date = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul' });
let session;
let snapshot;
let tab = 'students';
let issued;
let busy = false;
let worksheetSettings = new URLSearchParams('unit=all&level=all&count=5');

function authView() {
  const initialized = Boolean(localStorage.getItem(storageKey));
  return `<section class="panel admin-auth no-print">
    <h1>${initialized ? '관리자 로그인' : '관리자 초기 설정'}</h1>
    <p>${initialized ? '이 브라우저에 저장한 관리자 암호를 입력하세요.' :
      '비공개 관리자 설정 파일을 선택하고 이 브라우저에서 사용할 암호를 정하세요. 암호화된 백업 파일을 복원할 때는 기존 암호를 입력하세요.'}</p>
    <form id="admin-auth" class="admin-form" method="post">
      ${initialized ? '' : '<label for="setup-file">관리자 설정 또는 백업 파일</label><input id="setup-file" type="file" accept=".json,application/json" required>'}
      <label for="admin-password">관리자 암호</label>
      <input id="admin-password" type="password" autocomplete="${initialized ? 'current-password' : 'new-password'}" required minlength="12" maxlength="128">
      ${initialized ? '' : '<p class="admin-hint">관리자 암호는 12자 이상으로 정하고 별도로 보관하세요.</p>'}
      <button class="button primary" type="submit">${initialized ? '로그인' : '관리자 설정 시작'}</button>
      <p class="admin-message" role="status"></p>
    </form>
  </section>`;
}

function studentsView() {
  const students = [...session.data.students].sort((a, b) => a.code.localeCompare(b.code, 'ko', { numeric: true }));
  return `<div class="admin-columns">
    <section class="panel admin-panel">
      <h2>학생 추가</h2>
      <form id="add-student" class="admin-form" method="post">
        <label for="student-code">학생 코드</label>
        <input id="student-code" name="code" maxlength="24" placeholder="비워 두면 자동 발급" autocomplete="off">
        <label for="student-label">관리용 표시 이름 (선택)</label>
        <input id="student-label" name="label" maxlength="40" autocomplete="off">
        <button type="submit" class="button primary">학생 추가</button>
        <p class="admin-message" role="status"></p>
      </form>
    </section>
    <section class="panel admin-panel">
      <h2>등록 학생 <span class="admin-hint">${students.length}명</span></h2>
      ${issued ? `<div class="issued-key">
        <label for="issued-key">${esc(issued.code)} 학생의 로그인 키</label>
        <textarea id="issued-key" rows="3" readonly>${esc(issued.key)}</textarea>
        <button class="button secondary" type="button" data-action="copy">로그인 키 복사</button>
        <p class="admin-hint">발급일부터 1년 동안 유효합니다. 해당 학생에게만 전달하세요.</p>
        <p class="admin-message" role="status"></p>
      </div>` : ''}
      ${students.length ? `<ul class="admin-rows">${students.map(student => `<li>
        <div><strong>${esc(student.code)}</strong>${student.label ? `<p>${esc(student.label)}</p>` : ''}</div>
        <button class="button secondary" type="button" data-student="${esc(student.code)}" aria-label="${esc(student.code)} 로그인 키 보기">로그인 키 보기</button>
      </li>`).join('')}</ul>` : '<p class="admin-hint">등록한 학생이 없습니다.</p>'}
    </section>
  </div>`;
}

function progressRow(report) {
  const passed = Object.values(report.best).filter(score => score >= 4).length;
  const completed = units.filter(unit => levels.every((_, index) => report.best[`${unit.id}/${index}`] >= 4)).length;
  const accuracy = report.answered ? `${Math.round(report.correct / report.answered * 100)}%` : '—';
  return `<details class="progress-row">
    <summary><strong>${esc(report.studentCode)}</strong> · 완료 단원 ${completed}/${units.length} · 통과 단계 ${passed}/${units.length * levels.length} · 정답률 ${accuracy}</summary>
    <p>${report.answered}문제 풀이 · ${report.correct}문제 정답</p>
    <p>최근 학습 ${report.lastStudiedAt ? date.format(new Date(report.lastStudiedAt)) : '기록 없음'}</p>
    <p>파일 내보낸 시각 ${date.format(new Date(report.exportedAt))}</p>
    <table>
      <caption>단원별 최고 점수 · 4점 이상 통과</caption>
      <thead><tr><th scope="col">단원</th>${levels.map(level => `<th scope="col">${level.name}</th>`).join('')}</tr></thead>
      <tbody>${units.map(unit => `<tr><th scope="row">${esc(unit.title)}</th>${levels.map((_, index) => {
        const score = report.best[`${unit.id}/${index}`];
        return `<td>${score === undefined ? '—' : `${score}/5`}</td>`;
      }).join('')}</tr>`).join('')}</tbody>
    </table>
  </details>`;
}

function progressView() {
  const reports = [...session.data.reports].sort((a, b) =>
    (b.lastStudiedAt ?? '').localeCompare(a.lastStudiedAt ?? '') ||
    a.studentCode.localeCompare(b.studentCode, 'ko', { numeric: true }));
  return `<div class="admin-columns">
    <section class="panel admin-panel"><h2>진도 파일 가져오기</h2>
      <form id="import-reports" class="admin-form" method="post">
        <label for="report-files">학생 진도 파일 (JSON)</label>
        <input id="report-files" type="file" accept=".json,application/json" multiple required>
        <button type="submit" class="button primary">진도 파일 저장</button>
      </form>
    </section>
    <section class="panel admin-panel"><h2>학생 목록 <span class="admin-hint">${reports.length}명</span></h2>
      ${reports.length ? reports.map(progressRow).join('') : '<p class="admin-hint">등록된 진도 파일이 없습니다.</p>'}
    </section>
  </div>`;
}

function worksheetView() {
  const option = (field, value, label) =>
    `<option value="${esc(value)}"${worksheetSettings.get(field) === String(value) ? ' selected' : ''}>${esc(label)}</option>`;
  return `<div class="admin-columns no-print">
    <section class="panel admin-panel">
      <h2>문제지 설정</h2>
      <form id="worksheet-settings" class="admin-form" method="post">
        <label for="sheet-unit">단원</label>
        <select id="sheet-unit" name="unit">${option('unit', 'all', '전체 단원')}${units.map(unit => option('unit', unit.id, unit.title)).join('')}</select>
        <label for="sheet-level">난이도</label>
        <select id="sheet-level" name="level">${option('level', 'all', '전체 난이도')}${levels.map((level, index) => option('level', index, level.name)).join('')}</select>
        <label for="sheet-count">문제 수</label>
        <select id="sheet-count" name="count">${[5, 10, 15, 20, 25, 30].map(count => option('count', count, `${count}문제`)).join('')}</select>
        <label><input type="checkbox" name="key" value="1"${worksheetSettings.has('key') ? ' checked' : ''}> 교사용 정답표</label>
        <button type="submit" class="button secondary">미리보기 적용</button>
        <button type="button" class="button primary" data-action="print">인쇄 / PDF 저장</button>
      </form>
    </section>
    <section class="panel admin-panel"><h2>A4 미리보기</h2>
      <p class="admin-hint">선택한 조건에 해당하는 문제가 요청한 수보다 적으면 해당 문제만 담습니다. 브라우저 인쇄 창에서 PDF로 저장할 수 있습니다.</p>
    </section>
  </div>
  <div class="sheets">${renderWorksheet(worksheetSettings)}</div>`;
}

function render(message = '') {
  if (!session) {
    main.innerHTML = authView();
    return;
  }
  const tabs = [['students', '학생 관리', studentsView], ['progress', '학생 진도 점검', progressView], ['worksheet', '문제지 만들기', worksheetView]];
  const view = tabs.find(([id]) => id === tab)[2];
  main.innerHTML = `<div class="admin-toolbar no-print">
    <nav aria-label="관리자 메뉴">${tabs.map(([id, label]) =>
      `<button type="button" class="button secondary" data-tab="${id}" aria-pressed="${tab === id}">${label}</button>`).join('')}</nav>
    <div><button type="button" class="button secondary" data-action="backup">암호화 백업 저장</button>
    <button type="button" class="button secondary" data-action="lock">로그아웃</button></div>
  </div>
  <p class="admin-message dashboard-message no-print" role="status">${esc(message)}</p>
  ${view()}`;
}

async function save(data) {
  const encrypted = await encryptAdmin(session, data);
  const write = () => {
    if (localStorage.getItem(storageKey) !== snapshot) throw new Error('vault changed');
    localStorage.setItem(storageKey, encrypted);
    snapshot = encrypted;
    session.data = data;
  };
  if (navigator.locks) await navigator.locks.request(storageKey, write);
  else write();
}

async function login(form) {
  const status = form.querySelector('.admin-message');
  try {
    snapshot = localStorage.getItem(storageKey);
    const file = form.querySelector('#setup-file')?.files[0];
    if (!snapshot && (!file || file.size > 4_000_000)) throw new Error('Incorrect setup file');
    const source = JSON.parse(snapshot ?? await file.text());
    const password = form.querySelector('#admin-password').value;
    session = await openAdmin(source, password);
    if (!snapshot) await save(session.data);
    tab = 'students';
    render();
    main.querySelector('[data-tab="students"]').focus();
  } catch {
    session = undefined;
    status.textContent = '잠금을 해제할 수 없습니다. 설정 파일과 암호를 확인해 주세요.';
  }
}

async function addStudent(form) {
  const raw = form.elements.code.value.trim();
  let code = normalizeStudentCode(raw);
  const label = form.elements.label.value.trim();
  if (raw && !code) {
    form.querySelector('.admin-message').textContent = '학생 코드는 영문자 또는 숫자로 시작하고, 영문자·숫자·하이픈을 사용해 2~24자로 입력하세요.';
    return;
  }
  const current = session.data.students;
  if (current.some(student => student.code === code)) {
    form.querySelector('.admin-message').textContent = '같은 학생 코드가 이미 등록되어 있습니다.';
    return;
  }
  if (!code) {
    do {
      code = 'S-' + crypto.randomUUID().slice(0, 8).toUpperCase();
    } while (current.some(student => student.code === code));
  }
  const student = { id: crypto.randomUUID(), code, label };
  const key = await issueStudentKey(session.signingKey, student);
  await save({ ...session.data, students: [...current, student] });
  issued = { code, key };
  render(`${code} 학생을 등록했습니다.`);
  main.querySelector('#issued-key').focus();
}

async function importReports(form) {
  const files = [...form.querySelector('#report-files').files];
  if (files.length > 50) {
    main.querySelector('.dashboard-message').textContent = '한 번에 파일 50개까지 가져올 수 있습니다.';
    return;
  }
  const reports = new Map(session.data.reports.map(report => [report.studentCode, report]));
  let imported = 0;
  let skipped = 0;
  for (const file of files) {
    try {
      const report = file.size <= 8192 && validateProgressReport(JSON.parse(await file.text()));
      if (!report || (reports.has(report.studentCode) && reports.get(report.studentCode).exportedAt >= report.exportedAt)) {
        skipped++;
        continue;
      }
      reports.set(report.studentCode, report);
      imported++;
    } catch {
      skipped++;
    }
  }
  if (imported) await save({ ...session.data, reports: [...reports.values()] });
  render(`저장 ${imported}개 · 이전 기록 또는 읽을 수 없는 파일 ${skipped}개`);
}

main.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy) return;
  const form = event.target;
  const button = form.querySelector('button[type="submit"]');
  busy = true;
  button.disabled = true;
  try {
    if (form.id === 'admin-auth') await login(form);
    else if (session && form.id === 'add-student') await addStudent(form);
    else if (session && form.id === 'import-reports') await importReports(form);
    else if (session && form.id === 'worksheet-settings') {
      worksheetSettings = new URLSearchParams(new FormData(form));
      render();
    }
  } catch (error) {
    const status = form.querySelector('.admin-message') ?? main.querySelector('.dashboard-message');
    if (status) status.textContent = error.message === 'vault changed'
      ? '다른 탭에서 기록이 갱신되었습니다. 로그아웃한 뒤 다시 로그인해 주세요.'
      : '변경사항을 저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.';
  } finally {
    busy = false;
    button.disabled = false;
  }
});

main.addEventListener('click', async event => {
  if (!session || busy) return;
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.tab) {
    tab = button.dataset.tab;
    issued = undefined;
    render();
    main.querySelector(`[data-tab="${tab}"]`).focus();
    return;
  }

  if (button.dataset.student) {
    const student = session.data.students.find(item => item.code === button.dataset.student);
    if (!student) return;
    busy = true;
    try {
      issued = { code: student.code, key: await issueStudentKey(session.signingKey, student) };
      render();
      main.querySelector('#issued-key').focus();
    } catch {
      main.querySelector('.dashboard-message').textContent = '키를 발급하지 못했습니다. 다시 로그인해 주세요.';
    } finally {
      busy = false;
    }
  } else if (button.dataset.action === 'lock') {
    session = undefined;
    issued = undefined;
    render();
    main.querySelector('#admin-password').focus();
  } else if (button.dataset.action === 'backup') {
    const url = URL.createObjectURL(new Blob([snapshot], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'math-school-admin-backup.json';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } else if (button.dataset.action === 'copy') {
    const input = main.querySelector('#issued-key');
    const status = main.querySelector('.issued-key .admin-message');
    try {
      await navigator.clipboard.writeText(input.value);
      status.textContent = '로그인 키를 복사했습니다.';
    } catch {
      input.focus();
      input.select();
      status.textContent = '선택한 로그인 키를 복사해 학생에게 전달하세요.';
    }
  } else if (button.dataset.action === 'print') {
    worksheetSettings = new URLSearchParams(new FormData(main.querySelector('#worksheet-settings')));
    render();
    window.print();
  }
});

try {
  render();
} catch {
  main.textContent = '관리자 모드를 사용하려면 브라우저에서 사이트 데이터 저장을 허용해 주세요.';
}
