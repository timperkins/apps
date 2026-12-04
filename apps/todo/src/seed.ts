import { collection, doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { SECTION_COLORS } from './config';
import { auth, db } from './firebase';
import type { Section } from './model';

// One-time imports of lists Tim and Penny already had. Each runs at most once per database: the first
// signed-in client to load the board creates the sections and items together with a marker document
// in `seeds`, in one transaction, so two phones opening the app at once can't import twice.
const SEEDS: { id: string; sections: { title: string; items: string[] }[] }[] = [
  {
    // Page 1 of "to do tim and penny.pdf", 2026-12-03.
    id: 'pdf-2026-12-03',
    sections: [
      {
        title: 'Basement',
        items: [
          'Order a tv mount',
          'Wire the outlets',
          'Install lights',
          'Order doors',
          'Install drywall',
          'Run a wire for future speakers',
          'Install outlet in the entry closet',
          'Order cedar',
          'Call window guy',
          'Call Gabe',
          'Order couch?',
          'Make room for drywall',
        ],
      },
      { title: '3d printing', items: ['Gondola with Roger', 'Another helmet', 'Music folder shelf'] },
      {
        title: 'Upstairs',
        items: [
          'Fireplace mantel',
          'Main bedroom doorknobs',
          'Get septic looked at',
          'Set up computers in loft',
          'Outside Christmas lights?',
          'Shelf in the office',
        ],
      },
      { title: 'Claude', items: ['Game maker', 'RA', 'Cinematic video uploader'] },
    ],
  },
];

export async function runSeeds(existing: Section[]): Promise<void> {
  let nextOrder = existing.reduce((max, s) => Math.max(max, s.order), 0) + 1;
  let colorIndex = existing.length;
  for (const seed of SEEDS) {
    const marker = doc(db, 'seeds', seed.id);
    await runTransaction(db, async (tx) => {
      if ((await tx.get(marker)).exists()) return;
      for (const section of seed.sections) {
        const sectionRef = doc(collection(db, 'sections'));
        tx.set(sectionRef, {
          title: section.title,
          color: SECTION_COLORS[colorIndex++ % SECTION_COLORS.length],
          order: nextOrder++,
          createdAt: serverTimestamp(),
        });
        section.items.forEach((text, i) => {
          tx.set(doc(collection(db, 'items')), {
            sectionId: sectionRef.id,
            text,
            order: i + 1,
            done: false,
            completedAt: null,
            createdAt: serverTimestamp(),
            createdBy: auth.currentUser?.email ?? '',
          });
        });
      }
      tx.set(marker, { importedAt: serverTimestamp() });
    });
  }
}
