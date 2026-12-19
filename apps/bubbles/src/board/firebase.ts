import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  getRedirectResult,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';

// Sign-in can run on the app's own domain: Firebase Hosting serves the auth handler at /__/auth/*,
// and same-origin avoids failures in browsers that partition third-party storage (Safari).
// A host listed here needs https://<host>/__/auth/handler in the OAuth client's authorized redirect
// URIs (Google Cloud console > APIs & Services > Credentials). Other hosts, such as branch
// previews, use the project's firebaseapp.com domain.
const SAME_ORIGIN_AUTH_HOSTS: string[] = [];
const authDomain = SAME_ORIGIN_AUTH_HOSTS.includes(location.hostname)
  ? location.hostname
  : 'apps-97595.firebaseapp.com';

// Firebase web config is public by design; access is enforced by firestore.rules.
export const app = initializeApp({
  apiKey: 'AIzaSyDqgldIcbiEGPtlDoVVohbwuyKBiWZq3Qc',
  authDomain,
  projectId: 'apps-97595',
  storageBucket: 'apps-97595.firebasestorage.app',
  messagingSenderId: '769532990756',
  appId: '1:769532990756:web:db61ccd442333d635c8fb1',
});

export const auth = getAuth(app);

// apphosting.yaml sets NEXT_PUBLIC_FIRESTORE_DATABASE_ID to `bubbles` for prod and `bubbles-preview` for previews;
// local builds use the preview database. The local cache shows bubbles instantly on reopen and
// keeps offline edits until the connection is back.
export const db = initializeFirestore(
  app,
  { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) },
  process.env.NEXT_PUBLIC_FIRESTORE_DATABASE_ID || 'bubbles-preview',
);

/** Resolves with an error message if returning from a redirect sign-in failed. */
export function redirectError(): Promise<string | null> {
  return getRedirectResult(auth).then(
    () => null,
    (err: Error) => err.message,
  );
}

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
