import { createPrivateKey, createPublicKey, randomBytes, randomUUID, sign } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeStudentCode } from '../progress-report.js';
import { studentTokenHeader, studentTokenIssuer } from '../student-auth.js';
import { studentVerificationKey } from '../student-verification-key.js';

const keyPath = process.env.MATH_STUDENT_KEY_FILE ?? new URL('./.data/student-signing-key.pem', import.meta.url);
const signingKey = createPrivateKey(await readFile(keyPath));
const publicKey = createPublicKey(signingKey).export({ format: 'jwk' });
if (publicKey.x !== studentVerificationKey.x || publicKey.y !== studentVerificationKey.y) {
  throw new Error('The student signing and verification keys do not match.');
}

const directory = process.env.MATH_STUDENTS_DIR ?? fileURLToPath(new URL('./.data/', import.meta.url));
const file = join(directory, 'students.json');
let roster = new Map();
try {
  const stored = JSON.parse(await readFile(file, 'utf8'));
  roster = new Map(stored.map(student => [student.code, student]));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
let pending = Promise.resolve();

export function listStudents() {
  return [...roster.values()].sort((a, b) => a.code.localeCompare(b.code, 'ko', { numeric: true }));
}

export function addStudent(codeInput, labelInput) {
  const requestedCode = (codeInput ?? '').trim();
  const normalizedCode = normalizeStudentCode(requestedCode);
  const label = (labelInput ?? '').trim();
  if (requestedCode && !normalizedCode) return Promise.resolve({ error: 'invalid-code' });
  if (label.length > 40 || /[\x00-\x1F\x7F]/.test(label)) return Promise.resolve({ error: 'invalid-label' });
  const addition = pending.then(async () => {
    if (normalizedCode && roster.has(normalizedCode)) return { error: 'duplicate' };
    let code = normalizedCode;
    if (!code) {
      do {
        code = `S-${randomBytes(4).toString('hex').toUpperCase()}`;
      } while (roster.has(code));
    }
    const student = { code, label, id: randomUUID() };
    const next = new Map(roster);
    next.set(code, student);
    const temp = join(directory, 'students.tmp');
    await mkdir(directory, { recursive: true, mode: 0o700 });
    await writeFile(temp, JSON.stringify([...next.values()]), { mode: 0o600 });
    await rename(temp, file);
    roster = next;
    return { student };
  });
  pending = addition.catch(() => {});
  return addition;
}

export function issueStudentKey(code) {
  const student = roster.get(code);
  if (!student) return null;
  const claims = { iss: studentTokenIssuer, sub: student.id, code, exp: Math.floor(Date.now() / 1000) + 365 * 86400 };
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const message = `${studentTokenHeader}.${payload}`;
  const signature = sign('SHA256', Buffer.from(message), { key: signingKey, dsaEncoding: 'ieee-p1363' });
  return `${message}.${signature.toString('base64url')}`;
}
