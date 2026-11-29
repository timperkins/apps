// Sometimes it rains or snows over the cabin on the game picker (Owen's page 3).
// Returns a stop function. Picks rain, snow or a clear night at random each time.

export type Weather = 'rain' | 'snow' | 'clear';

export function pickWeather(): Weather {
  const r = Math.random();
  return r < 0.35 ? 'rain' : r < 0.7 ? 'snow' : 'clear';
}

export function startWeather(host: HTMLElement, kind: Weather): () => void {
  if (kind === 'clear') return () => {};
  const canvas = document.createElement('canvas');
  canvas.className = 'weather';
  host.appendChild(canvas);
  const ctx = canvas.getContext('2d')!;
  let w = 0, h = 0;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const resize = () => {
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize);

  const count = kind === 'rain' ? Math.round(Math.min(260, (w * h) / 5000)) : Math.round(Math.min(180, (w * h) / 8000));
  const drops = Array.from({ length: count }, () => ({
    x: Math.random() * w,
    y: Math.random() * h,
    s: 0.5 + Math.random(), // size / speed factor
    p: Math.random() * Math.PI * 2, // snow sway phase
  }));

  let raf = 0;
  let last = performance.now();
  const frame = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, w, h);
    if (kind === 'rain') {
      ctx.strokeStyle = 'rgba(180,200,255,.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (const d of drops) {
        d.y += 700 * d.s * dt;
        d.x -= 120 * d.s * dt;
        if (d.y > h) { d.y = -20; d.x = Math.random() * (w + 100); }
        if (d.x < -20) d.x = w + 20;
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x + 3 * d.s, d.y - 16 * d.s);
      }
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      for (const d of drops) {
        d.p += dt * 1.5;
        d.y += 40 * d.s * dt;
        d.x += Math.sin(d.p) * 18 * dt;
        if (d.y > h + 5) { d.y = -5; d.x = Math.random() * w; }
        ctx.beginPath();
        ctx.arc(d.x, d.y, 1.2 + 1.6 * d.s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', resize);
    canvas.remove();
  };
}
