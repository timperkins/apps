import { useEffect, useState } from 'react';
import { DEFAULT_BOARD, type Board, type Item, type Scope, type Section } from './model';
import type { BoardData, ItemState, Prefs } from './store';

// Local, in-memory data for trying the UI without signing in (dev builds only, ?demo).
let boards: Board[] = [
  { id: DEFAULT_BOARD, title: 'Home', order: 0, scope: 'shared' },
  { id: 'b2', title: 'Work', order: 1, scope: 'private' },
  { id: 'b3', title: 'Shopping', order: 2, scope: 'shared' },
  { id: 'b4', title: 'Aaaaghhhhh', order: 3, scope: 'shared' },
];
const sec = (id: string, title: string, order: number, boardId = DEFAULT_BOARD, scope: Scope = 'shared'): Section => ({
  id,
  title,
  color: '#5c6770',
  order,
  boardId,
  scope,
});
let sections: Section[] = [{ ...sec('s1', 'Basement', 1), createdBy: 'tim@example.com' }, sec('s2', '3d printing', 2), sec('s3', 'Upstairs', 3), sec('s4', 'Projects', 4, 'b2', 'private')];
let items: Item[] = [
  ['s1', 'Order a tv mount'],
  ['s1', 'Wire the outlets'],
  ['s1', 'Install lights'],
  ['s1', 'Order doors'],
  ['s2', 'Gondola with Roger'],
  ['s2', 'Another helmet'],
  ['s3', 'Fireplace mantel'],
  ['s3', 'Get septic looked at'],
  ['s4', 'Quarterly plan'],
].map(([sectionId, text], i) => ({
  id: `i${i}`,
  sectionId,
  text,
  order: i,
  done: i === 1,
  skipped: false,
  scope: sectionId === 's4' ? 'private' : 'shared',
  completedAt: i === 1 ? Date.now() : null,
  createdBy: i === 2 ? 'penny@example.com' : 'tim@example.com',
}));
items.push({ id: 'old', sectionId: 's1', text: 'Call Gabe', order: 99, done: true, skipped: false, scope: 'shared', completedAt: Date.now() - 3 * 86400000 });

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
let n = 100;

export function useDemoBoard(): BoardData {
  const [, setTick] = useState(0);
  useEffect(() => {
    const l = () => setTick((t) => t + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return {
    boards: [...boards].sort((a, b) => a.order - b.order),
    sections: [...sections].sort((a, b) => a.order - b.order),
    items,
    loading: false,
    error: null,
  };
}

const face = (bg: string, letter: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="${bg}"/><text x="20" y="27" font-size="20" text-anchor="middle" fill="#fff" font-family="sans-serif">${letter}</text></svg>`)}`;
export function useDemoProfiles(): Record<string, string> {
  return { 'tim@example.com': face('#3a6ea5', 'T'), 'penny@example.com': face('#b5487a', 'P') };
}

let prefs: Prefs = {};
export function useDemoPrefs(): Prefs {
  useDemoBoard();
  return prefs;
}
export const demoMe = () => 'tim@example.com';

export const demoApi = {
  savePrefs(patch: Prefs) {
    prefs = { ...prefs, ...patch, cardOrder: { ...prefs.cardOrder, ...patch.cardOrder } };
    emit();
  },
  addBoard(title: string, scope: Scope, list: Board[]) {
    const id = `b${n++}`;
    boards = [...boards, { id, title, scope, order: list.length + 1 }];
    emit();
    return id;
  },
  renameBoard(board: Board, title: string) {
    boards = boards.map((b) => (b.id === board.id ? { ...b, title } : b));
    emit();
  },
  recolorBoard(board: Board, color: string) {
    boards = boards.map((b) => (b.id === board.id ? { ...b, color } : b));
    emit();
  },
  deleteBoard(board: Board) {
    const ids = new Set(sections.filter((s) => s.boardId === board.id).map((s) => s.id));
    boards = boards.filter((b) => b.id !== board.id);
    sections = sections.filter((s) => !ids.has(s.id));
    items = items.filter((i) => !ids.has(i.sectionId));
    emit();
  },
  addSection(title: string, color: string, _list: Section[], board: Board, order?: number) {
    const id = `s${n++}`;
    sections = [...sections, { id, title, color, order: order ?? sections.length + 1, boardId: board.id, scope: board.scope, createdBy: 'tim@example.com' }];
    sections.sort((a, b) => a.order - b.order);
    emit();
    return id;
  },
  updateSection(section: Section, patch: Partial<Section>) {
    sections = sections.map((s) => (s.id === section.id ? { ...s, ...patch } : s));
    emit();
  },
  deleteSection(section: Section) {
    sections = sections.filter((s) => s.id !== section.id);
    items = items.filter((i) => i.sectionId !== section.id);
    emit();
  },
  addItem(section: Section, text: string, _list: Item[], order?: number) {
    const max = items.filter((i) => i.sectionId === section.id).reduce((m, i) => Math.max(m, i.order), 0);
    const id = `i${n++}`;
    items = [...items, { id, sectionId: section.id, text, order: order ?? max + 1, done: false, skipped: false, scope: section.scope, completedAt: null, createdBy: 'tim@example.com' }];
    emit();
    return id;
  },
  setItemState(item: Item, state: ItemState) {
    items = items.map((i) =>
      i.id === item.id
        ? { ...i, done: state !== 'open', skipped: state === 'skipped', completedAt: state === 'open' ? null : (i.completedAt ?? Date.now()) }
        : i,
    );
    emit();
  },
  editItem(item: Item, text: string) {
    items = items.map((i) => (i.id === item.id ? { ...i, text } : i));
    emit();
  },
  deleteItem(item: Item) {
    items = items.filter((i) => i.id !== item.id);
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
