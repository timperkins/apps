// Decorative props that stand along the walls (they don't block movement).
import { Rng } from './rng';

export type Prop =
  | 'bucket'
  | 'skulls'
  | 'shackles'
  | 'barrel'
  | 'crate'
  | 'sacks'
  | 'cauldron'
  | 'vase'
  | 'armorStand'
  | 'bookPile'
  | 'globe'
  | 'bust'
  | 'chest'
  | 'lampTable'
  | 'bigPlant'
  | 'statue'
  | 'bench'
  | 'pumpkin'
  | 'lantern'
  | 'candles'
  | 'coalPile'
  | 'toolbox'
  | 'urn'
  | 'coffin'
  | 'jars'
  | 'grandClock'
  | 'mantelClock'
  | 'birdcage'
  | 'easel'
  | 'gramophone'
  | 'perfume'
  | 'tombstone'
  | 'gnome'
  | 'planter';

export type Instrument = 'harp' | 'cello' | 'drum' | 'piano';

/** Which props stand around in each location (keyed by theme id). */
export const THEME_PROPS: Record<string, Prop[]> = {
  dungeon: ['bucket', 'skulls', 'shackles', 'candles'],
  sewers: ['bucket', 'crate', 'barrel', 'sacks'],
  cellar: ['barrel', 'barrel', 'crate', 'candles'],
  boiler: ['coalPile', 'toolbox', 'barrel', 'crate'],
  crypt: ['urn', 'coffin', 'skulls', 'candles'],
  kitchen: ['sacks', 'jars', 'cauldron', 'crate'],
  hall: ['vase', 'armorStand', 'candles', 'bust'],
  library: ['bookPile', 'globe', 'bookPile', 'candles'],
  clocks: ['grandClock', 'mantelClock', 'vase', 'candles'],
  aviary: ['birdcage', 'bigPlant', 'birdcage', 'vase'],
  gallery: ['easel', 'bust', 'statue', 'vase'],
  music: ['gramophone', 'candles', 'vase', 'bust'],
  bedroom: ['chest', 'lampTable', 'perfume', 'vase'],
  hedges: ['statue', 'bench', 'lantern', 'bigPlant'],
  graveyard: ['tombstone', 'urn', 'lantern', 'pumpkin'],
  grounds: ['pumpkin', 'lantern', 'gnome', 'bench'],
  courtyard: ['planter', 'lantern', 'statue', 'gnome'],
};

/** What a prop sounds like when Lenny smashes it. */
export type Material = 'glass' | 'wood' | 'metal' | 'stone' | 'soft';
export const MATERIAL: Record<Prop, Material> = {
  bucket: 'wood',
  skulls: 'stone',
  shackles: 'metal',
  barrel: 'wood',
  crate: 'wood',
  sacks: 'soft',
  cauldron: 'metal',
  vase: 'glass',
  armorStand: 'metal',
  bookPile: 'soft',
  globe: 'wood',
  bust: 'stone',
  chest: 'wood',
  lampTable: 'glass',
  bigPlant: 'glass',
  statue: 'stone',
  bench: 'stone',
  pumpkin: 'soft',
  lantern: 'glass',
  candles: 'soft',
  coalPile: 'soft',
  toolbox: 'metal',
  urn: 'glass',
  coffin: 'wood',
  jars: 'glass',
  grandClock: 'wood',
  mantelClock: 'glass',
  birdcage: 'metal',
  easel: 'wood',
  gramophone: 'metal',
  perfume: 'glass',
  tombstone: 'stone',
  gnome: 'glass',
  planter: 'stone',
};
/** Tall, heavy props topple over instead of bursting apart. */
export const TOPPLES = new Set<Prop>(['armorStand', 'statue', 'grandClock', 'coffin', 'tombstone', 'birdcage', 'easel', 'globe', 'lampTable', 'bench']);


function px(c: CanvasRenderingContext2D, color: string, x: number, y: number, w = 1, h = 1) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}
function outlineRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string, line = '#111') {
  px(c, line, x - 1, y - 1, w + 2, h + 2);
  px(c, fill, x, y, w, h);
}
function shadowBlob(c: CanvasRenderingContext2D, x: number, y: number, w: number) {
  c.fillStyle = 'rgba(0,0,0,0.35)';
  c.beginPath();
  c.ellipse(x, y, w, w * 0.3, 0, 0, Math.PI * 2);
  c.fill();
}

