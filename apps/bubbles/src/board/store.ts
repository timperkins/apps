import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from './firebase';
import type { Bubble, PhotoPoint, PhotoSize } from './model';

// Everything lives under users/{email}: bubbles/{id}, photo/background, and earlier photos in
// photos/{id} so the person can switch back to one.
const base = (email: string) => `users/${email.toLowerCase()}`;

export function watchBubbles(email: string, onChange: (bubbles: Bubble[]) => void, onError: (e: Error) => void) {
  const q = query(collection(db, base(email), 'bubbles'), orderBy('createdAt'));
  return onSnapshot(
    q,
    (snap) => onChange(snap.docs.map((d) => ({ ...(d.data() as Omit<Bubble, 'id'>), id: d.id }))),
    onError,
  );
}

export function saveBubble(email: string, b: Bubble): Promise<void> {
  const { id, ...data } = b;
  return setDoc(doc(db, base(email), 'bubbles', id), data);
}

export function updateBubble(email: string, id: string, data: Partial<Omit<Bubble, 'id'>>): Promise<void> {
  return updateDoc(doc(db, base(email), 'bubbles', id), data);
}

export function deleteBubble(email: string, id: string): Promise<void> {
  return deleteDoc(doc(db, base(email), 'bubbles', id));
}

export interface StoredPhoto extends PhotoSize {
  /** A JPEG data URL. Kept under Firestore's 1 MiB document limit. */
  data: string;
  /** Where the person marked the top of their head. */
  head?: PhotoPoint;
  /** The chosen background (see scenes.ts); the photo itself when missing. */
  scene?: string;
  /** Names the photo so it keeps the same id when it's put away and brought back. */
  id?: string;
  /** Cloud colours picked to suit this photo (model.ts paletteFromPixels). */
  palette?: string[];
}

/** An earlier background photo, put away when another one was chosen. */
export interface SavedPhoto extends PhotoSize {
  id: string;
  data: string;
  head?: PhotoPoint;
  /** When it was put away (ms since 1970). */
  savedAt: number;
}

/** Earlier photos, newest first. Loaded only when the background picker opens, as they're big. */
export async function listSavedPhotos(email: string): Promise<SavedPhoto[]> {
  const snap = await getDocs(query(collection(db, base(email), 'photos'), orderBy('savedAt', 'desc')));
  return snap.docs.map((d) => ({ ...(d.data() as Omit<SavedPhoto, 'id'>), id: d.id }));
}

/** Put the current background away so it can be chosen again later. */
export function keepPhoto(email: string, photo: StoredPhoto): Promise<void> {
  const id = photo.id ?? crypto.randomUUID();
  const kept: Omit<SavedPhoto, 'id'> = { data: photo.data, width: photo.width, height: photo.height, savedAt: Date.now() };
  if (photo.head) kept.head = photo.head;
  return setDoc(doc(db, base(email), 'photos', id), kept);
}

export function deleteSavedPhoto(email: string, id: string): Promise<void> {
  return deleteDoc(doc(db, base(email), 'photos', id));
}

export function watchPhoto(email: string, onChange: (photo: StoredPhoto | null) => void) {
  return onSnapshot(
    doc(db, base(email), 'photo', 'background'),
    (snap) => onChange(snap.exists() ? (snap.data() as StoredPhoto) : null),
    () => onChange(null),
  );
}

export function savePhoto(email: string, photo: StoredPhoto): Promise<void> {
  return setDoc(doc(db, base(email), 'photo', 'background'), photo);
}

export function saveHead(email: string, head: PhotoPoint): Promise<void> {
  return updateDoc(doc(db, base(email), 'photo', 'background'), { head });
}

export function saveScene(email: string, scene: string): Promise<void> {
  return updateDoc(doc(db, base(email), 'photo', 'background'), { scene });
}

/** Shrink a picked image to a JPEG data URL small enough for one Firestore document. */
export async function prepareJpeg(file: File): Promise<StoredPhoto> {
  const bitmap = await createImageBitmap(file);
  for (const [maxSide, quality] of [
    [2000, 0.82],
    [1800, 0.8],
    [1600, 0.78],
    [1400, 0.75],
    [1200, 0.72],
    [1000, 0.7],
    [800, 0.65],
  ] as const) {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, width, height);
    const data = canvas.toDataURL('image/jpeg', quality);
    if (data.length < 900_000) return { data, width, height };
  }
  throw new Error('That photo is too large to store. Try a smaller one.');
}
