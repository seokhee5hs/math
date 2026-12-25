# 관리자 서버

이 브랜치에는 학생용 웹앱과 관리자 서버 소스가 함께 있습니다. GitHub Pages는 `main`에서 학생용 웹앱을 배포합니다.

Node.js 22 이상, Playwright, `/usr/bin/chromium`이 있는 Linux 환경이 필요합니다. 저장소 루트에서 `npm install --no-save --package-lock=false playwright`로 Playwright를 설치합니다. 서명 키는 학생용 웹앱의 `student-verification-key.js`와 짝을 이루는 기존 키를 사용합니다.

```sh
MATH_STUDENT_KEY_FILE=/private/student-signing-key.pem node admin-server/server.mjs 3000
```

기본 주소는 `127.0.0.1:3000`입니다. 웹으로 접속을 열 때는 소유자 인증을 적용한 프록시를 거쳐야 합니다. 현재 운영 화면에는 Codex Cloud 미리보기의 소유자 인증이 적용됩니다.

학생 명단, 진도, 서명 키는 Git에서 제외되는 `admin-server/.data/`에 보관할 수 있습니다. `MATH_STUDENTS_DIR`과 `MATH_PROGRESS_DIR`로 기록 저장 위치를 지정할 수 있습니다.
