// Procedural canvas textures: no image files anywhere in the game.
import * as THREE from 'three';

function canvas(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void, repeat?: [number, number]) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

const cache = new Map<string, THREE.Texture>();
function cached(key: string, make: () => THREE.Texture) {
  let t = cache.get(key);
  if (!t) {
    t = make();
    cache.set(key, t);
  }
  return t;
}

// Warm honey-colored floorboards.
export const woodFloor = (rx: number, ry: number, tint: [number, number, number] = [196, 140, 88]) =>
  canvas(
    512,
    512,
    (g) => {
      const rows = 8;
      for (let r = 0; r < rows; r++) {
        let x = -((r * 137) % 256);
        while (x < 512) {
          const len = 180 + ((r * 31 + x) % 140);
          const shade = 0.85 + ((r * 13 + Math.floor(x)) % 7) * 0.025;
          g.fillStyle = `rgb(${Math.round(tint[0] * shade)},${Math.round(tint[1] * shade)},${Math.round(tint[2] * shade)})`;
          g.fillRect(x, r * 64, len, 64);
          g.strokeStyle = 'rgba(80,45,20,0.18)';
          for (let i = 0; i < 6; i++) {
            g.beginPath();
            const yy = r * 64 + 8 + i * 9 + Math.sin(x + i) * 2;
            g.moveTo(x + 4, yy);
            g.bezierCurveTo(x + len / 3, yy + 3, x + (2 * len) / 3, yy - 3, x + len - 4, yy);
            g.stroke();
          }
          g.fillStyle = 'rgba(60,30,10,0.45)';
          g.fillRect(x, r * 64, 2, 64);
          x += len;
        }
        g.fillStyle = 'rgba(60,30,10,0.35)';
        g.fillRect(0, r * 64, 512, 2);
      }
    },
    [rx, ry],
  );

export const marble = (rx: number, ry: number) =>
  canvas(
    512,
    512,
    (g) => {
      g.fillStyle = '#f7f3ee';
      g.fillRect(0, 0, 512, 512);
      g.strokeStyle = 'rgba(190,170,150,0.35)';
      g.lineWidth = 1.5;
      for (let i = 0; i < 18; i++) {
        g.beginPath();
        let x = (i * 97) % 512;
        let y = 0;
        g.moveTo(x, y);
        while (y < 512) {
          x += Math.sin(y * 0.03 + i) * 12;
          y += 16;
          g.lineTo(x, y);
        }
        g.stroke();
      }
      g.strokeStyle = 'rgba(212,175,55,0.6)';
      g.lineWidth = 3;
      g.strokeRect(0, 0, 512, 512);
    },
    [rx, ry],
  );

export const wallpaper = (color: string, stripe: string, rx: number) =>
  canvas(
    256,
    256,
    (g) => {
      g.fillStyle = color;
      g.fillRect(0, 0, 256, 256);
      g.fillStyle = stripe;
      for (let x = 0; x < 256; x += 32) g.fillRect(x, 0, 12, 256);
      g.fillStyle = 'rgba(255,255,255,0.35)';
      for (let x = 16; x < 256; x += 64) {
        for (let y = 20; y < 256; y += 64) {
          g.beginPath();
          g.arc(x + 6, y, 4, 0, Math.PI * 2);
          g.fill();
        }
      }
    },
    [rx, 1],
  );

export const carpet = (color: string, dot: string, rx: number, ry: number) =>
  canvas(
    128,
    128,
    (g) => {
      g.fillStyle = color;
      g.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 900; i++) {
        g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)';
        g.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
      }
      g.fillStyle = dot;
      for (let x = 16; x < 128; x += 32)
        for (let y = 16; y < 128; y += 32) {
          g.beginPath();
          g.arc(x + ((y / 32) % 2) * 16, y, 3, 0, Math.PI * 2);
          g.fill();
        }
    },
    [rx, ry],
  );

// The big alphabet play rug.
export const playRug = () =>
  cached('rug', () =>
    canvas(1024, 600, (g) => {
      const colors = ['#ff8a80', '#ffd180', '#ffff8d', '#b9f6ca', '#80d8ff', '#b388ff'];
      const size = 100;
      for (let x = 0; x < 1024; x += size) {
        for (let y = 0; y < 600; y += size) {
          g.fillStyle = colors[((x + y) / size) % colors.length];
          g.fillRect(x, y, size, size);
          g.strokeStyle = 'rgba(0,0,0,0.12)';
          g.lineWidth = 3;
          g.strokeRect(x + 2, y + 2, size - 4, size - 4);
          g.fillStyle = 'rgba(255,255,255,0.85)';
          g.font = 'bold 54px system-ui, sans-serif';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(String.fromCharCode(65 + (((x / size) * 7 + (y / size) * 3) % 26)), x + size / 2, y + size / 2 + 3);
        }
      }
      g.strokeStyle = '#5c3b8a';
      g.lineWidth = 14;
      g.strokeRect(7, 7, 1010, 586);
    }),
  );

// A onesie print: plain, stripes, dots, stars or hearts on a base color.
export function onesie(base: string, accent: string, pattern: number) {
  return cached(`onesie-${base}-${accent}-${pattern}`, () =>
    canvas(128, 128, (g) => {
      g.fillStyle = base;
      g.fillRect(0, 0, 128, 128);
      g.fillStyle = accent;
      if (pattern === 1) for (let y = 0; y < 128; y += 20) g.fillRect(0, y, 128, 8);
      if (pattern === 2) {
        for (let x = 8; x < 128; x += 24)
          for (let y = 8; y < 128; y += 24) {
            g.beginPath();
            g.arc(x + ((y / 24) % 2) * 12, y, 5, 0, Math.PI * 2);
            g.fill();
          }
      }
      if (pattern === 3 || pattern === 4) {
        g.font = '20px sans-serif';
        g.textAlign = 'center';
        for (let x = 14; x < 128; x += 32)
          for (let y = 20; y < 128; y += 32) g.fillText(pattern === 3 ? '★' : '♥', x + ((y / 32) % 2) * 16, y);
      }
    }),
  );
}

