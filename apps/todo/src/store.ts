import {
  collection,
  deleteField,
  doc,
  onSnapshot,
  serverTimestamp,
  updateDoc,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { auth, db } from './firebase';
import { orderForMove, orderForNew, type Item, type Section } from './model';

// Both people share one board: every section and item lives in two top-level collections.
const sectionsCol = collection(db, 'sections');
const itemsCol = collection(db, 'items');

export interface Board {
  sections: Section[];
  items: Item[];
  loading: boolean;
  error: string | null;
}

export function useBoard(): Board {
  const [sections, setSections] = useState<Section[] | null>(null);
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onError = (err: Error) => setError(err.message);
    const stopSections = onSnapshot(
      sectionsCol,
      (snap) => {
        const list = snap.docs.map((d) => {
          const data = d.data();
          return { id: d.id, title: data.title ?? '', color: data.color ?? '#5c6770', order: data.order ?? 0 };
        });
        list.sort((a, b) => a.order - b.order);
        setSections(list);
      },
      onError,
    );
    const stopItems = onSnapshot(
      itemsCol,
      (snap) => {
        setItems(
          snap.docs.map((d) => {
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
              completedAt: data.done && completedAt ? completedAt.toMillis() : null,
            };
          }),
        );
      },
      onError,
    );
    return () => {
      stopSections();
      stopItems();
    };
  }, []);

  return { sections: sections ?? [], items: items ?? [], loading: sections === null || items === null, error };
}

function me(): string {
  return auth.currentUser?.email ?? '';
}

function report(promise: Promise<unknown>) {
  promise.catch((err) => console.error('Write failed', err));
}

export function addSection(title: string, color: string, sections: Section[]): void {
  const batch = writeBatch(db);
  batch.set(doc(sectionsCol), {
    title,
    color,
    order: sections.reduce((max, s) => Math.max(max, s.order), 0) + 1,
    createdAt: serverTimestamp(),
  });
  report(batch.commit());
}

export function updateSection(id: string, patch: Partial<Pick<Section, 'title' | 'color'>>): void {
  report(updateDoc(doc(sectionsCol, id), patch));
}

export function deleteSection(id: string, items: Item[]): void {
  const batch = writeBatch(db);
  for (const item of items) if (item.sectionId === id) batch.delete(doc(itemsCol, item.id));
  batch.delete(doc(sectionsCol, id));
  report(batch.commit());
}

export function addItem(sectionId: string, text: string, sectionItems: Item[]): void {
  const batch = writeBatch(db);
  batch.set(doc(itemsCol), {
    sectionId,
    text,
    order: orderForNew(sectionItems),
    done: false,
    completedAt: null,
    createdAt: serverTimestamp(),
    createdBy: me(),
  });
  report(batch.commit());
}

export type ItemState = 'open' | 'done' | 'skipped';

/**
 * Open, checked off, or crossed off with a red X. A red X counts as completed (it moves off the
 * board at midnight like a checked item) and keeps the time it was first checked.
 */
export function setItemState(item: Item, state: ItemState): void {
  const ref = doc(itemsCol, item.id);
  if (state === 'open') {
    report(updateDoc(ref, { done: false, skipped: deleteField(), completedAt: null, completedBy: deleteField() }));
  } else if (item.done) {
    report(updateDoc(ref, { skipped: state === 'skipped' }));
  } else {
    report(updateDoc(ref, { done: true, skipped: state === 'skipped', completedAt: serverTimestamp(), completedBy: me() }));
  }
}

export function editItem(id: string, text: string): void {
  report(updateDoc(doc(itemsCol, id), { text }));
}

export function deleteItem(id: string): void {
  const batch = writeBatch(db);
  batch.delete(doc(itemsCol, id));
  report(batch.commit());
}

/** Moves board[from] to position `to`. Renumbers the section when fractional orders run out. */
export function moveItem(board: Item[], from: number, to: number): void {
  if (from === to) return;
  const order = orderForMove(board, from, to);
  const batch = writeBatch(db);
  if (order !== null) {
    batch.update(doc(itemsCol, board[from].id), { order });
  } else {
    const next = board.slice();
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    next.forEach((item, i) => batch.update(doc(itemsCol, item.id), { order: i + 1 }));
  }
  report(batch.commit());
}
