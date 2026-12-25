const icons = {
  home: 'M3 10l9-7 9 7v10h-6v-6H9v6H3z',
  book: 'M12 5v15 M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1z',
  notes: 'M6 3h13v18H6q-3 0-3-3V6q0-3 3-3z M3 17q0-2 3-2h13 M8 7h7 M8 11h5',
  chart: 'M4 4v16h17 M8 16v-4 M13 16V8 M18 16V5',
  school: 'M3 10l9-5 9 5-9 5z M7 13v4q5 4 10 0v-4 M21 10v6',
  cap: 'M2 9l10-5 10 5-10 5z M6 12v5q6 4 12 0v-5 M22 9v6',
  steps: 'M4 19h5v-4h5v-4h5V5 M14 9l5-4 3 4',
  arrow: 'M4 12h15 M13 6l6 6-6 6',
  chevron: 'M9 6l6 6-6 6',
  back: 'M20 12H5 M11 6l-6 6 6 6',
  target: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M12 12h.01',
  check: 'M5 12l5 5L20 7',
  trophy: 'M8 21h8 M12 17v4 M8 4h8v8a4 4 0 0 1-8 0z M8 6H4v3q0 4 4 4 M16 6h4v3q0 4-4 4',
  layers: 'M3 8l9-5 9 5-9 5z M3 12l9 5 9-5 M3 16l9 5 9-5',
  lock: 'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3',
  parabola: 'M4 4q8 29 16 0 M12 3v18 M3 15h18',
  triangle: 'M5 4v15h15z M5 15h4v4',
  circle: 'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M4 12h16 M12 12l5 6',
  scatter: 'M3 3v18h18 M7 16h.01 M10 12h.01 M13 14h.01 M15 7h.01 M19 5h.01',
  spark: 'M12 2q0 10 10 10-10 0-10 10 0-10-10-10 10 0 10-10z',
  close: 'M6 6l12 12 M18 6L6 18'
};

export function paintIcons() {
  document.querySelectorAll('[data-icon]:not(:has(canvas))').forEach(host => {
    const path = icons[host.dataset.icon];
    if (!path) return;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 72;
    canvas.setAttribute('aria-hidden', 'true');
    const ctx = canvas.getContext('2d');
    ctx.scale(3, 3);
    ctx.strokeStyle = getComputedStyle(host).color;
    ctx.lineWidth = host.dataset.icon === 'steps' ? 2.1 : 1.65;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke(new Path2D(path));
    host.append(canvas);
  });
}

export function paintHero() {
  const canvas = document.querySelector('.hero-graph');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  ctx.scale(2, 2);
  const width = 600;
  const height = 306;
  const x0 = 302;
  const y0 = 236;
  const grid = ctx.createRadialGradient(365, 147, 0, 365, 147, 245);
  grid.addColorStop(0, '#7382db65');
  grid.addColorStop(1, '#7382db00');
  ctx.strokeStyle = grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 22; x <= width; x += 28) { ctx.moveTo(x, 0); ctx.lineTo(x, height); }
  for (let y = 12; y <= height; y += 28) { ctx.moveTo(0, y); ctx.lineTo(width, y); }
  ctx.stroke();
  ctx.strokeStyle = '#8695fa87';
  ctx.beginPath();
  ctx.moveTo(70, y0); ctx.lineTo(540, y0); ctx.lineTo(534, y0 - 4);
  ctx.moveTo(540, y0); ctx.lineTo(534, y0 + 4);
  ctx.moveTo(x0, 285); ctx.lineTo(x0, 35); ctx.lineTo(x0 - 4, 41);
  ctx.moveTo(x0, 35); ctx.lineTo(x0 + 4, 41);
  ctx.stroke();
  ctx.fillStyle = '#a4adf6';
  ctx.font = 'italic 15px Georgia';
  ctx.fillText('y', x0 + 10, 40);
  ctx.fillText('x', 545, y0 + 4);
  ctx.fillText('0', x0 - 14, y0 + 15);

  const parabola = (vertexX, vertexY, bend, color, thickness, glow) => {
    ctx.beginPath();
    for (let x = 112; x <= 574; x += 2) {
      const y = vertexY - bend * (x - vertexX) ** 2;
      if (x === 112) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = thickness;
    ctx.shadowColor = color;
    ctx.shadowBlur = glow;
    ctx.stroke();
    ctx.shadowBlur = 0;
  };
  parabola(283, 217, 0.0064, '#6877ce8c', 1.6, 0);
  parabola(350, 206, 0.0087, '#a596ff', 2.8, 13);
  const x = 460;
  const y = 206 - 0.0087 * (x - 350) ** 2;
  ctx.setLineDash([4, 5]);
  ctx.strokeStyle = '#f4ad8b67';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x0, y); ctx.lineTo(x, y); ctx.lineTo(x, y0);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#ffad80';
  ctx.shadowColor = '#ff9a75';
  ctx.shadowBlur = 16;
  ctx.beginPath(); ctx.arc(x, y, 5, 0, 2 * Math.PI); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#ffb58d57';
  ctx.beginPath(); ctx.arc(x, y, 11, 0, 2 * Math.PI); ctx.stroke();

  ctx.fillStyle = '#9dacf6';
  for (const [px, py] of [[106, 99], [516, 68], [501, 179], [181, 70]]) {
    ctx.beginPath(); ctx.arc(px, py, 2, 0, 2 * Math.PI); ctx.fill();
  }
  ctx.strokeStyle = '#9dacf680';
  for (const [px, py] of [[413, 56], [230, 252], [565, 133]]) {
    ctx.beginPath();
    ctx.moveTo(px - 5, py); ctx.lineTo(px + 5, py);
    ctx.moveTo(px, py - 5); ctx.lineTo(px, py + 5);
    ctx.stroke();
  }
}
