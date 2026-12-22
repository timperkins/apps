// Writes the PWA icons (a baby face on pink) as PNGs without any image dependency.
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

// A round baby face on a pink field, drawn per pixel; the margins keep it inside the maskable safe zone.
function color(gx, gy) {
  const d = (x, y) => Math.hypot(gx - x, gy - y);
  if (d(16, 17) < 9.5) {
    if (d(12.5, 15.5) < 1.3 || d(19.5, 15.5) < 1.3) return [59, 42, 26];
    if (gy > 19.2 && gy < 21 && Math.abs(gx - 16) < 3.2 - (gy - 19.2)) return [211, 47, 47];
    if (d(11, 19.5) < 1.6 || d(21, 19.5) < 1.6) return [255, 170, 170];
    return [255, 224, 189];
  }
  if (d(16, 7.2) < 1.6) return [255, 224, 189];
  return [255, 93, 115];
}

function png(size) {
  const scale = size / 32;
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b] = color(x / scale, y / scale);
      const o = y * (size * 3 + 1) + 1 + x * 3;
      raw[o] = r;
      raw[o + 1] = g;
      raw[o + 2] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const [name, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]]) {
  writeFileSync(new URL(`../public/${name}`, import.meta.url), png(size));
}
console.log('icons written');
