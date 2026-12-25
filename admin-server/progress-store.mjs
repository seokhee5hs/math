import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateProgressReport } from '../progress-report.js';

const directory = process.env.MATH_PROGRESS_DIR ?? fileURLToPath(new URL('./.data/', import.meta.url));
const file = join(directory, 'student-progress.json');
const temp = join(directory, 'student-progress.tmp');

let reports = new Map();
try {
  const stored = JSON.parse(await readFile(file, 'utf8'));
  reports = new Map(stored.map(report => [report.studentCode, report]));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
let pending = Promise.resolve();

export function listReports() {
  return [...reports.values()].sort((a, b) =>
    (b.lastStudiedAt ?? '').localeCompare(a.lastStudiedAt ?? '') ||
    a.studentCode.localeCompare(b.studentCode, 'ko', { numeric: true }));
}

export function importReports(values) {
  const result = pending.then(async () => {
    const next = new Map(reports);
    const counts = { saved: 0, skipped: 0, invalid: 0 };
    for (const value of values) {
      const report = validateProgressReport(value);
      if (!report) {
        counts.invalid++;
        continue;
      }
      const previous = next.get(report.studentCode);
      if (previous && report.exportedAt <= previous.exportedAt) {
        counts.skipped++;
        continue;
      }
      next.set(report.studentCode, report);
      counts.saved++;
    }
    if (counts.saved) {
      await mkdir(directory, { recursive: true, mode: 0o700 });
      await writeFile(temp, JSON.stringify([...next.values()]), { mode: 0o600 });
      await rename(temp, file);
      reports = next;
    }
    return counts;
  });
  pending = result.catch(() => {});
  return result;
}
