// A full-screen canvas with a frame loop and multi-touch pointers, shared by every game.

export interface Game {
  resize(width: number, height: number): void;
  update(dt: number): void;
  draw(ctx: CanvasRenderingContext2D): void;
  down(id: number, x: number, y: number): void;
  move(id: number, x: number, y: number): void;
  up(id: number): void;
}

const MAX_PIXEL_RATIO = 2;

export function runGame(host: HTMLElement, game: Game): () => void {
  const canvas = document.createElement('canvas');
  canvas.className = 'stage';
  host.append(canvas);
  const ctx = canvas.getContext('2d')!;

  let scale = 1;
  const fit = () => {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    scale = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    game.resize(width, height);
  };
  fit();
  const observer = new ResizeObserver(fit);
  observer.observe(canvas);

  const down = new Set<number>();
  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    down.add(event.pointerId);
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // The pointer is already gone; its up event still arrives.
    }
    game.down(event.pointerId, event.offsetX, event.offsetY);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (down.has(event.pointerId)) game.move(event.pointerId, event.offsetX, event.offsetY);
  });
  const release = (event: PointerEvent) => {
    if (down.delete(event.pointerId)) game.up(event.pointerId);
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    canvas.addEventListener(type, release);
  }

  let last = performance.now();
  let frame = requestAnimationFrame(function tick(now) {
    // Capped so that nothing jumps when the tab comes back.
    const dt = Math.min(Math.max(now - last, 0) / 1000, 1 / 20);
    last = now;
    game.update(dt);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    game.draw(ctx);
    frame = requestAnimationFrame(tick);
  });

  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    canvas.remove();
  };
}
