import { normalizeStudentCode } from './progress-report.js';
import { studentVerificationKey } from './student-verification-key.js';

export const studentTokenHeader = 'eyJhbGciOiJFUzI1NiIsInR5cCI6IkpXVCJ9';
export const studentTokenIssuer = 'math-school/student-access/v1';

function decodeBase64Url(value) {
  return Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0));
}

export async function verifyStudentLogin(token) {
  if (typeof token !== 'string' || token.length > 768 ||
      !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) return null;
  try {
    const [header, payload, encodedSignature] = token.split('.');
    if (header !== studentTokenHeader) return null;
    const key = await crypto.subtle.importKey('jwk', studentVerificationKey,
      { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    const signature = decodeBase64Url(encodedSignature);
    const valid = signature.length === 64 && await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' },
      key, signature, new TextEncoder().encode(`${header}.${payload}`));
    if (!valid) return null;
    const { iss, sub, code, exp } = JSON.parse(new TextDecoder().decode(decodeBase64Url(payload)));
    if (iss !== studentTokenIssuer || typeof sub !== 'string' ||
        !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(sub) ||
        !normalizeStudentCode(code) || normalizeStudentCode(code) !== code ||
        !Number.isSafeInteger(exp) || exp <= Math.floor(Date.now() / 1000)) return null;
    return { id: sub, code };
  } catch {
    return null;
  }
}
