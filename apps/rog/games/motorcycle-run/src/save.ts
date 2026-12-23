// Progress, kept on this device.
import { MAPS } from './maps';

const KEY = 'motorcycle-run-save';
export interface Save { stars: number[]; best: number[]; open: number; coins: number; bikes: string[]; bike: string }
export function load(): Save {
  const s: Save = { stars: [], best: [], open: 0, coins: 0, bikes: ['red'], bike: 'red' };
  try { Object.assign(s, JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { /* start fresh */ }
  s.open = Math.max(0, Math.min(MAPS.length - 1, s.open));
  return s;
}
export function store(s: Save) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* lasts until the page closes */ } }
