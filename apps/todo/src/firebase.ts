import { initializeApp } from 'firebase/app';
import { GoogleAuthProvider, getAuth, signInWithPopup, signInWithRedirect, signOut } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';

const env = import.meta.env;

// Firebase web config is public by design; access is enforced by firestore.rules.
const app = initializeApp({
  apiKey: 'AIzaSyDqgldIcbiEGPtlDoVVohbwuyKBiWZq3Qc',
  authDomain: 'apps-97595.firebaseapp.com',
  projectId: 'apps-97595',
  storageBucket: 'apps-97595.firebasestorage.app',
  messagingSenderId: '769532990756',
  appId: '1:769532990756:web:db61ccd442333d635c8fb1',
});

export const auth = getAuth(app);

// CI sets VITE_FIRESTORE_DATABASE_ID to `todo` for prod and `todo-preview` for previews; local builds
// use the preview database so they never touch real lists. The local cache makes the board appear
// instantly on reopen and keeps edits made offline until the connection is back.
export const db = initializeFirestore(
  app,
  { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) },
  env.VITE_FIRESTORE_DATABASE_ID || 'todo-preview',
);

export async function signIn(): Promise<void> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    await signInWithPopup(auth, provider);
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      await signInWithRedirect(auth, provider);
    } else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
      throw err;
    }
  }
}

export function logOut(): Promise<void> {
  return signOut(auth);
}
