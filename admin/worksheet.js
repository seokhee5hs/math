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


export function renderWorksheet(settings) {
  const { label, questions, withKey } = selectWorksheet(settings);
  const count = Math.ceil(questions.length / 5);
  const pages = Array.from({ length: count }, (_, index) =>
    studentSheet('중3 수학 문제지', label, questions.slice(index * 5, index * 5 + 5), index, count));
  if (withKey) pages.push(keySheet(label, questions));
  return pages.join('');
}
