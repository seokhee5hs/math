import { levels, questionsFor, units } from '../questions.js';

const sizes = [5, 10, 15, 20, 25, 30];
const esc = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));

export function selectWorksheet(params) {
  const unit = units.find(item => item.id === params.get('unit'));
  const levelIndex = levels.findIndex((_, index) => String(index) === params.get('level'));
  const selectedUnits = unit ? [unit] : units;
  const selectedLevels = levelIndex < 0 ? levels.keys() : [levelIndex];
  const selected = [...selectedLevels];
  const groups = selectedUnits.flatMap(item => selected.map(index => questionsFor(item.id, index)));
  const pool = Array.from({ length: 5 }, (_, index) => groups.map(group => group[index])).flat();
  const requested = Number(params.get('count'));
  const count = sizes.includes(requested) ? requested : 5;
  const withKey = params.get('key') === '1';
  const label = `${unit?.title ?? '전체 단원'} · ${levels[levelIndex]?.name ?? '전체 난이도'}`;
  return { unit, levelIndex, pool, count, withKey, label, questions: pool.slice(0, count) };
}

function option(value, title, selected) {
  return `<option value="${esc(value)}"${selected ? ' selected' : ''}>${esc(title)}</option>`;
}

function teacherHeader(active) {
  return `<header class="teacher-header"><div class="teacher-bar">
    <a class="teacher-brand" href="/"><span class="teacher-logo" aria-hidden="true">∑</span><strong>이승찬의 수학스쿨</strong></a>
    <nav aria-label="관리자 메뉴"><a href="/admin/" ${active === 'worksheet' ? 'aria-current="page"' : ''}>문제지 만들기</a><a href="/admin/students/" ${active === 'students' ? 'aria-current="page"' : ''}>학생 관리</a><a href="/admin/progress/" ${active === 'progress' ? 'aria-current="page"' : ''}>학생 진도 점검</a><a href="/">학습 홈</a></nav>
    <span class="teacher-role">관리자</span>
  </div></header>`;
}

export function studentsView(students, { formToken, selectedCode, loginKey, code = '', label = '', error } = {}) {
  const errors = {
    duplicate: '같은 학생 코드가 이미 등록되어 있습니다.',
    'invalid-code': '학생 코드는 영문자 또는 숫자로 시작하고, 영문자·숫자·하이픈으로 2~24자까지 입력할 수 있습니다.',
    'invalid-label': '관리용 표시 이름은 줄바꿈 없이 40자까지 입력할 수 있습니다.',
    expired: '학생 추가 화면이 갱신되었습니다. 입력한 내용을 확인하고 학생 추가를 다시 눌러 주세요.',
    storage: '학생 명단을 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.'
  };
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>학생 관리 | 이승찬의 수학스쿨 관리자</title><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/admin/admin.css"><script src="/admin/student-key.js" defer></script></head>
<body class="teacher">
  ${teacherHeader('students')}
  <main class="teacher-main">
    <h1>학생 관리</h1>
    <p class="teacher-intro">학생을 등록하고 공개 학습 사이트에서 사용할 로그인 키를 발급하세요.</p>
    <div class="teacher-grid">
      <section class="panel setup">
        <h2>학생 추가</h2>
        <form class="student-create" action="/admin/students/" method="post">
          <input type="hidden" name="formToken" value="${esc(formToken)}">
          <label for="new-student-code">학생 코드</label>
          <input id="new-student-code" name="code" type="text" minlength="2" maxlength="24" value="${esc(code)}" placeholder="비워 두면 자동 발급" autocomplete="off">
          <label for="new-student-label">관리용 표시 이름 (선택)</label>
          <input id="new-student-label" name="label" type="text" maxlength="40" value="${esc(label)}" autocomplete="off">
          <button class="button primary" type="submit">학생 추가</button>
        </form>
        ${error ? `<p class="progress-notice" role="alert">${esc(errors[error])}</p>` : ''}
      </section>
      <section class="panel progress-roster">
        <div class="preview-bar"><div><h2>등록 학생</h2><p>${students.length}명</p></div></div>
        ${loginKey ? `<div class="student-issued" id="student-key">
          <label for="issued-key">${esc(selectedCode)} 학생의 로그인 키</label>
          <textarea id="issued-key" rows="3" readonly spellcheck="false">${esc(loginKey)}</textarea>
          <button class="button secondary" type="button" id="copy-student-key">로그인 키 복사</button>
          <p class="progress-help">키는 발급일부터 1년 동안 유효합니다. 해당 학생에게만 전달하세요.</p>
          <p class="progress-help" role="status" id="copy-status"></p>
        </div>` : ''}
        ${students.length ? `<ul class="student-directory">${students.map(student => `<li>
          <div><strong>${esc(student.code)}</strong>${student.label ? `<p>${esc(student.label)}</p>` : ''}</div>
          <div><a class="button secondary" href="?code=${encodeURIComponent(student.code)}#student-key" aria-label="${esc(student.code)} 로그인 키 보기">로그인 키 보기</a> <a class="button secondary" href="/admin/progress/?q=${encodeURIComponent(student.code)}">진도 보기</a></div>
        </li>`).join('')}</ul>` : '<p class="roster-empty">등록한 학생이 없습니다.</p>'}
      </section>
    </div>
  </main>
</body></html>`;
}

export function progressView(reports, params) {
  const query = (params.get('q') ?? '').trim().slice(0, 24).toUpperCase();
  const visible = reports.filter(report => report.studentCode.includes(query));
  const counts = ['saved', 'skipped', 'invalid'].map(key => params.get(key));
  const notice = counts.every(value => /^\d{1,2}$/.test(value ?? '')) ?
    `<p class="progress-notice" role="status">저장 ${counts[0]}개 · 같은 파일 또는 이전 기록 ${counts[1]}개 · 읽을 수 없는 파일 ${counts[2]}개</p>` : '';
  const formatter = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul' });
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>학생 진도 점검 | 이승찬의 수학스쿨 관리자</title><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/admin/admin.css"><script src="/admin/progress-import.js" defer></script></head>
<body class="teacher">
  ${teacherHeader('progress')}
  <main class="teacher-main">
    <h1>학생 진도 점검</h1>
    <p class="teacher-intro">학생이 학습 기록에서 내보낸 진도 파일을 가져와 제출 시점의 학습 상황을 확인하세요.</p>
    <div class="teacher-grid">
      <section class="panel setup">
        <h2>진도 파일 가져오기</h2>
        <p class="progress-help">같은 학생 코드의 파일은 가장 최근에 내보낸 기록으로 갱신됩니다.</p>
        <form id="progress-import" action="/admin/progress/import" method="post">
          <label for="progress-files">학생 진도 파일 (JSON)</label>
          <input id="progress-files" name="reports" type="file" accept=".json,application/json" multiple required>
          <button class="button primary" type="submit">진도 파일 저장</button>
          <p class="progress-help" id="import-status" role="status"></p>
        </form>
        ${notice}
      </section>
      <section class="panel progress-roster">
        <div class="preview-bar">
          <div><h2>학생 목록</h2><p>${visible.length}명${query ? ` / 전체 ${reports.length}명` : ''}</p></div>
          ${reports.length ? `<form class="roster-search" role="search" action="/admin/progress/">
            <label for="student-search">학생 코드</label>
            <input id="student-search" name="q" type="search" value="${esc(query)}" maxlength="24">
            <button class="button secondary" type="submit">검색</button>
          </form>` : ''}
        </div>
        ${visible.length ? visible.map(report => studentProgress(report, formatter)).join('') :
          `<p class="roster-empty">${query ? '일치하는 학생 코드가 없습니다.' : '등록된 학생 진도 파일이 없습니다.'}</p>`}
      </section>
    </div>
  </main>
</body></html>`;
}

