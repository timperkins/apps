// The 3D games use three.js, which needs WebGL 2. Some older iPads and Chromebooks (or a blocked
// graphics card) don't have it. Check first and show a friendly message instead of a stuck screen.

let cached: boolean | null = null;

/** True when this device can make a WebGL 2 picture. */
export function hasWebGL2(): boolean {
  if (cached !== null) return cached;
  try {
    const cv = document.createElement('canvas');
    const gl = cv.getContext('webgl2');
    cached = !!gl;
    // Give the test context back straight away: phones only allow a few at once.
    (gl?.getExtension('WEBGL_lose_context') as { loseContext(): void } | null)?.loseContext();
  } catch {
    cached = false;
  }
  return cached;
}

/** Fills `root` with a "can't show 3D here" card and a Back button. Returns the cleanup. */
export function showNo3D(root: HTMLElement, title: string, onBack: () => void): () => void {
  root.innerHTML = `
    <div style="position:absolute;inset:0;display:grid;place-items:center;background:#2a2f3c;color:#fff;font:500 18px system-ui,sans-serif;padding:20px">
      <div style="max-width:480px;text-align:center;line-height:1.45">
        <div style="font-size:54px">🖥️</div>
        <b style="font-size:24px">${title} needs 3D graphics</b>
        <p style="margin:10px 0 18px">This device or browser can’t show the 3D picture (WebGL 2). Try updating the browser, or play on a newer computer or tablet. All the 2D games still work here.</p>
        <button data-a="back" style="font:700 18px system-ui,sans-serif;padding:10px 22px;border:0;border-radius:12px;background:#ffd36a;color:#3a2416;cursor:pointer">← Back</button>
      </div>
    </div>`;
  if (getComputedStyle(root).position === 'static') root.style.position = 'relative';
  root.querySelector<HTMLElement>('[data-a="back"]')!.onclick = onBack;
  return () => { root.innerHTML = ''; };
}
