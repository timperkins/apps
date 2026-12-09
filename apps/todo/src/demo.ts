import { useEffect, useState } from 'react';
import type { Item, Section } from './model';
import type { Board } from './store';

// Local, in-memory data for trying the UI without signing in (dev builds only, ?demo).
let sections: Section[] = [
  { id: 's1', title: 'Basement', color: '#e4572e', order: 1 },
  { id: 's2', title: '3d printing', color: '#3a86ff', order: 2 },
  { id: 's3', title: 'Upstairs', color: '#2a9d8f', order: 3 },
];
let items: Item[] = [
  ['s1', 'Order a tv mount'],
  ['s1', 'Wire the outlets'],
  ['s1', 'Install lights'],
  ['s1', 'Order doors'],
  ['s2', 'Gondola with Roger'],
  ['s2', 'Another helmet'],
  ['s3', 'Fireplace mantel'],
  ['s3', 'Get septic looked at'],
].map(([sectionId, text], i) => ({ id: `i${i}`, sectionId, text, order: i, done: i === 1, skipped: false, completedAt: i === 1 ? Date.now() : null }));
items.push({ id: 'old', sectionId: 's1', text: 'Call Gabe', order: 99, done: true, skipped: false, completedAt: Date.now() - 3 * 86400000 });

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
let n = 100;

export function useDemoBoard(): Board {
  const [, setTick] = useState(0);
  useEffect(() => {
    const l = () => setTick((t) => t + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return { sections: [...sections].sort((a, b) => a.order - b.order), items, loading: false, error: null };
}

export const demoApi = {
  addSection(title: string, color: string) {
    sections = [...sections, { id: `s${n++}`, title, color, order: sections.length + 1 }];
    emit();
  },
  updateSection(id: string, patch: Partial<Section>) {
    sections = sections.map((s) => (s.id === id ? { ...s, ...patch } : s));
    emit();
  },
  deleteSection(id: string) {
    sections = sections.filter((s) => s.id !== id);
    items = items.filter((i) => i.sectionId !== id);
    emit();
  },
  addItem(sectionId: string, text: string) {
    const max = items.filter((i) => i.sectionId === sectionId).reduce((m, i) => Math.max(m, i.order), 0);
    items = [...items, { id: `i${n++}`, sectionId, text, order: max + 1, done: false, skipped: false, completedAt: null }];
    emit();
  },
  setItemState(item: Item, state: 'open' | 'done' | 'skipped') {
    items = items.map((i) =>
      i.id === item.id
        ? { ...i, done: state !== 'open', skipped: state === 'skipped', completedAt: state === 'open' ? null : (i.completedAt ?? Date.now()) }
        : i,
    );
    emit();
  },
  editItem(id: string, text: string) {
    items = items.map((i) => (i.id === id ? { ...i, text } : i));
    emit();
  },
  deleteItem(id: string) {
    items = items.filter((i) => i.id !== id);
    emit();
  },
  moveItem(board: Item[], from: number, to: number) {
    const next = board.slice();
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    const orders = new Map(next.map((item, i) => [item.id, i]));
    items = items.map((i) => (orders.has(i.id) ? { ...i, order: orders.get(i.id)! } : i));
    emit();
  },
};
