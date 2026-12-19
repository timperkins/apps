import {
  collection,
  deleteField,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type CollectionReference,
  type Timestamp,
} from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { auth, db } from './firebase';
import { DEFAULT_BOARD, orderForMove, orderForNew, type Board, type Item, type Scope, type Section } from './model';

// Shared boards, cards and items live in three top-level collections that both people can read.
// Private ones live under users/{email}/, which the rules only let that person read or write.
type Name = 'boards' | 'sections' | 'items';

/** The signed-in person's email (lower case). */
export function me(): string {
  return (auth.currentUser?.email ?? '').toLowerCase();
}

/** The signed-in person's Google photo (from the account, or from the Google sign-in itself). */
function myPhoto(): string {
  const user = auth.currentUser;
  return user?.photoURL || user?.providerData.find((p) => p.photoURL)?.photoURL || '';
}

function col(scope: Scope, name: Name, email = me()): CollectionReference {
  return scope === 'shared' ? collection(db, name) : collection(db, 'users', email, name);
}

export interface BoardData {
  boards: Board[];
  sections: Section[];
  items: Item[];
  loading: boolean;
  error: string | null;
}

/** The first board, shown even before anyone has renamed it (which is when its document is made). */
const DEFAULT: Board = { id: DEFAULT_BOARD, title: 'Home', order: 0, scope: 'shared' };

export function useBoard(): BoardData {
  const [parts, setParts] = useState<Record<string, unknown[] | undefined>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const email = me();
    const onError = (err: Error) => setError(err.message);
    const stops: (() => void)[] = [];
    const scopes: Scope[] = email ? ['shared', 'private'] : ['shared'];
    for (const scope of scopes) {
      stops.push(
        onSnapshot(
          col(scope, 'boards', email),
          (snap) => {
            const list: Board[] = snap.docs.map((d) => {
              const data = d.data();
              return { id: d.id, title: data.title ?? '', order: data.order ?? 0, scope, color: data.color };
            });
            setParts((p) => ({ ...p, [`${scope}/boards`]: list }));
          },
          onError,
        ),
        onSnapshot(
          col(scope, 'sections', email),
          (snap) => {
            const list: Section[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                title: data.title ?? '',
                color: data.color ?? '#5c6770',
                order: data.order ?? 0,
                boardId: data.boardId ?? DEFAULT_BOARD,
                scope,
                paper: data.paper,
                createdBy: data.createdBy,
                createdByPhoto: data.createdByPhoto,
              };
            });
            setParts((p) => ({ ...p, [`${scope}/sections`]: list }));
          },
          onError,
        ),
        onSnapshot(
          col(scope, 'items', email),
          (snap) => {
            const list: Item[] = snap.docs.map((d) => {
              // A just-completed item's server timestamp is pending locally; estimate it so it shows at once.
              const data = d.data({ serverTimestamps: 'estimate' });
              const completedAt = data.completedAt as Timestamp | null | undefined;
              return {
                id: d.id,
                sectionId: data.sectionId,
                text: data.text ?? '',
                order: data.order ?? 0,
                done: !!data.done,
                skipped: !!data.done && !!data.skipped,
                scope,
                completedAt: data.done && completedAt ? completedAt.toMillis() : null,
                createdBy: data.createdBy,
                createdByPhoto: data.createdByPhoto,
              };
            });
            setParts((p) => ({ ...p, [`${scope}/items`]: list }));
          },
          onError,
        ),
      );
    }
    return () => stops.forEach((stop) => stop());
  }, []);

  const keys = me() ? ['shared', 'private'] : ['shared'];
  const all = <T,>(name: Name) => keys.flatMap((s) => (parts[`${s}/${name}`] as T[] | undefined) ?? []);
  const loading = keys.some((s) => ['boards', 'sections', 'items'].some((n) => !parts[`${s}/${n}`]));
  const boards = all<Board>('boards');
  if (!boards.some((b) => b.id === DEFAULT_BOARD && b.scope === 'shared')) boards.push(DEFAULT);
  boards.sort((a, b) => a.order - b.order);
  const sections = all<Section>('sections').sort((a, b) => a.order - b.order);
  return { boards, sections, items: all<Item>('items'), loading, error };
}

function report(promise: Promise<unknown>) {
  promise.catch((err) => console.error('Write failed', err));
}

/** Makes a board and returns its id, so the page can switch to it. */
export function addBoard(title: string, scope: Scope, boards: Board[]): string {
  const ref = doc(col(scope, 'boards'));
  report(
    setDoc(ref, {
      title,
      order: boards.reduce((max, b) => Math.max(max, b.order), 0) + 1,
      createdAt: serverTimestamp(),
      createdBy: me(),
      createdByPhoto: myPhoto(),
    }),
  );
  return ref.id;
}

export function renameBoard(board: Board, title: string): void {
  // merge, so renaming the first board also creates its document.
  report(setDoc(doc(col(board.scope, 'boards'), board.id), { title, order: board.order }, { merge: true }));
}

export function recolorBoard(board: Board, color: string): void {
  // merge with the title and order, so the first board's document is made if it isn't yet.
  report(setDoc(doc(col(board.scope, 'boards'), board.id), { title: board.title, order: board.order, color }, { merge: true }));
}

