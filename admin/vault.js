import { normalizeStudentCode, validateProgressReport } from '../progress-report.js';
import { studentTokenHeader, studentTokenIssuer } from '../student-auth.js';
import { studentVerificationKey } from '../student-verification-key.js';

export const storageKey = 'math-school-admin-vault-v1';
const setupFormat = 'math-school-admin-setup-v1';
const vaultFormat = 'math-school-encrypted-vault-v1';
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const purpose = encoder.encode(vaultFormat);
const idPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

function encode(bytes) {
  return btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''));
}

function decode(text) {
  return Uint8Array.from(atob(text), char => char.charCodeAt(0));
}

function base64url(bytes) {
  return encode(bytes).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

async function derive(password, salt) {
  const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({
    name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600_000
  }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

function normalizeData(input) {
  if (input?.format !== setupFormat || typeof input.signingKey !== 'string' ||
      input.signingKey.length > 2048 || !Array.isArray(input.students) || !Array.isArray(input.reports)) {
    throw new Error('Invalid administrator data');
  }
  const codes = new Set();
  const ids = new Set();
  const students = input.students.map(({ id, code, label }) => {
    if (!idPattern.test(id) || ids.has(id) || !code || normalizeStudentCode(code) !== code ||
        codes.has(code) || typeof label !== 'string' || label.length > 40) {
      throw new Error('Invalid student roster');
    }
    codes.add(code);
    ids.add(id);
    return { id, code, label };
  });
  const reports = input.reports.map(validateProgressReport);
  if (reports.includes(null) || new Set(reports.map(report => report.studentCode)).size !== reports.length) {
    throw new Error('Invalid progress reports');
  }
  return { format: setupFormat, signingKey: input.signingKey, students, reports };
}

async function checkSigningKey(data) {
  const options = { name: 'ECDSA', namedCurve: 'P-256' };
  const signingKey = await crypto.subtle.importKey('pkcs8', decode(data.signingKey), options, false, ['sign']);
  const publicKey = await crypto.subtle.importKey('jwk', studentVerificationKey, options, false, ['verify']);
  const method = { name: 'ECDSA', hash: 'SHA-256' };
  const signature = await crypto.subtle.sign(method, signingKey, purpose);
  if (!await crypto.subtle.verify(method, publicKey, signature, purpose)) throw new Error('Wrong school key');
  return signingKey;
}

export async function openAdmin(input, password) {
  if (input?.format === vaultFormat) {
    const salt = decode(input.salt);
    const iv = decode(input.iv);
    if (salt.length !== 16 || iv.length !== 12 || typeof input.ciphertext !== 'string') {
      throw new Error('Invalid encrypted vault');
    }
    const key = await derive(password, salt);
    const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: purpose },
      key, decode(input.ciphertext));
    const data = normalizeData(JSON.parse(decoder.decode(bytes)));
    return { data, key, salt, signingKey: await checkSigningKey(data) };
  }

  const data = normalizeData(input);
  const signingKey = await checkSigningKey(data);
  if (password.length < 12) throw new Error('Administrator password is too short');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { data, key: await derive(password, salt), salt, signingKey };
}

export async function encryptAdmin(session, data = session.data) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: purpose },
    session.key, encoder.encode(JSON.stringify(data)));
  return JSON.stringify({
    format: vaultFormat, salt: encode(session.salt), iv: encode(iv), ciphertext: encode(new Uint8Array(encrypted))
  });
}

export async function issueStudentKey(signingKey, student) {
  const exp = Math.floor(Date.now() / 1000) + 365 * 86400;
  const claims = { iss: studentTokenIssuer, sub: student.id, code: student.code, exp };
  const message = `${studentTokenHeader}.${base64url(encoder.encode(JSON.stringify(claims)))}`;
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signingKey, encoder.encode(message));
  return `${message}.${base64url(new Uint8Array(signature))}`;
}
