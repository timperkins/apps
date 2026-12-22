import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut } from 'firebase/auth';
import { connectFirestoreEmulator, doc, getDoc, getFirestore, onSnapshot, runTransaction } from 'firebase/firestore';
import { START, type WheelState } from './state';
import { sameWeek, type Store } from './store';

// Firebase web config is public by design; firestore.rules decides who can use the wheel.
const app = initializeApp({
  apiKey: 'AIzaSyDqgldIcbiEGPtlDoVVohbwuyKBiWZq3Qc',
  authDomain: 'apps-97595.firebaseapp.com',
  projectId: 'apps-97595',
  appId: '1:769532990756:web:db61ccd442333d635c8fb1',
});

export function firestoreStore(database: string): Store {
  const db = getFirestore(app, database);
  const auth = getAuth(app);
  if (import.meta.env.VITE_USE_EMULATORS === 'true') {
    connectAuthEmulator(auth, `http://${location.hostname}:9099`, { disableWarnings: true });
    connectFirestoreEmulator(db, location.hostname, 8080);
  }
  const ref = doc(db, 'wheel', 'current');
  return {
    watch(onState, onAccess, onError) {
      let stop = () => {};
      onAuthStateChanged(
        auth,
        (user) => {
          stop();
          stop = () => {};
          // The first version signed every visitor in anonymously, so some browsers still hold such a user.
          if (!user || user.isAnonymous) return onAccess({ status: 'out' });
          stop = onSnapshot(
            ref,
            (snap) => {
              onAccess({ status: 'in' });
              onState((snap.data() as WheelState | undefined) ?? START);
            },
            (e) => (e.code === 'permission-denied' ? onAccess({ status: 'denied', email: user.email ?? 'This account' }) : onError(e)),
          );
        },
        onError,
      );
    },
    async signIn() {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      try {
        await signInWithPopup(auth, provider);
      } catch (e) {
        const code = (e as { code?: string }).code;
        if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') await signInWithRedirect(auth, provider);
        else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') throw e;
      }
    },
    signOut: () => signOut(auth),
    async update(from, change) {
      const read = (snap: { data(): unknown }) => (snap.data() as WheelState | undefined) ?? START;
      try {
        await runTransaction(db, async (tx) => {
          const s = read(await tx.get(ref));
          if (sameWeek(s, from)) tx.set(ref, change(s));
        });
      } catch (e) {
        // When two devices push together, the rules refuse the slower one. That push already counted.
        if (sameWeek(read(await getDoc(ref)), from)) throw e;
      }
    },
  };
}
