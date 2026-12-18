// Checks firestore.rules against the emulator. Run with `npm run test:rules` (needs Java).
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-bubbles',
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

const TIM = 'tjp503@gmail.com';
const bubble = { text: 'Work', color: 'rgba(1, 2, 3, 0.82)', x: 0.5, y: 0.2, items: [], createdAt: 1 };
const photo = { data: 'data:image/jpeg;base64,AAAA', width: 10, height: 20 };

describe('firestore.rules', () => {
  it('lets Tim read and write his own bubbles and photo', async () => {
    const db = as(TIM);
    await assertSucceeds(setDoc(doc(db, `users/${TIM}/bubbles/b1`), bubble));
    await assertSucceeds(updateDoc(doc(db, `users/${TIM}/bubbles/b1`), { items: [{ id: 'i', text: 'Email boss', done: false }] }));
    await assertSucceeds(getDoc(doc(db, `users/${TIM}/bubbles/b1`)));
    await assertSucceeds(deleteDoc(doc(db, `users/${TIM}/bubbles/b1`)));
    await assertSucceeds(setDoc(doc(db, `users/${TIM}/photo/background`), photo));
    await assertSucceeds(getDoc(doc(db, `users/${TIM}/photo/background`)));
  });

  it('lets anyone with Google sign-in keep their own bubbles', async () => {
    const db = as('Someone@Example.com');
    await assertSucceeds(setDoc(doc(db, 'users/someone@example.com/bubbles/b1'), bubble));
    await assertSucceeds(setDoc(doc(db, 'users/someone@example.com/photo/background'), { ...photo, head: { x: 0.3, y: 0.2 } }));
    await assertSucceeds(getDoc(doc(db, 'users/someone@example.com/bubbles/b1')));
  });

  it("keeps people out of each other's bubbles, and signed-out visitors out of all", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `users/${TIM}/bubbles/b1`), bubble);
      await setDoc(doc(ctx.firestore(), `users/${TIM}/photo/background`), photo);
    });
    for (const db of [
      env.unauthenticatedContext().firestore(),
      as('someone@example.com'),
      as(TIM, { verified: false }),
      as(TIM, { provider: 'password' }),
    ]) {
      await assertFails(getDoc(doc(db, `users/${TIM}/bubbles/b1`)));
      await assertFails(getDoc(doc(db, `users/${TIM}/photo/background`)));
      await assertFails(setDoc(doc(db, `users/${TIM}/bubbles/b2`), bubble));
    }
    await assertFails(setDoc(doc(as('someone@example.com', { provider: 'password' }), 'users/someone@example.com/bubbles/b1'), bubble));
  });

  it('rejects malformed data', async () => {
    const db = as(TIM);
    await assertFails(setDoc(doc(db, `users/${TIM}/bubbles/b1`), { ...bubble, text: 'x'.repeat(81) }));
    await assertFails(setDoc(doc(db, `users/${TIM}/bubbles/b1`), { ...bubble, extra: true }));
    await assertFails(setDoc(doc(db, `users/${TIM}/bubbles/b1`), { ...bubble, items: 'nope' }));
    await assertFails(setDoc(doc(db, `users/${TIM}/bubbles/b1`), { ...bubble, icon: 'x'.repeat(17) }));
    await assertSucceeds(setDoc(doc(db, `users/${TIM}/bubbles/b1`), { ...bubble, icon: '🏠' }));
    await assertFails(setDoc(doc(db, `users/${TIM}/photo/other`), photo));
    await assertFails(setDoc(doc(db, `users/${TIM}/photo/background`), { ...photo, head: 'top' }));
  });
});
