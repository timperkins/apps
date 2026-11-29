// The hub's own Firebase app (named 'hub', so it never clashes with the games' multiplayer apps,
// which each sign in anonymously on their own named app).
import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const app = initializeApp({
  apiKey: 'AIzaSyDqgldIcbiEGPtlDoVVohbwuyKBiWZq3Qc',
  authDomain: 'apps-97595.firebaseapp.com',
  projectId: 'apps-97595',
  appId: '1:769532990756:web:db61ccd442333d635c8fb1',
}, 'hub');

export const auth = getAuth(app);
// CI sets the database id (games for prod, games-preview for previews); local runs use the preview one.
export const db = getFirestore(app, import.meta.env.VITE_FIRESTORE_DATABASE_ID || 'games-preview');
