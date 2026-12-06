// Stick Man Wars drawing: the arena, stick men, weapons, crates and effects, all drawn in code.
import { BODY_H, H, HEALTH, JETPACK, LASER, MAX_HP, MEGA, SHIELD, THUNDER, W, WEAPONS, type ArenaMap, type Seen } from './sim';

export interface Look { name: string; color: string; bot: boolean }
export interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number; text?: string; ring?: boolean }
export interface Shot { id: number; x: number; y: number; kind: number; dir: number; vy: number }
export interface Box { id: number; x: number; y: number; kind: number; blink: boolean }
export interface View {
  map: ArenaMap; players: Seen[]; look: (id: number) => Look; me: number;
  shots: Shot[]; boxes: Box[]; particles: Particle[]; time: number;
  cam: { x: number; y: number; z: number };
}

/** Camera that keeps everyone who's alive on screen. */
export function aimCamera(cam: View['cam'], players: Seen[], me: number, sw: number, sh: number, dt: number) {
  const fit = Math.min(sw / W, sh / H);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of players) {
    if (!p.alive) continue;
    const w = p.id === me ? 2 : 1;
    for (let i = 0; i < w; i++) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y - BODY_H); y1 = Math.max(y1, p.y); }
  }
  let tx = W / 2, ty = H / 2, tz = fit;
  if (x0 < Infinity) {
    const pad = 260;
    x0 = Math.max(-100, x0 - pad); x1 = Math.min(W + 100, x1 + pad); y0 = Math.max(-150, y0 - pad); y1 = Math.min(H + 50, y1 + pad * 0.7);
    // small screens (phones) never zoom all the way out, so stick men stay big enough to see
    const minZ = fit * (Math.min(sw, sh) < 520 ? 1.6 : 1);
    tz = Math.min(fit * 2.4, sw / (x1 - x0), sh / (y1 - y0));
    tx = (x0 + x1) / 2; ty = (y0 + y1) / 2;
    const mine = players.find((p) => p.id === me && p.alive);
    if (tz < minZ) {
      tz = minZ;
      if (mine) { tx = mine.x; ty = mine.y - BODY_H; }
    }
    // don't show much past the arena
    const hw = sw / tz / 2, hh = sh / tz / 2;
    tx = hw * 2 >= W + 200 ? W / 2 : Math.max(-100 + hw, Math.min(W + 100 - hw, tx));
    ty = hh * 2 >= H + 200 ? H / 2 : Math.max(-150 + hh, Math.min(H + 50 - hh, ty));
  }
  const k = Math.min(1, dt * 4);
  if (!cam.z) { cam.x = tx; cam.y = ty; cam.z = tz; return; }
  cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k; cam.z += (tz - cam.z) * k;
}

