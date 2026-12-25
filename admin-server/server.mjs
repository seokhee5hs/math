import { randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { adminView, progressView, selectWorksheet, studentsView, worksheetView } from './views.mjs';
import { importReports, listReports } from './progress-store.mjs';
import { addStudent, issueStudentKey, listStudents } from './student-store.mjs';

const app = new URL('../', import.meta.url);
const admin = new URL('./', import.meta.url);
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const port = Number(process.argv[2] ?? 3000);
const bindAddress = process.env.MATH_ADMIN_BIND ?? '127.0.0.1';
const shell = await readFile(new URL('index.html', app), 'utf8');
const stylesheet = await readFile(new URL('sheet.css', admin), 'utf8');
const publicAssets = new Map([
  ['/styles.css', ['styles.css', 'text/css', app]],
  ['/app.js', ['app.js', 'text/javascript', app]],
  ['/graphics.js', ['graphics.js', 'text/javascript', app]],
  ['/questions.js', ['questions.js', 'text/javascript', app]],
  ['/progress-report.js', ['progress-report.js', 'text/javascript', app]],
  ['/student-auth.js', ['student-auth.js', 'text/javascript', app]],
  ['/student-verification-key.js', ['student-verification-key.js', 'text/javascript', app]],
  ['/admin/admin.css', ['admin.css', 'text/css', admin]],
  ['/admin/sheet.css', ['sheet.css', 'text/css', admin]],
  ['/admin/progress-import.js', ['progress-import.js', 'text/javascript', admin]],
  ['/admin/student-key.js', ['student-key.js', 'text/javascript', admin]]
]);
let pdfTasks = 0;
// Only the authenticated administrator page can read the token.
const studentFormToken = randomBytes(32).toString('base64url');

function send(response, status, mime, content, headers = {}) {
  response.writeHead(status, { 'Content-Type': `${mime}; charset=utf-8`, ...headers });
  response.end(content);
}

async function readBody(request, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > limit) {
      request.resume();
      return null;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function receiveReports(request, response) {
  if (request.headers['sec-fetch-site'] !== 'same-origin' ||
      request.headers['content-type'] !== 'application/json') {
    return send(response, 403, 'text/plain', '관리자 화면에서 진도 파일을 올려 주세요.');
  }
  const body = await readBody(request, 512_000);
  if (body === null) return send(response, 413, 'text/plain', '진도 파일의 용량이 너무 큽니다.');
  let values;
  try {
    values = JSON.parse(body);
  } catch {
    return send(response, 400, 'text/plain', '진도 파일 형식을 확인해 주세요.');
  }
  if (!Array.isArray(values) || values.length < 1 || values.length > 50) {
    return send(response, 400, 'text/plain', '진도 파일을 1~50개 선택해 주세요.');
  }
  return send(response, 200, 'application/json', JSON.stringify(await importReports(values)));
}

async function createStudent(request, response) {
  if (request.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/x-www-form-urlencoded') {
    return send(response, 415, 'text/plain', '학생 관리 화면에서 학생 추가 양식을 제출해 주세요.');
  }
  const body = await readBody(request, 4096);
  if (body === null) return send(response, 413, 'text/plain', '학생 입력 내용을 확인해 주세요.');
  const form = new URLSearchParams(body);
  const submittedToken = Buffer.from(form.get('formToken') ?? '');
  const expectedToken = Buffer.from(studentFormToken);
  const code = (form.get('code') ?? '').slice(0, 24);
  const label = (form.get('label') ?? '').slice(0, 40);
  const renderError = (status, error) => send(response, status, 'text/html',
    studentsView(listStudents(), { formToken: studentFormToken, code, label, error }));
  if (submittedToken.length !== expectedToken.length || !timingSafeEqual(submittedToken, expectedToken)) {
    return renderError(403, 'expired');
  }
  let result;
  try {
    result = await addStudent(form.get('code'), form.get('label'));
  } catch (error) {
    console.error(error.message);
    return renderError(500, 'storage');
  }
  const { student, error } = result;
  if (error) {
    return renderError(error === 'duplicate' ? 409 : 400, error);
  }
  response.writeHead(303, { Location: `/admin/students/?code=${encodeURIComponent(student.code)}#student-key` }).end();
}

async function buildPDF(worksheet) {
  const browser = await chromium.launch({
    executablePath: '/usr/bin/chromium',
    args: ['--no-sandbox'],
    timeout: 15_000
  });
  try {
    const page = await browser.newPage();
    await page.setContent(worksheetView(worksheet, { stylesheet }), { timeout: 10_000 });
    return await page.pdf({ preferCSSPageSize: true, printBackground: true, timeout: 15_000 });
  } finally {
    await browser.close();
  }
}

// Cloud's owner-only HTTP preview is the authentication boundary for this service.
createServer(async (request, response) => {
  const { pathname, searchParams } = new URL(request.url, 'http://localhost');
  response.setHeader('Cache-Control', 'private, no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('Content-Security-Policy',
    "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-src 'self'; frame-ancestors 'self'; form-action 'self'; base-uri 'none'");

  try {
    if (pathname === '/admin/progress/import' && request.method === 'POST') {
      return await receiveReports(request, response);
    }
    if (pathname === '/admin/students/' && request.method === 'POST') {
      return await createStudent(request, response);
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return send(response, 405, 'text/plain', 'Method Not Allowed', { Allow: 'GET, HEAD' });
    }
    if (pathname === '/' || pathname === '/index.html') return send(response, 200, 'text/html', shell);
    if (pathname === '/admin') {
      response.writeHead(302, { Location: '/admin/' }).end();
      return;
    }
    if (publicAssets.has(pathname)) {
      const [file, mime, directory] = publicAssets.get(pathname);
      return send(response, 200, mime, await readFile(new URL(file, directory)));
    }
    if (pathname === '/admin/print.js') {
      return send(response, 200, 'text/javascript',
        "document.querySelector('#print-sheet').addEventListener('click', () => window.print());");
    }
    if (pathname === '/admin/progress/') {
      return send(response, 200, 'text/html', progressView(listReports(), searchParams));
    }
    if (pathname === '/admin/students/') {
      const selectedCode = searchParams.get('code');
      return send(response, 200, 'text/html', studentsView(listStudents(), {
        formToken: studentFormToken, selectedCode, loginKey: issueStudentKey(selectedCode)
      }));
    }

    if (pathname === '/admin/' || pathname === '/admin/print' || pathname === '/admin/worksheet.pdf') {
      const worksheet = selectWorksheet(searchParams);
      if (pathname === '/admin/') return send(response, 200, 'text/html', adminView(worksheet));
      if (pathname === '/admin/print') {
        const showToolbar = searchParams.get('embedded') !== '1';
        return send(response, 200, 'text/html', worksheetView(worksheet, { showToolbar }));
      }
      const name = worksheet.withKey ? '이승찬의 수학스쿨-문제지-정답표.pdf' : '이승찬의 수학스쿨-문제지.pdf';
      const headers = {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="math-school-worksheet.pdf"; filename*=UTF-8''${encodeURIComponent(name)}`
      };
      if (request.method === 'HEAD') return response.writeHead(200, headers).end();
      if (pdfTasks >= 2) return send(response, 503, 'text/plain', '다른 문제지를 만드는 중이에요. 잠시 뒤 다시 다운로드해 주세요.', { 'Retry-After': '5' });
      pdfTasks += 1;
      try {
        const pdf = await buildPDF(worksheet);
        return response.writeHead(200, { ...headers, 'Content-Length': pdf.length }).end(pdf);
      } finally {
        pdfTasks -= 1;
      }
    }
    return send(response, 404, 'text/plain', '페이지를 찾을 수 없어요.');
  } catch (error) {
    console.error(error.message);
    return send(response, 500, 'text/plain', '문제지를 준비하지 못했어요. 잠시 뒤 다시 시도해 주세요.');
  }
}).listen(port, bindAddress, () => console.log(`Math Step preview on port ${port}`));