function studentProgress(report, formatter) {
  const stages = Object.values(report.best).filter(score => score >= 4).length;
  const completed = units.filter(unit => levels.every((_, index) => report.best[`${unit.id}/${index}`] >= 4)).length;
  const accuracy = report.answered ? `${Math.round(report.correct / report.answered * 100)}%` : '—';
  return `<details class="student-progress">
    <summary>
      <strong>${esc(report.studentCode)}</strong>
      <span>완료 단원 <b>${completed}/${units.length}</b></span>
      <span>통과 단계 <b>${stages}/${units.length * levels.length}</b></span>
      <span>정답률 <b>${accuracy}</b></span>
    </summary>
    <div class="student-detail">
      <p>${report.answered}문제 풀이 · ${report.correct}문제 정답</p>
      <p>최근 학습 ${report.lastStudiedAt ? formatter.format(new Date(report.lastStudiedAt)) : '기록 없음'}</p>
      <p>파일 내보낸 시각 ${formatter.format(new Date(report.exportedAt))}</p>
      <table>
        <caption>단원별 최고 점수 · 4점 이상 통과</caption>
        <thead><tr><th scope="col">단원</th>${levels.map(level => `<th scope="col">${level.name}</th>`).join('')}</tr></thead>
        <tbody>${units.map(unit => `<tr><th scope="row">${esc(unit.title)}</th>${levels.map((_, index) => {
          const score = report.best[`${unit.id}/${index}`];
          return `<td${score >= 4 ? ' class="stage-passed"' : ''}>${score === undefined ? '—' : `${score}/5`}</td>`;
        }).join('')}</tr>`).join('')}</tbody>
      </table>
    </div>
  </details>`;
}