export const cardboard = () =>
  cached('box', () =>
    canvas(128, 128, (g) => {
      g.fillStyle = '#c79a5b';
      g.fillRect(0, 0, 128, 128);
      g.fillStyle = '#e8d6a8';
      g.fillRect(56, 0, 16, 128);
      g.fillStyle = 'rgba(0,0,0,0.5)';
      g.font = 'bold 14px sans-serif';
      g.fillText('DIAPERS', 10, 40);
      g.fillText('FORMULA', 10, 100);
    }),
  );

export function sign(text: string, sub: string, bg: string, fg: string, w = 512, h = 160) {
  return canvas(w, h, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = fg;
    g.lineWidth = 8;
    g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `900 ${Math.round(h * 0.34)}px system-ui, sans-serif`;
    g.fillText(text, w / 2, h * 0.4);
    g.font = `700 ${Math.round(h * 0.18)}px system-ui, sans-serif`;
    g.fillText(sub, w / 2, h * 0.75);
  });
}

export function poster(emoji: string, caption: string, bg: string) {
  return canvas(128, 160, (g) => {
    g.fillStyle = '#6d4c33';
    g.fillRect(0, 0, 128, 160);
    g.fillStyle = bg;
    g.fillRect(8, 8, 112, 144);
    g.font = '60px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(emoji, 64, 66);
    g.fillStyle = '#333';
    g.font = 'bold 12px system-ui, sans-serif';
    g.fillText(caption, 64, 130);
  });
}

export const grass = () =>
  canvas(
    256,
    256,
    (g) => {
      g.fillStyle = '#6fa553';
      g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 3000; i++) {
        g.fillStyle = Math.random() < 0.5 ? 'rgba(40,90,30,0.25)' : 'rgba(160,210,110,0.25)';
        g.fillRect(Math.random() * 256, Math.random() * 256, 2, 4);
      }
    },
    [30, 20],
  );

export const concrete = () =>
  canvas(
    256,
    256,
    (g) => {
      g.fillStyle = '#c9c5be';
      g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 1500; i++) {
        g.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.08)';
        g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
      }
      g.fillStyle = 'rgba(0,0,0,0.18)';
      g.fillRect(0, 0, 256, 3);
      g.fillRect(0, 0, 3, 256);
    },
    [26, 2],
  );

// Warm vertical wood paneling, like a 70s den.
export const woodPanel = (rx: number) =>
  canvas(
    512,
    256,
    (g) => {
      const boards = 8;
      for (let i = 0; i < boards; i++) {
        const shade = 0.82 + ((i * 7) % 5) * 0.05;
        g.fillStyle = `rgb(${Math.round(176 * shade)},${Math.round(112 * shade)},${Math.round(62 * shade)})`;
        g.fillRect(i * 64, 0, 64, 256);
        g.strokeStyle = 'rgba(90,50,20,0.22)';
        for (let k = 0; k < 5; k++) {
          g.beginPath();
          const x = i * 64 + 8 + k * 11;
          g.moveTo(x, 0);
          g.bezierCurveTo(x + 4, 80, x - 4, 170, x + 2, 256);
          g.stroke();
        }
        g.fillStyle = 'rgba(50,25,8,0.55)';
        g.fillRect(i * 64, 0, 3, 256);
      }
    },
    [rx, 1],
  );

// A mid-century rug in oranges, browns and teal.
export const retroRug = () =>
  cached('retroRug', () =>
    canvas(1024, 640, (g) => {
      g.fillStyle = '#f3e3c3';
      g.fillRect(0, 0, 1024, 640);
      const blobs = ['#e8741e', '#8a4b22', '#f2b134', '#1f6f78', '#c4421a', '#5a3a22'];
      for (let i = 0; i < 26; i++) {
        g.fillStyle = blobs[i % blobs.length];
        g.beginPath();
        const x = (i * 211) % 1024;
        const y = (i * 137) % 640;
        g.ellipse(x, y, 60 + ((i * 17) % 70), 34 + ((i * 29) % 50), (i * 0.7) % 3, 0, Math.PI * 2);
        g.fill();
      }
      g.strokeStyle = '#5a3a22';
      g.lineWidth = 26;
      g.strokeRect(13, 13, 998, 614);
      g.strokeStyle = '#e8741e';
      g.lineWidth = 8;
      g.strokeRect(40, 40, 944, 560);
    }),
  );

// A big, bold abstract painting.
export const painting = () =>
  cached('painting', () =>
    canvas(512, 384, (g) => {
      const bands = ['#2e7d5b', '#f2b134', '#e8741e', '#1f6f78', '#c4421a', '#9ccc65'];
      g.fillStyle = '#f4e6c8';
      g.fillRect(0, 0, 512, 384);
      for (let i = 0; i < 14; i++) {
        g.fillStyle = bands[i % bands.length];
        g.globalAlpha = 0.85;
        g.fillRect((i * 83) % 460, (i * 59) % 330, 60 + ((i * 31) % 120), 40 + ((i * 47) % 110));
      }
      g.globalAlpha = 1;
      g.fillStyle = '#c4421a';
      g.beginPath();
      g.ellipse(300, 150, 40, 90, 0.2, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#f2b134';
      g.beginPath();
      g.arc(300, 70, 34, 0, Math.PI * 2);
      g.fill();
    }),
  );
