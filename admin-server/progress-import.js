const form = document.querySelector('#progress-import');
const status = document.querySelector('#import-status');

form.addEventListener('submit', async event => {
  event.preventDefault();
  const files = [...form.elements.reports.files];
  if (files.length > 50) {
    status.textContent = '한 번에 파일 50개까지 가져올 수 있습니다.';
    return;
  }
  const button = form.querySelector('button');
  button.disabled = true;
  status.textContent = '진도 파일을 확인하는 중입니다.';
  try {
    const reports = await Promise.all(files.map(async file => {
      if (file.size > 8192) return null;
      try {
        return JSON.parse(await file.text());
      } catch {
        return null;
      }
    }));
    const response = await fetch(form.action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(reports)
    });
    if (!response.ok) throw new Error('Progress import failed');
    const counts = await response.json();
    location.assign(`./?${new URLSearchParams(counts)}`);
  } catch {
    status.textContent = '진도 파일을 저장하지 못했습니다. 파일을 선택한 뒤 다시 시도해 주세요.';
    button.disabled = false;
  }
});
