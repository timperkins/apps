import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInAnonymously } from 'firebase/auth';
import { connectFirestoreEmulator, doc, getDoc, getFirestore, onSnapshot, runTransaction } from 'firebase/firestore';
import { START, type WheelState } from './state';
import { sameWeek, type Store } from './store';

// Firebase web config is public by design; firestore.rules limits what a visitor can write.
const app = initializeApp({
  apiKey: 'AIzaSyDqgldIcbiEGPtlDoVVohbwuyKBiWZq3Qc',
  authDomain: 'apps-97595.firebaseapp.com',
  projectId: 'apps-97595',
  appId: '1:769532990756:web:db61ccd442333d635c8fb1',
});

export function firestoreStore(database: string): Store {
  const db = getFirestore(app, database);
  if (import.meta.env.VITE_USE_EMULATORS === 'true') {
    connectAuthEmulator(getAuth(app), `http://${location.hostname}:9099`, { disableWarnings: true });
    connectFirestoreEmulator(db, location.hostname, 8080);
  }
  const ref = doc(db, 'wheel', 'current');
  return {
    watch(onState, onError) {
      signInAnonymously(getAuth(app)).then(() => {
        onSnapshot(ref, (snap) => onState((snap.data() as WheelState | undefined) ?? START), onError);
      }, onError);
    },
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