/** Draws a prop into a 32x32 tile whose top edge touches a wall. */
export function drawProp(c: CanvasRenderingContext2D, kind: Prop, rng: Rng) {
  switch (kind) {
    case 'bucket':
      shadowBlob(c, 16, 22, 8);
      outlineRect(c, 10, 11, 12, 11, '#5a4632');
      px(c, '#6e573e', 11, 11, 3, 11);
      px(c, '#3a2c1e', 10, 14, 12, 1);
      px(c, '#3a2c1e', 10, 19, 12, 1);
      px(c, '#2a2016', 11, 11, 10, 2);
      px(c, '#777', 9, 8, 1, 4);
      px(c, '#777', 22, 8, 1, 4);
      px(c, '#777', 10, 7, 12, 1);
      break;
    case 'skulls':
      shadowBlob(c, 16, 22, 10);
      for (const [x, y] of [
        [9, 15],
        [17, 15],
        [13, 9],
      ]) {
        outlineRect(c, x, y, 7, 6, '#d8d2c0');
        px(c, '#b8b2a0', x + 5, y, 2, 6);
        px(c, '#1a1a1a', x + 1, y + 2, 2, 2);
        px(c, '#1a1a1a', x + 4, y + 2, 2, 2);
        px(c, '#1a1a1a', x + 3, y + 4, 1, 1);
        px(c, '#d8d2c0', x + 1, y + 6, 5, 1);
        px(c, '#1a1a1a', x + 2, y + 6, 1, 1);
        px(c, '#1a1a1a', x + 4, y + 6, 1, 1);
      }
      break;
    case 'shackles':
      px(c, '#3a3a40', 9, 0, 2, 12);
      px(c, '#3a3a40', 21, 0, 2, 12);
      for (let y = 0; y < 12; y += 3) {
        px(c, '#6a6a72', 9, y, 2, 2);
        px(c, '#6a6a72', 21, y, 2, 2);
      }
      c.strokeStyle = '#7a7a82';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(10, 15, 3, 0, Math.PI * 2);
      c.arc(22, 15, 3, 0, Math.PI * 2);
      c.stroke();
      break;
    case 'barrel':
      shadowBlob(c, 16, 26, 10);
      outlineRect(c, 8, 6, 16, 20, '#6a4428');
      px(c, '#7e5432', 9, 6, 4, 20);
      px(c, '#4e301a', 21, 6, 3, 20);
      px(c, '#2e2e30', 8, 9, 16, 2);
      px(c, '#2e2e30', 8, 21, 16, 2);
      px(c, '#58585c', 9, 9, 3, 1);
      px(c, '#58585c', 9, 21, 3, 1);
      px(c, '#3a2414', 14, 14, 4, 3);
      break;
    case 'crate':
      shadowBlob(c, 16, 26, 11);
      outlineRect(c, 7, 8, 18, 17, '#8a6a3a');
      px(c, '#6a4e28', 7, 8, 18, 2);
      px(c, '#6a4e28', 7, 23, 18, 2);
      px(c, '#6a4e28', 7, 8, 2, 17);
      px(c, '#6a4e28', 23, 8, 2, 17);
      for (let i = 0; i < 13; i++) px(c, '#6a4e28', 9 + i, 10 + i, 2, 1);
      px(c, '#a88a52', 10, 11, 2, 1);
      break;
    case 'sacks':
      shadowBlob(c, 16, 26, 12);
      for (const x of [6, 15]) {
        c.fillStyle = '#111';
        c.beginPath();
        c.ellipse(x + 6, 19, 7, 7, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#b8a070';
        c.beginPath();
        c.ellipse(x + 6, 19, 6, 6, 0, 0, Math.PI * 2);
        c.fill();
        px(c, '#968056', x + 8, 16, 3, 8);
        px(c, '#8a7048', x + 4, 11, 4, 3);
        px(c, '#5a4a2a', x + 4, 13, 4, 1);
      }
      break;
    case 'cauldron':
      shadowBlob(c, 16, 26, 11);
      c.fillStyle = '#111';
      c.beginPath();
      c.ellipse(16, 18, 10, 8, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#2e2e30';
      c.beginPath();
      c.ellipse(16, 18, 9, 7, 0, 0, Math.PI * 2);
      c.fill();
      px(c, '#3e5a2a', 9, 12, 14, 3);
      px(c, '#6a9a3a', 12, 12, 3, 1);
      px(c, '#4a4a4e', 9, 16, 2, 4);
      px(c, '#1a1a1a', 10, 25, 3, 2);
      px(c, '#1a1a1a', 20, 25, 3, 2);
      break;
    case 'vase': {
      shadowBlob(c, 16, 27, 7);
      const col = rng.pick(['#2a4a8a', '#8a2a2a', '#2a6a5a']);
      c.fillStyle = '#111';
      c.beginPath();
      c.ellipse(16, 19, 7, 8, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = col;
      c.beginPath();
      c.ellipse(16, 19, 6, 7, 0, 0, Math.PI * 2);
      c.fill();
      outlineRect(c, 13, 7, 6, 5, col);
      px(c, '#e8e0c8', 11, 18, 10, 2);
      px(c, '#e8e0c8', 13, 9, 6, 1);
      px(c, 'rgba(255,255,255,0.35)', 12, 15, 2, 4);
      px(c, '#c8a040', 12, 26, 8, 1);
      break;
    }
    case 'armorStand':
      shadowBlob(c, 16, 29, 8);
      outlineRect(c, 12, 2, 8, 8, '#a7b0ba');
      px(c, '#1a1a1e', 13, 5, 6, 1);
      px(c, '#dde3e8', 13, 3, 3, 1);
      outlineRect(c, 10, 11, 12, 9, '#a7b0ba');
      px(c, '#dde3e8', 15, 12, 2, 7);
      px(c, '#5f6873', 10, 18, 12, 2);
      outlineRect(c, 12, 21, 3, 7, '#8a939d');
      outlineRect(c, 17, 21, 3, 7, '#8a939d');
      px(c, '#b3201c', 15, 0, 2, 2);
      px(c, '#5a3a20', 24, 2, 1, 26); // halberd
      px(c, '#c0c8d0', 23, 2, 4, 3);
      break;
    case 'bookPile':
      shadowBlob(c, 16, 26, 10);
      for (let i = 0; i < 5; i++) {
        const w = 14 - (i % 2) * 3;
        outlineRect(c, 9 + (i % 3), 22 - i * 3, w, 2, rng.pick(['#6a1a1a', '#1a3a5a', '#2a5a2a', '#6a5a1a', '#4a2a5a']));
        px(c, '#e8e0c8', 9 + (i % 3) + w - 2, 22 - i * 3, 1, 2);
      }
      px(c, '#e8d8a0', 14, 6, 2, 4); // candle on top
      px(c, '#ffcf5a', 14, 4, 2, 2);
      break;
    case 'globe':
      shadowBlob(c, 16, 28, 8);
      px(c, '#5a3a20', 15, 20, 2, 7);
      px(c, '#5a3a20', 11, 27, 10, 2);
      c.fillStyle = '#111';
      c.beginPath();
      c.arc(16, 13, 8, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#3a6a8a';
      c.beginPath();
      c.arc(16, 13, 7, 0, Math.PI * 2);
      c.fill();
      px(c, '#6a8a3a', 12, 9, 4, 3);
      px(c, '#6a8a3a', 17, 13, 4, 4);
      px(c, '#6a8a3a', 13, 15, 2, 2);
      c.strokeStyle = '#c8a040';
      c.lineWidth = 1;
      c.beginPath();
      c.arc(16, 13, 9, -2.4, 0.8);
      c.stroke();
      break;
    case 'bust':
      shadowBlob(c, 16, 29, 7);
      outlineRect(c, 11, 18, 10, 11, '#d8d4cc');
      px(c, '#b8b4ac', 18, 18, 3, 11);
      px(c, '#a8a49c', 11, 21, 10, 1);
      outlineRect(c, 12, 4, 8, 9, '#eae6de');
      outlineRect(c, 10, 12, 12, 5, '#eae6de');
      px(c, '#c8c4bc', 18, 4, 2, 9);
      px(c, '#2a2a2a', 13, 7, 6, 1); // a stone Jeff, unibrow and all
      px(c, '#b0aca4', 14, 10, 4, 1);
      break;
    case 'chest':
      shadowBlob(c, 16, 26, 11);
      outlineRect(c, 6, 12, 20, 13, '#6a3a1a');
      px(c, '#7e4a26', 6, 12, 20, 4);
      px(c, '#4a2810', 6, 16, 20, 1);
      px(c, '#c0a040', 6, 12, 2, 13);
      px(c, '#c0a040', 24, 12, 2, 13);
      outlineRect(c, 15, 16, 2, 3, '#e0c060');
      break;
    case 'lampTable':
      shadowBlob(c, 16, 28, 8);
      outlineRect(c, 9, 17, 14, 3, '#4a2810');
      px(c, '#4a2810', 10, 20, 2, 8);
      px(c, '#4a2810', 20, 20, 2, 8);
      px(c, '#c0a040', 15, 10, 2, 7);
      outlineRect(c, 11, 4, 10, 6, '#e8d8a0');
      px(c, '#ffe6a0', 12, 5, 8, 4);
      break;
    case 'bigPlant':
      shadowBlob(c, 16, 28, 9);
      outlineRect(c, 10, 19, 12, 9, '#8a4a2a');
      px(c, '#6a3a1a', 10, 19, 12, 2);
      for (let i = 0; i < 26; i++) {
        const a = rng.next() * Math.PI * 2;
        const r = rng.next() * 9;
        px(c, rng.pick(['#2e6a2a', '#4a8a3a', '#1e5a1e', '#5a9a46']), 16 + Math.cos(a) * r - 1, 11 + Math.sin(a) * r * 0.9 - 1, 3, 3);
      }
      break;
    case 'statue':
      shadowBlob(c, 16, 29, 9);
      outlineRect(c, 9, 24, 14, 5, '#8a8a8e');
      outlineRect(c, 12, 10, 8, 14, '#b8b8bc');
      px(c, '#98989c', 17, 10, 3, 14);
      outlineRect(c, 13, 3, 6, 6, '#c8c8cc');
      px(c, '#b8b8bc', 8, 11, 4, 2); // arm raised
      px(c, '#b8b8bc', 7, 6, 2, 6);
      px(c, '#4a6a3a', 10, 26, 3, 2); // moss
      px(c, '#4a6a3a', 18, 18, 2, 2);
      break;
    case 'bench':
      shadowBlob(c, 16, 25, 13);
      outlineRect(c, 4, 15, 24, 5, '#8a8a8e');
      px(c, '#a8a8ac', 4, 15, 24, 1);
      outlineRect(c, 6, 20, 3, 6, '#6a6a6e');
      outlineRect(c, 23, 20, 3, 6, '#6a6a6e');
      px(c, '#3e5a2e', 12, 15, 4, 1);
      break;
    case 'pumpkin': {
      shadowBlob(c, 16, 26, 10);
      c.fillStyle = '#111';
      c.beginPath();
      c.ellipse(16, 20, 10, 7, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#d0661a';
      c.beginPath();
      c.ellipse(16, 20, 9, 6, 0, 0, Math.PI * 2);
      c.fill();
      px(c, '#a04a10', 12, 15, 1, 11);
      px(c, '#a04a10', 19, 15, 1, 11);
      px(c, '#3a5a1a', 15, 11, 2, 4);
      // jack-o'-lantern face glows
      px(c, '#ffd040', 11, 18, 3, 2);
      px(c, '#ffd040', 18, 18, 3, 2);
      px(c, '#ffd040', 12, 22, 8, 1);
      px(c, '#ffd040', 13, 23, 2, 1);
      px(c, '#ffd040', 17, 23, 2, 1);
      break;
    }
    case 'lantern':
      shadowBlob(c, 16, 29, 6);
      px(c, '#1a1a1a', 15, 12, 2, 17);
      px(c, '#1a1a1a', 12, 28, 8, 2);
      outlineRect(c, 12, 3, 8, 9, '#2a2a2a');
      px(c, '#ffe08a', 13, 5, 6, 6);
      px(c, '#2a2a2a', 15, 5, 2, 6);
      px(c, '#2a2a2a', 11, 2, 10, 1);
      break;
    case 'coalPile':
      shadowBlob(c, 16, 26, 11);
      for (let i = 0; i < 40; i++) {
        const a = rng.next() * Math.PI;
        const r = rng.next() * 10;
        px(c, '#0a0a0a', 16 + Math.cos(a) * r - 2, 26 - Math.sin(a) * r * 0.9 - 2, 4, 3);
      }
      for (let i = 0; i < 30; i++) {
        const a = rng.next() * Math.PI;
        const r = rng.next() * 9;
        px(c, rng.pick(['#1e1e1e', '#2a2a2a', '#343434']), 16 + Math.cos(a) * r - 1, 25 - Math.sin(a) * r * 0.9 - 1, 3, 2);
      }
      px(c, '#5a5a5a', 13, 18, 1, 1);
      px(c, '#5a5a5a', 18, 21, 1, 1);
      px(c, '#7a5a3a', 22, 8, 2, 16); // shovel
      outlineRect(c, 20, 22, 6, 5, '#6a6a70');
      break;
    case 'toolbox':
      shadowBlob(c, 16, 26, 10);
      outlineRect(c, 7, 16, 18, 9, '#a02a1a');
      px(c, '#c84a2a', 7, 16, 18, 2);
      px(c, '#6a1a10', 7, 20, 18, 1);
      px(c, '#2a2a2a', 12, 12, 8, 1);
      px(c, '#2a2a2a', 12, 12, 1, 4);
      px(c, '#2a2a2a', 19, 12, 1, 4);
      px(c, '#d8d8d8', 15, 19, 2, 2);
      px(c, '#9a9aa0', 9, 13, 2, 3); // spanner sticking out
      break;
    case 'urn': {
      shadowBlob(c, 16, 28, 7);
      c.fillStyle = '#111';
      c.beginPath();
      c.ellipse(16, 19, 7, 8, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#6a6a72';
      c.beginPath();
      c.ellipse(16, 19, 6, 7, 0, 0, Math.PI * 2);
      c.fill();
      outlineRect(c, 12, 8, 8, 3, '#7a7a82');
      outlineRect(c, 12, 26, 8, 2, '#5a5a62');
      px(c, '#9a9aa2', 12, 14, 2, 8);
      px(c, '#4a4a52', 20, 15, 1, 8);
      px(c, '#c8a040', 10, 18, 12, 1);
      px(c, '#3a3a42', 9, 15, 2, 4); // handles
      px(c, '#3a3a42', 21, 15, 2, 4);
      break;
    }
    case 'coffin':
      shadowBlob(c, 16, 29, 9);
      c.fillStyle = '#111';
      c.beginPath();
      c.moveTo(12, 2);
      c.lineTo(20, 2);
      c.lineTo(24, 9);
      c.lineTo(21, 30);
      c.lineTo(11, 30);
      c.lineTo(8, 9);
      c.closePath();
      c.fill();
      c.fillStyle = '#4a2a18';
      c.beginPath();
      c.moveTo(12.5, 3);
      c.lineTo(19.5, 3);
      c.lineTo(23, 9);
      c.lineTo(20.2, 29);
      c.lineTo(11.8, 29);
      c.lineTo(9, 9);
      c.closePath();
      c.fill();
      px(c, '#6a4428', 11, 6, 3, 20);
      px(c, '#c8a040', 15, 9, 2, 10); // brass cross
      px(c, '#c8a040', 12, 12, 8, 2);
      px(c, '#2a1a10', 19, 8, 2, 20);
      break;
    case 'jars':
      shadowBlob(c, 16, 27, 11);
      for (const [x, h, col] of [
        [7, 12, '#c8a040'],
        [14, 16, '#8a2a2a'],
        [21, 10, '#5a8a3a'],
      ] as [number, number, string][]) {
        outlineRect(c, x, 27 - h, 6, h, '#d8e0e8');
        px(c, col, x + 1, 27 - h + 3, 4, h - 4);
        px(c, 'rgba(255,255,255,0.6)', x + 1, 27 - h + 1, 1, h - 2);
        outlineRect(c, x, 26 - h, 6, 1, '#8a6a3a');
      }
      break;
    case 'grandClock':
      shadowBlob(c, 16, 30, 8);
      outlineRect(c, 10, 1, 12, 29, '#4a2a14');
      px(c, '#6a4224', 10, 1, 2, 29);
      px(c, '#2a160a', 20, 1, 2, 29);
      px(c, '#c8a040', 10, 1, 12, 1);
      c.fillStyle = '#efe6cc';
      c.beginPath();
      c.arc(16, 7, 4.5, 0, Math.PI * 2);
      c.fill();
      px(c, '#111', 16, 4, 1, 3);
      px(c, '#111', 16, 7, 3, 1);
      outlineRect(c, 13, 14, 6, 12, '#1a0e06');
      px(c, '#c8a040', 16, 14, 1, 8);
      px(c, '#e8c860', 15, 21, 3, 3);
      px(c, 'rgba(255,255,255,0.12)', 14, 15, 1, 10);
      break;
    case 'mantelClock':
      shadowBlob(c, 16, 27, 9);
      outlineRect(c, 9, 18, 14, 9, '#4a2a14');
      outlineRect(c, 6, 26, 20, 2, '#2a160a');
      c.fillStyle = '#111';
      c.beginPath();
      c.arc(16, 18, 7, Math.PI, 0);
      c.fill();
      c.fillStyle = '#5a3420';
      c.beginPath();
      c.arc(16, 18, 6, Math.PI, 0);
      c.fill();
      c.fillStyle = '#c8a040';
      c.beginPath();
      c.arc(16, 18, 4.5, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#efe6cc';
      c.beginPath();
      c.arc(16, 18, 3.5, 0, Math.PI * 2);
      c.fill();
      px(c, '#111', 16, 16, 1, 2);
      px(c, '#111', 16, 18, 2, 1);
      break;
    case 'birdcage': {
      shadowBlob(c, 16, 29, 8);
      px(c, '#5a3a20', 15, 22, 2, 7); // stand
      px(c, '#5a3a20', 11, 28, 10, 2);
      c.strokeStyle = '#d8b050';
      c.lineWidth = 1;
      c.beginPath();
      c.arc(16, 10, 7, Math.PI, 0);
      c.stroke();
      for (let x = 9; x <= 23; x += 2) px(c, '#d8b050', x, 10, 1, 11);
      outlineRect(c, 8, 21, 17, 2, '#c8a040');
      px(c, '#c8a040', 15, 1, 2, 3);
      const col = rng.pick(['#e04a3a', '#3ac8e0', '#40c060', '#e0c030', '#e080c0']);
      px(c, col, 13, 13, 6, 6);
      px(c, col, 14, 10, 4, 4);
      px(c, '#111', 16, 11, 1, 1);
      px(c, '#f0d040', 18, 12, 2, 1);
      px(c, rng.pick(['#3a6ae0', '#e0a030', '#2a8a4a']), 13, 16, 2, 4);
      px(c, '#5a3a20', 11, 18, 10, 1); // perch
      break;
    }
    case 'easel':
      shadowBlob(c, 16, 29, 9);
      px(c, '#6a4a2a', 9, 6, 2, 23);
      px(c, '#6a4a2a', 21, 6, 2, 23);
      px(c, '#5a3a20', 15, 3, 2, 26);
      px(c, '#6a4a2a', 8, 21, 16, 2);
      outlineRect(c, 8, 4, 16, 16, '#e8e0d0');
      // a half-finished portrait of Jeff, with a wide grin
      px(c, '#f6d6ca', 13, 7, 6, 7);
      px(c, '#f39a82', 12, 9, 1, 2);
      px(c, '#f39a82', 19, 9, 1, 2);
      px(c, '#4e3027', 13, 9, 6, 1);
      px(c, '#8e2a2a', 13, 12, 6, 1);
      px(c, '#6e1430', 11, 15, 10, 4);
      px(c, '#3a6aa0', 20, 5, 2, 3); // paint dabs
      break;
    case 'gramophone':
      shadowBlob(c, 16, 27, 10);
      outlineRect(c, 8, 20, 16, 7, '#5a3420');
      px(c, '#7a4a2a', 8, 20, 16, 2);
      px(c, '#2a2a2a', 10, 19, 12, 1);
      px(c, '#c8a040', 19, 10, 2, 10);
      c.fillStyle = '#111';
      c.beginPath();
      c.moveTo(19, 13);
      c.lineTo(9, 2);
      c.lineTo(27, 2);
      c.closePath();
      c.fill();
      c.fillStyle = '#c8a040';
      c.beginPath();
      c.moveTo(19, 12);
      c.lineTo(11, 3);
      c.lineTo(26, 3);
      c.closePath();
      c.fill();
      px(c, '#e8c860', 13, 3, 6, 1);
      px(c, '#8a6a20', 21, 4, 3, 2);
      break;
    case 'perfume':
      shadowBlob(c, 16, 27, 10);
      outlineRect(c, 6, 22, 20, 4, '#e8e0d8'); // tray
      for (const [x, h, col] of [
        [8, 9, '#e080c0'],
        [14, 13, '#8ad0e0'],
        [20, 8, '#e0c060'],
      ] as [number, number, string][]) {
        outlineRect(c, x, 22 - h, 5, h, col);
        px(c, 'rgba(255,255,255,0.55)', x + 1, 22 - h + 1, 1, h - 2);
        px(c, '#c8a040', x + 1, 21 - h, 3, 1);
      }
      px(c, '#e080c0', 17, 6, 3, 2); // atomiser bulb
      break;
    case 'tombstone':
      shadowBlob(c, 16, 29, 9);
      c.fillStyle = '#111';
      c.beginPath();
      c.arc(16, 11, 8, Math.PI, 0);
      c.fill();
      px(c, '#111', 8, 11, 16, 18);
      c.fillStyle = '#7a7a7e';
      c.beginPath();
      c.arc(16, 11, 7, Math.PI, 0);
      c.fill();
      px(c, '#7a7a7e', 9, 11, 14, 17);
      px(c, '#9a9a9e', 9, 9, 2, 19);
      px(c, '#4a4a4e', 12, 12, 8, 1);
      px(c, '#4a4a4e', 13, 15, 6, 1);
      px(c, '#4a4a4e', 12, 18, 8, 1);
      px(c, '#3e5a2e', 9, 25, 5, 3);
      px(c, '#3e5a2e', 19, 26, 4, 2);
      break;
    case 'gnome':
      shadowBlob(c, 16, 28, 7);
      outlineRect(c, 11, 16, 10, 11, '#3a6aa0'); // coat
      px(c, '#2a4a80', 18, 16, 3, 11);
      outlineRect(c, 12, 11, 8, 5, '#f0c8a8'); // face
      px(c, '#e8e8e8', 11, 14, 10, 5); // beard
      px(c, '#111', 14, 12, 1, 1);
      px(c, '#111', 17, 12, 1, 1);
      c.fillStyle = '#111';
      c.beginPath();
      c.moveTo(10, 11);
      c.lineTo(16, 1);
      c.lineTo(22, 11);
      c.closePath();
      c.fill();
      c.fillStyle = '#c8282a';
      c.beginPath();
      c.moveTo(11, 10.5);
      c.lineTo(16, 2.5);
      c.lineTo(21, 10.5);
      c.closePath();
      c.fill();
      px(c, '#5a3a20', 12, 27, 3, 1);
      px(c, '#5a3a20', 17, 27, 3, 1);
      break;
    case 'planter':
      shadowBlob(c, 16, 28, 10);
      outlineRect(c, 8, 18, 16, 10, '#9a9a94');
      px(c, '#babab4', 8, 18, 16, 2);
      px(c, '#7a7a74', 21, 20, 3, 8);
      // a clipped topiary ball
      c.fillStyle = '#111';
      c.beginPath();
      c.arc(16, 10, 8, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#1e4a1c';
      c.beginPath();
      c.arc(16, 10, 7, 0, Math.PI * 2);
      c.fill();
      for (let i = 0; i < 18; i++) px(c, rng.pick(['#2e6a28', '#3e7e34', '#163a14']), 10 + rng.int(0, 11), 4 + rng.int(0, 11), 2, 2);
      px(c, '#5a3a20', 15, 16, 2, 3);
      break;
    case 'candles':
      shadowBlob(c, 16, 26, 8);
      for (const [x, h] of [
        [10, 10],
        [14, 14],
        [19, 8],
        [22, 11],
      ]) {
        outlineRect(c, x, 25 - h, 3, h, '#e8e0c8');
        px(c, '#c8c0a8', x + 2, 25 - h, 1, h);
        px(c, '#ffcf5a', x + 1, 22 - h, 1, 2);
        px(c, '#d8d0b8', x - 1, 24, 2, 1); // drips
      }
      break;
  }
}

/** Props that give off a little light. */
export const GLOWING: Partial<Record<Prop, string>> = {
  candles: '255,190,100',
  lampTable: '255,200,120',
  lantern: '255,220,140',
  pumpkin: '255,160,60',
};

/**
 * Cobwebbed instruments in the music room. Playing one opens a secret passage.
 * Drawn into a 32x32 tile whose top edge touches a wall.
 */
export function drawInstrument(c: CanvasRenderingContext2D, kind: Instrument, played: boolean) {
  switch (kind) {
    case 'harp':
      shadowBlob(c, 16, 29, 9);
      outlineRect(c, 9, 26, 14, 3, '#8a6a20');
      px(c, '#c8a040', 9, 4, 3, 22); // pillar
      px(c, '#e8c860', 9, 4, 1, 22);
      c.strokeStyle = '#111';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(10, 5);
      c.quadraticCurveTo(18, 0, 23, 9);
      c.lineTo(22, 26);
      c.stroke();
      c.strokeStyle = '#c8a040';
      c.lineWidth = 2;
      c.stroke();
      for (let x = 12; x < 22; x += 2) px(c, '#e8e0d0', x, 6 + Math.abs(16 - x) * 0.3, 1, 19 - Math.abs(16 - x) * 0.3);
      break;
    case 'cello':
      shadowBlob(c, 16, 29, 8);
      px(c, '#2a1a10', 15, 0, 2, 8); // neck and scroll
      px(c, '#2a1a10', 14, 0, 4, 2);
      c.fillStyle = '#111';
      c.beginPath();
      c.ellipse(16, 13, 6, 5, 0, 0, Math.PI * 2);
      c.ellipse(16, 22, 8, 6, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#a0501a';
      c.beginPath();
      c.ellipse(16, 13, 5, 4, 0, 0, Math.PI * 2);
      c.ellipse(16, 22, 7, 5, 0, 0, Math.PI * 2);
      c.fill();
      px(c, '#c8702a', 11, 18, 2, 7);
      px(c, '#2a1a10', 15, 8, 2, 16);
      px(c, '#111', 12, 17, 1, 3);
      px(c, '#111', 19, 17, 1, 3);
      px(c, '#e8e0d0', 15, 7, 1, 18);
      px(c, '#1a1a1a', 15, 27, 2, 3); // spike
      break;
    case 'drum':
      shadowBlob(c, 16, 28, 11);
      c.fillStyle = '#111';
      c.beginPath();
      c.ellipse(16, 13, 11, 5, 0, 0, Math.PI * 2);
      c.fill();
      px(c, '#111', 5, 13, 22, 14);
      px(c, '#8a1a1a', 6, 13, 20, 13);
      px(c, '#b02a2a', 6, 13, 3, 13);
      c.fillStyle = '#e8e0d0';
      c.beginPath();
      c.ellipse(16, 13, 10, 4, 0, 0, Math.PI * 2);
      c.fill();
      for (let x = 7; x < 26; x += 4) {
        px(c, '#c8a040', x, 16, 1, 9);
        px(c, '#c8a040', x + 2, 16, 1, 9);
      }
      px(c, '#c8a040', 6, 25, 20, 1);
      px(c, '#5a3a20', 20, 6, 1, 6); // drumsticks
      px(c, '#5a3a20', 24, 7, 1, 5);
      break;
    case 'piano':
      shadowBlob(c, 16, 29, 13);
      outlineRect(c, 3, 4, 26, 24, '#1a1a1e');
      px(c, '#2e2e34', 3, 4, 26, 3);
      px(c, '#c8a040', 3, 7, 26, 1);
      px(c, '#efe6cc', 4, 15, 24, 5); // keys
      for (let x = 5; x < 28; x += 3) px(c, '#111', x, 15, 2, 3);
      px(c, '#0e0e12', 3, 20, 26, 8);
      px(c, '#c8a040', 7, 9, 2, 4); // candle sconces
      px(c, '#c8a040', 23, 9, 2, 4);
      px(c, '#e8e0d0', 12, 9, 8, 5); // sheet music
      px(c, '#6a6050', 13, 10, 6, 1);
      px(c, '#6a6050', 13, 12, 6, 1);
      break;
  }
  if (!played) {
    // thick cobwebs and dust until Lenny plays it
    c.fillStyle = 'rgba(200,200,210,0.18)';
    c.fillRect(4, 2, 24, 26);
    c.strokeStyle = 'rgba(235,235,245,0.6)';
    c.lineWidth = 0.6;
    c.beginPath();
    for (let i = 0; i <= 5; i++) {
      const a = (i / 5) * (Math.PI / 2);
      c.moveTo(4, 2);
      c.lineTo(4 + Math.cos(a) * 14, 2 + Math.sin(a) * 14);
      c.moveTo(28, 2);
      c.lineTo(28 - Math.cos(a) * 12, 2 + Math.sin(a) * 12);
    }
    for (const r of [5, 9, 13]) {
      c.moveTo(4 + r, 2);
      c.quadraticCurveTo(4 + r * 0.8, 2 + r * 0.8, 4, 2 + r);
      c.moveTo(28 - r * 0.9, 2);
      c.quadraticCurveTo(28 - r * 0.7, 2 + r * 0.7, 28, 2 + r * 0.9);
    }
    c.stroke();
  }
}

/** The colour that marks an instrument and the wall it opens. */
export const INSTRUMENT_COLOR: Record<Instrument, string> = { harp: '#e8c860', cello: '#e07a3a', drum: '#e04a4a', piano: '#8ab0ff' };

/** A tall standing torch for the finale. Knock one over to set the mansion alight. */
export function drawTorchStand(c: CanvasRenderingContext2D) {
  shadowBlob(c, 16, 29, 7);
  px(c, '#111', 11, 27, 10, 3);
  px(c, '#3a3a40', 12, 27, 8, 2);
  px(c, '#111', 14, 8, 4, 20);
  px(c, '#4a4a52', 15, 8, 2, 19);
  px(c, '#7a7a82', 15, 8, 1, 19);
  px(c, '#111', 10, 4, 12, 5);
  px(c, '#5a5a62', 11, 5, 10, 3);
  px(c, '#8a8a92', 11, 5, 10, 1);
}

