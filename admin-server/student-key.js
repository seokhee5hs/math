const key = document.querySelector('#issued-key');
const status = document.querySelector('#copy-status');

document.querySelector('#copy-student-key')?.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(key.value);
    status.textContent = '로그인 키를 복사했습니다.';
  } catch {
    key.focus();
    key.select();
    status.textContent = '선택한 로그인 키를 복사해 학생에게 전달하세요.';
  }
});