export function draw(ctx: CanvasRenderingContext2D, sw: number, sh: number, v: View) {
  const { map, cam } = v;
  // sky
  const g = ctx.createLinearGradient(0, 0, 0, sh);
  g.addColorStop(0, map.sky[0]); g.addColorStop(1, map.sky[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, sw, sh);
  ctx.save();
  ctx.translate(sw / 2, sh / 2);
  ctx.scale(cam.z, cam.z);
  ctx.translate(-cam.x, -cam.y);
  scenery(ctx, map, v.time, cam);
  for (const q of map.plats) platform(ctx, map, q.x, q.y, q.w, !!q.solid);
  if (map.theme === 'lava') lava(ctx, v.time);
  for (const b of v.boxes) crate(ctx, b, v.time);
  for (const s of v.shots) shot(ctx, s, v.time);
  // others first, you on top
  const order = [...v.players].sort((a, b) => (a.id === v.me ? 1 : 0) - (b.id === v.me ? 1 : 0));
  for (const p of order) if (p.alive) stickMan(ctx, p, v.look(p.id), v.time, p.id === v.me);
  for (const q of v.particles) particle(ctx, q);
  // arrows for anyone off screen
  const hw = sw / cam.z / 2, hh = sh / cam.z / 2;
  for (const p of v.players) {
    if (!p.alive) continue;
    const cy = p.y - BODY_H / 2;
    if (Math.abs(p.x - cam.x) < hw - 10 && Math.abs(cy - cam.y) < hh - 10) continue;
    const ax = Math.max(cam.x - hw + 18 / cam.z, Math.min(cam.x + hw - 18 / cam.z, p.x));
    const ay = Math.max(cam.y - hh + 18 / cam.z, Math.min(cam.y + hh - 18 / cam.z, cy));
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(Math.atan2(cy - ay, p.x - ax));
    ctx.scale(1 / cam.z, 1 / cam.z);
    ctx.fillStyle = v.look(p.id).color;
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -9); ctx.lineTo(-8, 9); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

// ---------- scenery ----------
function hash(n: number) { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); }

function scenery(ctx: CanvasRenderingContext2D, map: ArenaMap, t: number, cam: View['cam']) {
  const par = (k: number) => ctx.translate((cam.x - W / 2) * k, (cam.y - H / 2) * k);
  if (map.theme === 'city') {
    ctx.save(); par(0.5);
    ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(1260, 210, 70, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 26; i++) {
      const x = -300 + i * 90, h = 180 + hash(i) * 320;
      ctx.fillStyle = '#2b2f55'; ctx.fillRect(x, 900 - h, 80, h + 400);
      ctx.fillStyle = 'rgba(255, 214, 120, .5)';
      for (let wy = 900 - h + 18; wy < 880; wy += 34) for (let wx = x + 12; wx < x + 70; wx += 22) if (hash(wx * 3 + wy) > 0.55) ctx.fillRect(wx, wy, 9, 14);
    }
    ctx.restore();
    // the buildings you stand on
    for (const q of map.plats) if (q.solid) {
      ctx.fillStyle = '#3f4470'; ctx.fillRect(q.x + 10, q.y, q.w - 20, 600);
      ctx.fillStyle = 'rgba(255, 220, 140, .55)';
      for (let wy = q.y + 40; wy < q.y + 600; wy += 46) for (let wx = q.x + 30; wx < q.x + q.w - 40; wx += 44) if (hash(wx + wy * 7) > 0.4) ctx.fillRect(wx, wy, 16, 22);
    }
  } else if (map.theme === 'lava') {
    ctx.save(); par(0.4);
    ctx.fillStyle = '#4a1a14';
    ctx.beginPath(); ctx.moveTo(-400, 900); ctx.lineTo(300, 260); ctx.lineTo(520, 300); ctx.lineTo(900, 900); ctx.fill();
    ctx.beginPath(); ctx.moveTo(700, 900); ctx.lineTo(1250, 180); ctx.lineTo(1380, 200); ctx.lineTo(2000, 900); ctx.fill();
    ctx.fillStyle = '#ff6a1a';
    ctx.beginPath(); ctx.ellipse(1315, 186, 66, 12, 0, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 6; i++) {
      const k = (t * 0.3 + i / 6) % 1;
      ctx.fillStyle = `rgba(80, 60, 60, ${0.5 * (1 - k)})`;
      ctx.beginPath(); ctx.arc(1315 + Math.sin(i * 2 + t) * 30 * k, 170 - k * 220, 20 + k * 50, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    const q = map.plats[0];
    ctx.fillStyle = '#3b2622';
    ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x + q.w, q.y); ctx.lineTo(q.x + q.w - 120, q.y + 140); ctx.lineTo(q.x + q.w / 2, q.y + 230); ctx.lineTo(q.x + 120, q.y + 140); ctx.fill();
  } else if (map.theme === 'sky') {
    ctx.save(); par(0.3);
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    for (let i = 0; i < 9; i++) {
      const x = ((hash(i) * 2200 + t * (8 + i * 2)) % 2400) - 400, y = 80 + hash(i + 9) * 500;
      for (let j = 0; j < 4; j++) { ctx.beginPath(); ctx.arc(x + j * 40, y + (j % 2) * -16, 34, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.restore();
    for (const q of map.plats) if (q.solid) {
      ctx.fillStyle = '#8a5a32';
      ctx.beginPath(); ctx.moveTo(q.x, q.y + 20); ctx.lineTo(q.x + q.w, q.y + 20); ctx.lineTo(q.x + q.w * 0.6, q.y + 150); ctx.lineTo(q.x + q.w * 0.45, q.y + 190); ctx.lineTo(q.x + q.w * 0.3, q.y + 120); ctx.fill();
    }
  } else {
    ctx.save(); par(0.35);
    for (let i = 0; i < 18; i++) {
      const x = -300 + i * 130, h = 380 + hash(i) * 260;
      ctx.fillStyle = '#16503c'; ctx.fillRect(x + 50, 900 - h, 26, h);
      ctx.fillStyle = i % 2 ? '#1f6b45' : '#24774c';
      ctx.beginPath(); ctx.arc(x + 63, 900 - h, 90, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    // trunks holding up the treehouse
    ctx.fillStyle = '#5a3a20';
    ctx.fillRect(240, 600, 24, 200); ctx.fillRect(1340, 600, 24, 200); ctx.fillRect(790, 250, 30, 550);
    ctx.fillStyle = '#2f8a4a';
    ctx.beginPath(); ctx.arc(805, 200, 120, Math.PI, 0); ctx.fill();
  }
}

function platform(ctx: CanvasRenderingContext2D, map: ArenaMap, x: number, y: number, w: number, solid: boolean) {
  const top = { city: '#9aa0c8', lava: '#5b4038', sky: '#5fc24a', forest: '#6b8f3a' }[map.theme];
  const side = { city: '#555b85', lava: '#2e1e1a', sky: '#7a4f2c', forest: '#7a5230' }[map.theme];
  if (solid) {
    ctx.fillStyle = side; ctx.fillRect(x, y, w, 26);
    ctx.fillStyle = top; ctx.fillRect(x, y, w, 9);
    if (map.theme === 'lava') { ctx.fillStyle = '#ff7a2a'; for (let i = x + 30; i < x + w - 30; i += 90) ctx.fillRect(i, y + 12, 30, 3); }
  } else {
    ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(x + 4, y + 14, w - 8, 6);
    ctx.fillStyle = side; ctx.fillRect(x, y, w, 14);
    ctx.fillStyle = top; ctx.fillRect(x, y, w, 5);
    ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 2;
    for (let i = x + 40; i < x + w; i += 40) { ctx.beginPath(); ctx.moveTo(i, y + 5); ctx.lineTo(i, y + 14); ctx.stroke(); }
  }
}

function lava(ctx: CanvasRenderingContext2D, t: number) {
  const y = 980;
  const g = ctx.createLinearGradient(0, y - 40, 0, y + 200);
  g.addColorStop(0, '#ffb02a'); g.addColorStop(0.3, '#ff4d1a'); g.addColorStop(1, '#7a1408');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(-600, y + 400);
  for (let x = -600; x <= W + 600; x += 40) ctx.lineTo(x, y + Math.sin(x * 0.02 + t * 2) * 10);
  ctx.lineTo(W + 600, y + 400); ctx.fill();
}

// ---------- things ----------
const CRATE_ICON: Record<number, string> = { [HEALTH]: '❤️', [JETPACK]: '🎒', [SHIELD]: '🛡️' };
function crate(ctx: CanvasRenderingContext2D, b: Box, t: number) {
  if (b.blink && Math.floor(t * 8) % 2) return;
  ctx.save();
  ctx.translate(b.x, b.y - 17);
  const special = b.kind >= 10;
  ctx.fillStyle = special ? '#e9f2ff' : '#c58a45';
  ctx.strokeStyle = special ? '#6a8cc8' : '#7a4f22';
  ctx.lineWidth = 3;
  ctx.fillRect(-17, -17, 34, 34); ctx.strokeRect(-17, -17, 34, 34);
  if (!special) { ctx.beginPath(); ctx.moveTo(-17, -17); ctx.lineTo(17, 17); ctx.moveTo(17, -17); ctx.lineTo(-17, 17); ctx.stroke(); }
  ctx.font = '20px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(CRATE_ICON[b.kind] ?? WEAPONS[b.kind]?.icon ?? '?', 0, 1);
  ctx.restore();
}

function shot(ctx: CanvasRenderingContext2D, s: Shot, t: number) {
  const w = WEAPONS[s.kind];
  ctx.save();
  ctx.translate(s.x, s.y);
  if (w.ranged === 'bullet') {
    ctx.strokeStyle = s.kind === MEGA ? '#ff5af0' : '#ffe14a'; ctx.lineWidth = s.kind === MEGA ? 5 : 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-s.dir * 18, 0); ctx.lineTo(0, 0); ctx.stroke();
  } else if (w.ranged === 'rocket') {
    ctx.scale(s.dir, 1);
    ctx.fillStyle = `rgba(255, ${150 + Math.sin(t * 40) * 60}, 40, .9)`;
    ctx.beginPath(); ctx.moveTo(-14, -5); ctx.lineTo(-30 - Math.random() * 10, 0); ctx.lineTo(-14, 5); ctx.fill();
    ctx.fillStyle = '#6b7280'; ctx.fillRect(-14, -5, 20, 10);
    ctx.fillStyle = '#e64545'; ctx.beginPath(); ctx.moveTo(6, -5); ctx.lineTo(14, 0); ctx.lineTo(6, 5); ctx.fill();
  } else {
    ctx.rotate(Math.atan2(s.vy, s.dir * 950));
    ctx.strokeStyle = '#8a5a32'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-26, 0); ctx.lineTo(14, 0); ctx.stroke();
    ctx.fillStyle = '#c9ced8'; ctx.beginPath(); ctx.moveTo(14, -5); ctx.lineTo(24, 0); ctx.lineTo(14, 5); ctx.fill();
  }
  ctx.restore();
}

function particle(ctx: CanvasRenderingContext2D, q: Particle) {
  const a = Math.max(0, q.life / q.max);
  ctx.globalAlpha = Math.min(1, a * 1.5);
  if (q.text) {
    ctx.font = `900 ${q.size}px system-ui, sans-serif`; ctx.textAlign = 'center';
    ctx.lineWidth = 4; ctx.strokeStyle = '#1b1b26'; ctx.strokeText(q.text, q.x, q.y);
    ctx.fillStyle = q.color; ctx.fillText(q.text, q.x, q.y);
  } else if (q.ring) {
    ctx.strokeStyle = q.color; ctx.lineWidth = 6 * a;
    ctx.beginPath(); ctx.arc(q.x, q.y, q.size * (1 - a) + 8, 0, Math.PI * 2); ctx.stroke();
  } else {
    ctx.fillStyle = q.color;
    ctx.beginPath(); ctx.arc(q.x, q.y, q.size * (0.4 + a * 0.6), 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---------- stick men ----------
const limb = (ctx: CanvasRenderingContext2D, x: number, y: number, len: number, ang: number) => {
  const ex = x + Math.sin(ang) * len, ey = y + Math.cos(ang) * len;
  ctx.moveTo(x, y); ctx.lineTo(ex, ey);
  return { x: ex, y: ey };
};

export function stickMan(ctx: CanvasRenderingContext2D, p: Seen, look: Look, t: number, me: boolean) {
  ctx.save();
  ctx.translate(p.x, p.y);
  if (p.safe && Math.floor(t * 10) % 2) ctx.globalAlpha = 0.45;
  const f = p.face;
  const running = p.ground && Math.abs(p.vx) > 40;
  const ph = t * 14 + p.id;
  const lean = p.hurt ? -0.35 * f : running ? 0.12 * f * Math.sign(p.vx) * f : 0;
  const hip = { x: 0, y: -32 };
  const neck = { x: Math.sin(lean) * 26, y: -32 - Math.cos(lean) * 26 };
  ctx.strokeStyle = '#1b1b26'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // shadow outline then color, so stick men stand out on any background
  for (const pass of [0, 1]) {
    ctx.strokeStyle = pass ? look.color : '#1b1b26';
    ctx.lineWidth = pass ? 4.5 : 8;
    ctx.beginPath();
    // legs
    if (p.ground) {
      const s = running ? Math.sin(ph) * 0.75 : 0.18;
      const k1 = limb(ctx, hip.x, hip.y, 17, s); limb(ctx, k1.x, k1.y, 16, s * 0.4 - (running ? 0.2 * f : 0));
      const k2 = limb(ctx, hip.x, hip.y, 17, -s); limb(ctx, k2.x, k2.y, 16, -s * 0.4 - (running ? 0.2 * f : 0));
    } else {
      const k1 = limb(ctx, hip.x, hip.y, 16, 0.9 * f); limb(ctx, k1.x, k1.y, 15, -0.3 * f);
      const k2 = limb(ctx, hip.x, hip.y, 16, -0.2 * f); limb(ctx, k2.x, k2.y, 15, -0.9 * f);
    }
    // body
    ctx.moveTo(hip.x, hip.y); ctx.lineTo(neck.x, neck.y);
    // back arm
    const sw = running ? Math.sin(ph + Math.PI) * 0.8 : 0.3;
    const b1 = limb(ctx, neck.x, neck.y + 4, 14, -sw * f - 0.2 * f); limb(ctx, b1.x, b1.y, 13, -sw * f * 0.5);
    ctx.stroke();
  }
  // front arm and weapon
  const atk = p.atkAge < 0.25;
  const w = WEAPONS[p.weapon];
  const armAng = atk ? (w.ranged ? Math.PI / 2 : Math.PI / 2 + (0.6 - p.atkAge * 6) * 1.4) * f
    : w.ranged ? 1.2 * f : running ? Math.sin(ph) * 0.8 * f + 0.2 * f : 0.5 * f;
  const sh = { x: neck.x, y: neck.y + 4 };
  const hand = { x: sh.x + Math.sin(armAng) * 26, y: sh.y + Math.cos(armAng) * 26 };
  for (const pass of [0, 1]) {
    ctx.strokeStyle = pass ? look.color : '#1b1b26';
    ctx.lineWidth = pass ? 4.5 : 8;
    ctx.beginPath(); ctx.moveTo(sh.x, sh.y); ctx.lineTo(hand.x, hand.y); ctx.stroke();
  }
  weapon(ctx, p.weapon, hand.x, hand.y, armAng, f, atk, t);
  // head
  const hx = neck.x + Math.sin(lean) * 11, hy = neck.y - 11;
  ctx.fillStyle = look.color; ctx.strokeStyle = '#1b1b26'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(hx, hy, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(hx + 4 * f, hy - 2, 3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1b1b26';
  ctx.beginPath(); ctx.arc(hx + 5 * f, hy - 2, 1.5, 0, Math.PI * 2); ctx.fill();
  if (p.hurt) { ctx.strokeStyle = '#1b1b26'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(hx + 1 * f, hy + 5); ctx.lineTo(hx + 7 * f, hy + 4); ctx.stroke(); }
  // jetpack
  if (p.jet) {
    ctx.fillStyle = '#9aa3b5'; ctx.fillRect(neck.x - 14 * f - 5, neck.y + 2, 10, 20);
    if (!p.ground) { ctx.fillStyle = `rgba(255, ${140 + Math.random() * 90}, 40, .9)`; ctx.beginPath(); ctx.moveTo(neck.x - 14 * f - 5, neck.y + 22); ctx.lineTo(neck.x - 14 * f, neck.y + 34 + Math.random() * 12); ctx.lineTo(neck.x - 14 * f + 5, neck.y + 22); ctx.fill(); }
  }
  ctx.globalAlpha = 1;
  if (p.shield) {
    ctx.strokeStyle = `rgba(120, 200, 255, ${0.6 + Math.sin(t * 8) * 0.2})`; ctx.lineWidth = 3;
    ctx.fillStyle = 'rgba(120, 200, 255, .15)';
    ctx.beginPath(); ctx.ellipse(0, -BODY_H / 2 - 4, 30, 46, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  // name and health
  const ty = -BODY_H - 22;
  ctx.font = `800 ${me ? 14 : 13}px system-ui, sans-serif`; ctx.textAlign = 'center';
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.7)';
  const label = (me ? '▼ ' : '') + look.name;
  ctx.strokeText(label, 0, ty - 8); ctx.fillStyle = me ? '#fff' : look.color; ctx.fillText(label, 0, ty - 8);
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(-24, ty - 2, 48, 7);
  const hpk = Math.max(0, p.hp) / MAX_HP;
  ctx.fillStyle = hpk > 0.5 ? '#5ee06a' : hpk > 0.25 ? '#ffc93c' : '#ff4d4d';
  ctx.fillRect(-23, ty - 1, 46 * hpk, 5);
  ctx.restore();
}

function weapon(ctx: CanvasRenderingContext2D, wi: number, x: number, y: number, ang: number, f: number, atk: boolean, t: number) {
  if (wi === 0) {
    ctx.fillStyle = '#1b1b26'; ctx.beginPath(); ctx.arc(x, y, atk ? 5 : 4, 0, Math.PI * 2); ctx.fill();
    return;
  }
  const w = WEAPONS[wi];
  ctx.save();
  ctx.translate(x, y);
  // guns point straight ahead; everything else is held up along the swing
  if (w.ranged === 'bullet' || w.ranged === 'rocket') ctx.scale(f, 1);
  else ctx.rotate(Math.PI - ang - Math.PI / 2 * f);
  ctx.lineCap = 'round';
  if (w.ranged === 'bullet') {
    ctx.fillStyle = wi === MEGA ? '#c43ab8' : '#4b5563';
    ctx.fillRect(-2, -5, wi === MEGA ? 30 : 22, 9);
    ctx.fillStyle = '#222'; ctx.fillRect(-2, 2, 7, 10);
    if (wi === MEGA) { ctx.fillStyle = '#ff9af5'; ctx.fillRect(10, -3, 14, 3); }
  } else if (w.ranged === 'rocket') {
    ctx.fillStyle = '#556b2f'; ctx.fillRect(-18, -7, 44, 13);
    ctx.fillStyle = '#e64545'; ctx.fillRect(22, -7, 5, 13);
  } else if (w.ranged === 'spear') {
    ctx.strokeStyle = '#8a5a32'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, 14); ctx.lineTo(0, -40); ctx.stroke();
    ctx.fillStyle = '#c9ced8'; ctx.beginPath(); ctx.moveTo(-5, -40); ctx.lineTo(0, -52); ctx.lineTo(5, -40); ctx.fill();
  } else if (wi === 2 || wi === THUNDER) {
    ctx.strokeStyle = '#7a4f22'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(0, -40); ctx.stroke();
    ctx.fillStyle = wi === THUNDER ? '#3a4a8a' : '#6b7280';
    ctx.fillRect(-14, -54, 28, 18);
    if (wi === THUNDER) {
      ctx.strokeStyle = `rgba(140, 220, 255, ${0.5 + Math.sin(t * 30) * 0.5})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-10, -58); ctx.lineTo(-3, -64); ctx.lineTo(2, -58); ctx.lineTo(9, -66); ctx.stroke();
    }
  } else {
    // swords
    const laser = wi === LASER;
    ctx.strokeStyle = '#3b3b48'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, 8); ctx.lineTo(0, -4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-8, -4); ctx.lineTo(8, -4); ctx.stroke();
    if (laser) { ctx.shadowColor = '#4af2ff'; ctx.shadowBlur = 14; }
    ctx.strokeStyle = laser ? '#9ff8ff' : '#d8dde6'; ctx.lineWidth = laser ? 6 : 5;
    ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(0, laser ? -74 : -58); ctx.stroke();
  }
  ctx.restore();
  if (atk && !w.ranged && wi !== 0) {
    // a swoosh
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(x - 10 * f, y - 4, w.reach * 0.7, f > 0 ? -1.2 : Math.PI - 0.6, f > 0 ? 0.6 : Math.PI + 1.2); ctx.stroke();
  }
}