/** Takes a board down along with its cards and their items. */
export function deleteBoard(board: Board, sections: Section[], items: Item[]): void {
  const batch = writeBatch(db);
  const mine = sections.filter((s) => s.boardId === board.id && s.scope === board.scope);
  const ids = new Set(mine.map((s) => s.id));
  for (const item of items) if (ids.has(item.sectionId) && item.scope === board.scope) batch.delete(doc(col(item.scope, 'items'), item.id));
  for (const s of mine) batch.delete(doc(col(s.scope, 'sections'), s.id));
  batch.delete(doc(col(board.scope, 'boards'), board.id));
  report(batch.commit());
}

/** Puts up a card (at the bottom, unless an order is given) and returns its id. */
export function addSection(title: string, color: string, sections: Section[], board: Board, order?: number): string {
  const ref = doc(col(board.scope, 'sections'));
  report(
    setDoc(ref, {
      title,
      color,
      boardId: board.id,
      order: order ?? sections.reduce((max, s) => Math.max(max, s.order), 0) + 1,
      createdAt: serverTimestamp(),
      createdBy: me(),
      createdByPhoto: myPhoto(),
    }),
  );
  return ref.id;
}

export function updateSection(section: Section, patch: Partial<Pick<Section, 'title' | 'color' | 'paper'>>): void {
  report(updateDoc(doc(col(section.scope, 'sections'), section.id), patch));
}

export function deleteSection(section: Section, items: Item[]): void {
  const batch = writeBatch(db);
  for (const item of items) {
    if (item.sectionId === section.id && item.scope === section.scope) batch.delete(doc(col(item.scope, 'items'), item.id));
  }
  batch.delete(doc(col(section.scope, 'sections'), section.id));
  report(batch.commit());
}

/** Adds an item (at the bottom, unless an order is given) and returns its id. */
export function addItem(section: Section, text: string, sectionItems: Item[], order?: number): string {
  const ref = doc(col(section.scope, 'items'));
  report(
    setDoc(ref, {
      sectionId: section.id,
      text,
      order: order ?? orderForNew(sectionItems),
      done: false,
      completedAt: null,
      createdAt: serverTimestamp(),
      createdBy: me(),
      createdByPhoto: myPhoto(),
    }),
  );
  return ref.id;
}

export type ItemState = 'open' | 'done' | 'skipped';

/**
 * Open, checked off, or crossed off with a red X. A red X counts as completed (it moves off the
 * board at midnight like a checked item) and keeps the time it was first checked.
 */
export function setItemState(item: Item, state: ItemState): void {
  const ref = doc(col(item.scope, 'items'), item.id);
  if (state === 'open') {
    report(updateDoc(ref, { done: false, skipped: deleteField(), completedAt: null, completedBy: deleteField() }));
  } else if (item.done) {
    report(updateDoc(ref, { skipped: state === 'skipped' }));
  } else {
    report(updateDoc(ref, { done: true, skipped: state === 'skipped', completedAt: serverTimestamp(), completedBy: me() }));
  }
}

export function editItem(item: Item, text: string): void {
  report(updateDoc(doc(col(item.scope, 'items'), item.id), { text }));
}

export function deleteItem(item: Item): void {
  const batch = writeBatch(db);
  batch.delete(doc(col(item.scope, 'items'), item.id));
  report(batch.commit());
}

/** Moves board[from] to position `to`. Renumbers the section when fractional orders run out. */
export function moveItem(board: Item[], from: number, to: number): void {
  if (from === to) return;
  const order = orderForMove(board, from, to);
  const batch = writeBatch(db);
  const ref = (item: Item) => doc(col(item.scope, 'items'), item.id);
  if (order !== null) {
    batch.update(ref(board[from]), { order });
  } else {
    const next = board.slice();
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    next.forEach((item, i) => batch.update(ref(item), { order: i + 1 }));
  }
  report(batch.commit());
}

/**
 * Each person's Google photo by email. Saves the signed-in person's own photo for the other to see,
 * and always knows its own (straight from the sign-in) even before that save comes back.
 */
export function useProfiles(): Record<string, string> {
  const [photos, setPhotos] = useState<Record<string, string>>({});
  useEffect(() => {
    const photo = myPhoto();
    if (me() && photo) {
      report(setDoc(doc(db, 'profiles', me()), { photo, name: auth.currentUser?.displayName ?? '' }, { merge: true }));
    }
    return onSnapshot(
      collection(db, 'profiles'),
      (snap) => setPhotos(Object.fromEntries(snap.docs.map((d) => [d.id, String(d.data().photo ?? '')]).filter(([, url]) => url))),
      (err) => console.error('Profiles failed', err),
    );
  }, []);
  const own = myPhoto();
  return own ? { ...photos, [me()]: own } : photos;
}

/** Each person's own view of the boards: their order for tabs and cards, and what to show. */
export interface Prefs {
  /** Board keys (scope:id), first tab first. */
  boardOrder?: string[];
  /** For each board key, its card keys (scope:id) top to bottom. */
  cardOrder?: Record<string, string[]>;
  /** Show only the items (and cards) this person wrote. */
  onlyMine?: boolean;
}

const prefsDoc = () => doc(db, 'users', me(), 'prefs', 'view');

export function usePrefs(): Prefs {
  const [prefs, setPrefs] = useState<Prefs>({});
  useEffect(() => {
    if (!me()) return;
    return onSnapshot(
      prefsDoc(),
      (snap) => setPrefs((snap.data() as Prefs | undefined) ?? {}),
      (err) => console.error('Prefs failed', err),
    );
  }, []);
  return prefs;
}

/** Saves part of this person's prefs (a board's card order replaces just that board's). */
export function savePrefs(patch: Prefs): void {
  report(setDoc(prefsDoc(), patch, { merge: true }));
}