export function adminView(worksheet) {
  const { unit, levelIndex, count, withKey, pool, label, questions } = worksheet;
  const query = new URLSearchParams({
    unit: unit?.id ?? 'all',
    level: levelIndex < 0 ? 'all' : String(levelIndex),
    count: String(count)
  });
  if (withKey) query.set('key', '1');
  const search = esc(query.toString());
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>문제지 만들기 | 이승찬의 수학스쿨 관리자</title><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/admin/admin.css"></head>
<body class="teacher">
  ${teacherHeader('worksheet')}
  <main class="teacher-main">
    <h1>문제지 만들기</h1>
    <p class="teacher-intro">단원과 난이도를 골라 학생에게 나눠 줄 A4 문제지를 만들어요. <span class="worksheet-reviewed"><span aria-hidden="true">✅</span> 120문제 검토 완료</span></p>
    <div class="teacher-grid">
      <section class="panel setup">
        <h2>문제지 설정</h2>
        <form id="worksheet-settings" action="/admin/" method="get">
          <label for="unit">단원</label>
          <select id="unit" name="unit">
            ${option('all', '전체 단원', !unit)}
            ${[1, 2].map(term => `<optgroup label="${term}학기">${units.filter(item => item.term === term).map(item => option(item.id, item.title, item === unit)).join('')}</optgroup>`).join('')}
          </select>
          <label for="level">난이도</label>
          <select id="level" name="level">
            ${option('all', '전체 난이도', levelIndex < 0)}
            ${levels.map((item, index) => option(index, item.name, index === levelIndex)).join('')}
          </select>
          <label for="count">문제 수</label>
          <select id="count" name="count">
            ${sizes.map(size => option(size, `${size}문제`, size === count)).join('')}
          </select>
          <label class="key-option"><input type="checkbox" name="key" value="1"${withKey ? ' checked' : ''}> 교사용 정답표 추가</label>
          <button class="button primary" type="submit">미리보기 적용</button>
        </form>
      </section>
      <section class="panel paper-preview" aria-labelledby="preview-heading">
        <div class="preview-bar">
          <div><h2 id="preview-heading">미리보기</h2><p>${esc(label)} · ${questions.length}문제 · A4</p></div>
          <div class="preview-actions">
            <button class="button secondary" type="submit" form="worksheet-settings" formaction="/admin/print" formtarget="_blank">인쇄 화면</button>
            <button class="button primary" type="submit" form="worksheet-settings" formaction="/admin/worksheet.pdf">PDF 다운로드</button>
          </div>
        </div>
        ${count > pool.length ? `<p class="worksheet-notice" role="status">선택한 조건에 맞는 문제 ${pool.length}개를 담았어요.</p>` : ''}
        <iframe title="A4 문제지 미리보기" src="/admin/print?${search}&amp;embedded=1"></iframe>
      </section>
    </div>
  </main>
</body></html>`;
}

function questionView(question, index) {
  return `<li class="exercise">
    <p class="prompt"><strong>${index + 1}.</strong> <span>${esc(question.prompt)}</span></p>
    <ol class="choices">${question.options.map((answer, optionIndex) => `<li><span class="choice-number">${['①', '②', '③', '④'][optionIndex]}</span><span>${esc(answer)}</span></li>`).join('')}</ol>
    <div class="working" aria-hidden="true"></div>
  </li>`;
}

function studentSheet(title, label, group, page, total) {
  return `<article class="sheet">
    <header class="sheet-header">
      <p class="sheet-brand">이승찬의 수학스쿨</p>
      <h1>${title}</h1><p>${esc(label)}</p>
    </header>
    <div class="student-fields"><span>학년·반 <i></i></span><span>번호 <i></i></span><span>이름 <i></i></span><span>날짜 <i></i></span></div>
    <ol class="exercises">${group.map((question, index) => questionView(question, page * 5 + index)).join('')}</ol>
    <footer class="sheet-footer">문제지 ${page + 1} / ${total}</footer>
  </article>`;
}

function keySheet(label, questions) {
  return `<article class="sheet key-sheet">
    <header class="sheet-header"><p class="sheet-brand">이승찬의 수학스쿨 · 교사용</p><h1>정답표</h1><p>${esc(label)} · ${questions.length}문제</p></header>
    <ol class="key-answers">${questions.map((item, index) => `<li><strong>${index + 1}.</strong> <span>${['①', '②', '③', '④'][item.options.indexOf(item.answer)]} ${esc(item.answer)}</span></li>`).join('')}</ol>
  </article>`;
}

export function worksheetView({ label, questions, withKey }, { stylesheet, showToolbar = false }) {
  const title = '중3 수학 문제지';
  const pageCount = Math.ceil(questions.length / 5);
  const pages = Array.from({ length: pageCount }, (_, index) =>
    studentSheet(title, label, questions.slice(index * 5, index * 5 + 5), index, pageCount));
  if (withKey) pages.push(keySheet(label, questions));
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} | 이승찬의 수학스쿨</title>${stylesheet ? `<style>${stylesheet}</style>` : '<link rel="stylesheet" href="/admin/sheet.css">'}
${showToolbar ? '<script src="/admin/print.js" defer></script>' : ''}</head>
<body>
${showToolbar ? '<div class="print-toolbar"><button type="button" id="print-sheet">문제지 인쇄</button></div>' : ''}
<main class="sheets">${pages.join('')}</main>
</body></html>`;
}
