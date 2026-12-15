// Checks firestore.rules against the emulator. Run with `npm run test:rules` (needs Java).
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-todo',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') },
  });
});
afterAll(() => env.cleanup());
beforeEach(() => env.clearFirestore());

function as(email: string, opts: { verified?: boolean; provider?: string } = {}) {
  return env
    .authenticatedContext(email, {
      email,
      email_verified: opts.verified ?? true,
      firebase: { sign_in_provider: opts.provider ?? 'google.com' },
    })
    .firestore();
}

const item = { sectionId: 's1', text: 'Milk', order: 1, done: false, completedAt: null };

describe('firestore.rules', () => {
  it('lets Tim and Penny read and write', async () => {
    for (const email of ['tjp503@gmail.com', 'Penny.Perkins19@gmail.com']) {
      const db = as(email);
      await assertSucceeds(setDoc(doc(db, 'sections/s1'), { title: 'Groceries', color: '#e4572e', order: 1 }));
      await assertSucceeds(setDoc(doc(db, 'items/i1'), item));
      await assertSucceeds(updateDoc(doc(db, 'items/i1'), { done: true }));
      await assertSucceeds(getDoc(doc(db, 'items/i1')));
      await assertSucceeds(deleteDoc(doc(db, 'items/i1')));
    }
  });

  it('blocks everyone else', async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'items/i1'), item));
    const outsiders = [
      as('someone@gmail.com'),
      as('tjp503@gmail.com', { verified: false }),
      as('tjp503@gmail.com', { provider: 'password' }),
      env.unauthenticatedContext().firestore(),
    ];
    for (const db of outsiders) {
      await assertFails(getDoc(doc(db, 'items/i1')));
      await assertFails(setDoc(doc(db, 'items/i2'), item));
      await assertFails(deleteDoc(doc(db, 'items/i1')));
    }
  });

  it('lets the allowed accounts create import markers once', async () => {
    const db = as('tjp503@gmail.com');
    await assertSucceeds(setDoc(doc(db, 'seeds/x'), { importedAt: 1 }));
    await assertSucceeds(getDoc(doc(db, 'seeds/x')));
    await assertFails(setDoc(doc(db, 'seeds/x'), { importedAt: 2 }));
    await assertFails(deleteDoc(doc(db, 'seeds/x')));
    await assertFails(setDoc(doc(as('someone@gmail.com'), 'seeds/y'), { importedAt: 1 }));
  });

  it('rejects malformed documents and other collections', async () => {
    const db = as('tjp503@gmail.com');
    await assertFails(setDoc(doc(db, 'items/i1'), { ...item, text: '' }));
    await assertFails(setDoc(doc(db, 'items/i1'), { ...item, done: 'yes' }));
    await assertFails(setDoc(doc(db, 'sections/s1'), { title: 'x', order: 1 }));
    await assertFails(setDoc(doc(db, 'other/x'), { a: 1 }));
  });
  it('shares boards between the allowed accounts', async () => {
    await assertSucceeds(setDoc(doc(as('tjp503@gmail.com'), 'boards/b1'), { title: 'House', order: 1 }));
    await assertSucceeds(getDoc(doc(as('penny.perkins19@gmail.com'), 'boards/b1')));
    await assertFails(getDoc(doc(as('someone@gmail.com'), 'boards/b1')));
  });

  it('lets each person write only their own profile photo', async () => {
    const tim = as('tjp503@gmail.com');
    await assertSucceeds(setDoc(doc(tim, 'profiles/tjp503@gmail.com'), { photo: 'https://lh3.googleusercontent.com/a/x=s96-c', name: 'Tim' }, { merge: true }));
    await assertSucceeds(getDoc(doc(as('penny.perkins19@gmail.com'), 'profiles/tjp503@gmail.com')));
    await assertFails(setDoc(doc(tim, 'profiles/penny.perkins19@gmail.com'), { photo: 'x' }));
    await assertFails(getDoc(doc(as('someone@gmail.com'), 'profiles/tjp503@gmail.com')));
  });

  it('keeps private boards, cards and items to their owner', async () => {
    const tim = as('tjp503@gmail.com');
    await assertSucceeds(setDoc(doc(tim, 'users/tjp503@gmail.com/boards/b1'), { title: 'Mine', order: 1 }));
    await assertSucceeds(setDoc(doc(tim, 'users/tjp503@gmail.com/sections/s1'), { title: 'A', color: '#fff', order: 1, boardId: 'b1' }));
    await assertSucceeds(setDoc(doc(tim, 'users/tjp503@gmail.com/items/i1'), item));
    const penny = as('penny.perkins19@gmail.com');
    await assertFails(getDoc(doc(penny, 'users/tjp503@gmail.com/items/i1')));
    await assertFails(setDoc(doc(penny, 'users/tjp503@gmail.com/items/i2'), item));
    await assertFails(setDoc(doc(tim, 'users/tjp503@gmail.com/other/x'), { a: 1 }));
    await assertSucceeds(setDoc(doc(tim, 'users/tjp503@gmail.com/prefs/view'), { boardOrder: ['shared:default'], cardOrder: { 'shared:default': ['shared:s1'] }, onlyMine: true }));
    await assertFails(getDoc(doc(penny, 'users/tjp503@gmail.com/prefs/view')));
    await assertFails(setDoc(doc(tim, 'users/tjp503@gmail.com/prefs/view'), { other: 1 }));
  });
});
