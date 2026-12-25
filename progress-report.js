import { levels, units } from './questions.js';

const reportVersion = 1;
const scoreKeys = new Set(units.flatMap(unit => levels.map((_, index) => `${unit.id}/${index}`)));

export function normalizeStudentCode(value) {
  const code = typeof value === 'string' ? value.trim() : '';
  return /^[A-Za-z0-9][A-Za-z0-9-]{1,23}$/.test(code) ? code.toUpperCase() : null;
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString() === value;
}

export function createProgressReport(studentCode, records) {
  return {
    version: reportVersion,
    studentCode,
    exportedAt: new Date().toISOString(),
    lastStudiedAt: records.lastStudiedAt ?? records.attempts[0]?.date ?? null,
    answered: records.answered,
    correct: records.correct,
    best: { ...records.best }
  };
}

export function validateProgressReport(value) {
  if (!value || typeof value !== 'object' || value.version !== reportVersion) return null;
  const { lastStudiedAt, exportedAt, answered, correct, best } = value;
  const studentCode = normalizeStudentCode(value.studentCode);
  if (!studentCode || !validDate(exportedAt) ||
      (lastStudiedAt !== null && (!validDate(lastStudiedAt) || lastStudiedAt > exportedAt)) ||
      !Number.isSafeInteger(answered) || !Number.isSafeInteger(correct) ||
      correct < 0 || answered < correct || !best || typeof best !== 'object' || Array.isArray(best)) return null;
  for (const [key, score] of Object.entries(best)) {
    if (!scoreKeys.has(key) || !Number.isInteger(score) || score < 0 || score > 5 || score > correct) return null;
  }
  return { version: reportVersion, studentCode, exportedAt, lastStudiedAt, answered, correct, best: { ...best } };
}
